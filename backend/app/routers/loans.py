import uuid
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from typing import Optional

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
    status,
)
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User
from app.core.notifications import notify_role

router = APIRouter(prefix="/api/loans", tags=["Loans"])


# ---------- Schemas ----------
class GuarantorInput(BaseModel):
    guarantor_member_id: int
    guarantee_amount: Optional[float] = Field(None, ge=0)


class LoanApplicationCreateRequest(BaseModel):
    loan_product_version_id: int
    requested_amount: float = Field(..., gt=0)
    requested_term_months: int = Field(..., ge=1, le=240)
    purpose_code: str = Field(..., min_length=2, max_length=50)
    purpose_details: Optional[str] = Field(None, max_length=1000)
    declared_monthly_income: Optional[float] = Field(None, ge=0)
    income_source: Optional[str] = Field(None, max_length=120)
    guarantors: list[GuarantorInput] = Field(default_factory=list)


# ---------- Helpers ----------
def _to_float(val) -> float:
    if val is None:
        return 0.0
    if isinstance(val, Decimal):
        return float(val)
    return float(val)


def _require_member(current_user: User) -> int:
    if current_user.user_type != "MEMBER" or not current_user.member_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This endpoint is restricted to SACCO member accounts.",
        )
    return current_user.member_id


def _generate_app_number(db: Session) -> str:
    year = date.today().year
    prefix = f"APP-{year}-"
    last_num = db.execute(
        text(
            """
            SELECT application_number
            FROM loan_applications
            WHERE application_number LIKE :prefix
            ORDER BY loan_application_id DESC
            LIMIT 1
            """
        ),
        {"prefix": f"{prefix}%"},
    ).scalar()

    seq = 1
    if last_num:
        try:
            seq = int(str(last_num).split("-")[-1]) + 1
        except ValueError:
            seq = 1
    return f"{prefix}{seq:04d}"


# ---------- Endpoints ----------
@router.get("/products")
def list_active_loan_products(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    today = date.today()
    rows = (
        db.execute(
            text(
                """
            SELECT
                lp.loan_product_id,
                lp.product_code,
                lp.product_name,
                lp.description,
                v.loan_product_version_id,
                v.version_number,
                v.minimum_amount,
                v.maximum_amount,
                v.maximum_savings_multiplier,
                v.annual_interest_rate,
                v.interest_method,
                v.minimum_term_months,
                v.maximum_term_months,
                v.repayment_frequency,
                v.required_guarantor_count,
                v.guarantor_can_have_active_loan,
                v.processing_fee,
                v.insurance_fee,
                v.eligibility_wait_days,
                v.effective_from,
                v.effective_to
            FROM loan_products lp
            JOIN loan_product_versions v
              ON v.loan_product_id = lp.loan_product_id
            WHERE lp.is_active = TRUE
              AND v.effective_from <= :today
              AND (v.effective_to IS NULL OR v.effective_to >= :today)
            ORDER BY lp.product_name ASC, v.version_number DESC
            """
            ),
            {"today": today},
        )
        .mappings()
        .all()
    )

    # Keep latest effective version per product
    seen: set[int] = set()
    products = []

    member_savings = 0.0
    if current_user.user_type == "MEMBER" and current_user.member_id:
        member_savings = _to_float(
            db.execute(
                text(
                    """
                    SELECT COALESCE(SUM(bal.current_balance), 0)
                    FROM v_member_account_balances bal
                    JOIN savings_products sp
                      ON sp.savings_product_id = bal.savings_product_id
                    WHERE bal.member_id = :member_id
                      AND sp.account_type = 'NORMAL_SAVINGS'
                    """
                ),
                {"member_id": current_user.member_id},
            ).scalar()
        )

    for r in rows:
        pid = r["loan_product_id"]
        if pid in seen:
            continue
        seen.add(pid)

        multiplier = (
            _to_float(r["maximum_savings_multiplier"])
            if r["maximum_savings_multiplier"] is not None
            else None
        )
        max_amt = (
            _to_float(r["maximum_amount"]) if r["maximum_amount"] is not None else None
        )
        est_by_savings = (
            round(member_savings * multiplier, 2) if multiplier is not None else None
        )

        products.append(
            {
                "loan_product_id": pid,
                "loan_product_version_id": r["loan_product_version_id"],
                "product_code": r["product_code"],
                "product_name": r["product_name"],
                "description": r["description"],
                "version_number": r["version_number"],
                "minimum_amount": _to_float(r["minimum_amount"]),
                "maximum_amount": max_amt,
                "maximum_savings_multiplier": multiplier,
                "estimated_limit_from_savings": est_by_savings,
                "annual_interest_rate": _to_float(r["annual_interest_rate"]),
                "interest_method": r["interest_method"],
                "minimum_term_months": r["minimum_term_months"],
                "maximum_term_months": r["maximum_term_months"],
                "repayment_frequency": r["repayment_frequency"],
                "required_guarantor_count": r["required_guarantor_count"],
                "guarantor_can_have_active_loan": bool(
                    r["guarantor_can_have_active_loan"]
                ),
                "processing_fee": _to_float(r["processing_fee"]),
                "insurance_fee": _to_float(r["insurance_fee"]),
                "eligibility_wait_days": r["eligibility_wait_days"],
                "effective_from": r["effective_from"].isoformat()
                if r["effective_from"]
                else None,
            }
        )

    return {
        "member_normal_savings": round(member_savings, 2),
        "products": products,
    }


@router.get("/guarantor-candidates")
def search_guarantor_candidates(
    q: str = Query(default="", max_length=80),
    limit: int = Query(default=20, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)
    like_q = f"%{q.strip()}%"

    rows = (
        db.execute(
            text(
                """
            SELECT
                m.member_id,
                m.member_number,
                m.first_name,
                m.middle_name,
                m.last_name
            FROM members m
            WHERE m.status = 'ACTIVE'
              AND m.member_id <> :self_id
              AND (
                :raw_q = ''
                OR m.member_number LIKE :like_q
                OR m.first_name LIKE :like_q
                OR m.last_name LIKE :like_q
              )
            ORDER BY m.first_name ASC, m.last_name ASC
            LIMIT :limit
            """
            ),
            {
                "self_id": member_id,
                "raw_q": q.strip(),
                "like_q": like_q,
                "limit": limit,
            },
        )
        .mappings()
        .all()
    )

    return {
        "items": [
            {
                "member_id": r["member_id"],
                "member_number": r["member_number"],
                "full_name": " ".join(
                    p for p in [r["first_name"], r["middle_name"], r["last_name"]] if p
                ),
            }
            for r in rows
        ]
    }


@router.post("/applications", status_code=status.HTTP_201_CREATED)
def submit_loan_application(
    body: LoanApplicationCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)

    product = (
        db.execute(
            text(
                """
            SELECT
                v.loan_product_version_id,
                v.minimum_amount,
                v.maximum_amount,
                v.minimum_term_months,
                v.maximum_term_months,
                v.required_guarantor_count,
                lp.product_name
            FROM loan_product_versions v
            JOIN loan_products lp ON lp.loan_product_id = v.loan_product_id
            WHERE v.loan_product_version_id = :vid
              AND lp.is_active = TRUE
            """
            ),
            {"vid": body.loan_product_version_id},
        )
        .mappings()
        .first()
    )

    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Selected loan product version was not found or is inactive.",
        )

    min_amt = _to_float(product["minimum_amount"])
    max_amt = (
        _to_float(product["maximum_amount"])
        if product["maximum_amount"] is not None
        else None
    )
    if body.requested_amount < min_amt:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Requested amount must be at least KSh {min_amt:,.0f}.",
        )
    if max_amt is not None and body.requested_amount > max_amt:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Requested amount cannot exceed KSh {max_amt:,.0f} for this product.",
        )

    min_term = int(product["minimum_term_months"])
    max_term = (
        int(product["maximum_term_months"])
        if product["maximum_term_months"] is not None
        else None
    )
    if body.requested_term_months < min_term or (
        max_term is not None and body.requested_term_months > max_term
    ):
        range_label = f"{min_term}–{max_term}" if max_term else f"{min_term}+"
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Loan term must be between {range_label} months.",
        )

    # Deduplicate guarantors and exclude self
    unique_guarantors: dict[int, Optional[float]] = {}
    for g in body.guarantors:
        if g.guarantor_member_id == member_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You cannot list yourself as a guarantor.",
            )
        unique_guarantors[g.guarantor_member_id] = g.guarantee_amount

    required_g = int(product["required_guarantor_count"] or 0)
    if required_g > 0 and len(unique_guarantors) < required_g:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"This loan product requires at least {required_g} guarantor(s).",
        )

    app_number = _generate_app_number(db)
    now = datetime.utcnow()

    result = db.execute(
        text(
            """
            INSERT INTO loan_applications (
                application_number,
                member_id,
                loan_product_version_id,
                requested_amount,
                requested_term_months,
                purpose_code,
                purpose_details,
                declared_monthly_income,
                income_source,
                status,
                submitted_at
            ) VALUES (
                :app_number,
                :member_id,
                :vid,
                :amount,
                :term,
                :purpose_code,
                :purpose_details,
                :income,
                :income_source,
                'SUBMITTED',
                :now
            )
            """
        ),
        {
            "app_number": app_number,
            "member_id": member_id,
            "vid": body.loan_product_version_id,
            "amount": body.requested_amount,
            "term": body.requested_term_months,
            "purpose_code": body.purpose_code.strip().upper(),
            "purpose_details": body.purpose_details.strip()
            if body.purpose_details
            else None,
            "income": body.declared_monthly_income,
            "income_source": body.income_source.strip() if body.income_source else None,
            "now": now,
        },
    )
    loan_application_id = result.lastrowid

    db.execute(
        text(
            """
            INSERT INTO loan_application_status_history (
                loan_application_id,
                from_status,
                to_status,
                reason,
                changed_by_user_id,
                changed_at
            ) VALUES (
                :app_id,
                'DRAFT',
                'SUBMITTED',
                'Submitted via Member Self-Service Portal.',
                :user_id,
                :now
            )
            """
        ),
        {
            "app_id": loan_application_id,
            "user_id": current_user.user_id,
            "now": now,
        },
    )

    for g_member_id, g_amount in unique_guarantors.items():
        db.execute(
            text(
                """
                INSERT INTO loan_application_guarantors (
                    loan_application_id,
                    guarantor_member_id,
                    guarantee_amount,
                    status
                ) VALUES (
                    :app_id,
                    :g_member_id,
                    :g_amount,
                    'PENDING'
                )
                """
            ),
            {
                "app_id": loan_application_id,
                "g_member_id": g_member_id,
                "g_amount": g_amount,
            },
        )

    notify_role(
        db,
        "ADMINISTRATOR",
        event_code="LOAN_APPLICATION_SUBMITTED",
        title=f"New Loan Application ({app_number})",
        message=f"A new loan application for KSh {float(body.requested_amount):,.2f} was submitted and awaits review.",
        target_path="/admin/loans/applications",
        entity_type="LOAN_APPLICATION",
        entity_id=loan_application_id,
        notification_type="INFO",
    )

    notify_role(
        db,
        "CREDIT_OFFICER",
        event_code="LOAN_APPLICATION_SUBMITTED",
        title=f"New Loan Application ({app_number})",
        message=f"A new loan application for KSh {float(body.requested_amount):,.2f} is ready for pickup in the queue.",
        target_path=f"/officer/applications/{app_number}",
        entity_type="LOAN_APPLICATION",
        entity_id=loan_application_id,
        notification_type="PENDING",
    )

    for g_member_id in unique_guarantors.keys():
        g_uid = db.execute(
            text(
                "SELECT user_id FROM users WHERE member_id = :mid AND user_type = 'MEMBER' LIMIT 1"
            ),
            {"mid": g_member_id},
        ).scalar()
        if g_uid:
            db.execute(
                text(
                    """
                    INSERT INTO notifications
                        (user_id, event_code, notification_type, title, message, target_path, entity_type, entity_id)
                    VALUES
                        (:uid, 'GUARANTOR_INVITED', 'PENDING', :title, :msg,
                         '/member/loans/requests', 'LOAN_APPLICATION', :eid)
                    """
                ),
                {
                    "uid": int(g_uid),
                    "title": f"Guarantor Request ({app_number})",
                    "msg": f"You have been requested to guarantee loan application {app_number} (KSh {float(body.requested_amount):,.2f}).",
                    "eid": loan_application_id,
                },
            )

    db.commit()

    return {
        "message": "Loan application submitted successfully.",
        "loan_application_id": loan_application_id,
        "application_number": app_number,
        "product_name": product["product_name"],
        "status": "SUBMITTED",
    }


@router.get("/me/applications")
def get_my_loan_applications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)

    apps = (
        db.execute(
            text(
                """
            SELECT
                la.loan_application_id,
                la.application_number,
                la.requested_amount,
                la.requested_term_months,
                la.purpose_code,
                la.purpose_details,
                la.status,
                la.submitted_at,
                la.created_at,
                lp.product_name,
                lp.product_code,
                v.version_number,
                v.annual_interest_rate,
                v.repayment_frequency
            FROM loan_applications la
            JOIN loan_product_versions v
              ON v.loan_product_version_id = la.loan_product_version_id
            JOIN loan_products lp
              ON lp.loan_product_id = v.loan_product_id
            WHERE la.member_id = :member_id
            ORDER BY la.created_at DESC
            """
            ),
            {"member_id": member_id},
        )
        .mappings()
        .all()
    )

    items = []
    for a in apps:
        app_id = a["loan_application_id"]

        guarantors = (
            db.execute(
                text(
                    """
                SELECT
                    g.loan_application_guarantor_id,
                    g.guarantee_amount,
                    g.status,
                    m.member_number,
                    m.first_name,
                    m.last_name
                FROM loan_application_guarantors g
                JOIN members m ON m.member_id = g.guarantor_member_id
                WHERE g.loan_application_id = :app_id
                """
                ),
                {"app_id": app_id},
            )
            .mappings()
            .all()
        )

        history = (
            db.execute(
                text(
                    """
                SELECT from_status, to_status, reason, changed_at
                FROM loan_application_status_history
                WHERE loan_application_id = :app_id
                ORDER BY changed_at DESC
                """
                ),
                {"app_id": app_id},
            )
            .mappings()
            .all()
        )

        # Member-safe decision explanation ONLY (never internal_reason or ML/risk fields)
        decision = (
            db.execute(
                text(
                    """
                SELECT outcome, approved_amount, approved_term_months, member_explanation, recorded_at
                FROM committee_decisions
                WHERE loan_application_id = :app_id
                ORDER BY decision_round DESC
                LIMIT 1
                """
                ),
                {"app_id": app_id},
            )
            .mappings()
            .first()
        )

        items.append(
            {
                "loan_application_id": app_id,
                "application_number": a["application_number"],
                "product_name": a["product_name"],
                "product_code": a["product_code"],
                "version_number": a["version_number"],
                "annual_interest_rate": _to_float(a["annual_interest_rate"]),
                "repayment_frequency": a["repayment_frequency"],
                "requested_amount": _to_float(a["requested_amount"]),
                "requested_term_months": a["requested_term_months"],
                "purpose_code": a["purpose_code"],
                "purpose_details": a["purpose_details"],
                "status": a["status"],
                "submitted_at": a["submitted_at"].isoformat()
                if a["submitted_at"]
                else None,
                "created_at": a["created_at"].isoformat() if a["created_at"] else None,
                "guarantors": [
                    {
                        "id": g["loan_application_guarantor_id"],
                        "member_number": g["member_number"],
                        "full_name": f"{g['first_name']} {g['last_name']}".strip(),
                        "guarantee_amount": _to_float(g["guarantee_amount"])
                        if g["guarantee_amount"] is not None
                        else None,
                        "status": g["status"],
                    }
                    for g in guarantors
                ],
                "status_history": [
                    {
                        "from_status": h["from_status"],
                        "to_status": h["to_status"],
                        "reason": h["reason"],
                        "changed_at": h["changed_at"].isoformat()
                        if h["changed_at"]
                        else None,
                    }
                    for h in history
                ],
                "decision": {
                    "outcome": decision["outcome"],
                    "approved_amount": _to_float(decision["approved_amount"])
                    if decision["approved_amount"] is not None
                    else None,
                    "approved_term_months": decision["approved_term_months"],
                    "member_explanation": decision["member_explanation"],
                    "recorded_at": decision["recorded_at"].isoformat()
                    if decision["recorded_at"]
                    else None,
                }
                if decision
                else None,
            }
        )

    return {"items": items}


@router.get("/me/active")
def get_my_active_loans(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)

    loans = (
        db.execute(
            text(
                """
            SELECT
                l.loan_id,
                l.loan_number,
                la.application_number,
                lp.product_name,
                l.principal_approved,
                l.annual_interest_rate_snapshot,
                l.interest_method_snapshot,
                l.term_months,
                l.repayment_frequency,
                l.status,
                l.approved_at,
                l.first_due_date,
                l.closed_at,
                COALESCE(rt.principal_repaid, 0) AS principal_repaid,
                COALESCE(rt.interest_repaid, 0) AS interest_repaid,
                COALESCE(rt.fees_repaid, 0) AS fees_repaid
            FROM loans l
            JOIN loan_applications la ON la.loan_application_id = l.loan_application_id
            JOIN loan_product_versions v ON v.loan_product_version_id = l.loan_product_version_id
            JOIN loan_products lp ON lp.loan_product_id = v.loan_product_id
            LEFT JOIN v_loan_repayment_totals rt ON rt.loan_id = l.loan_id
            WHERE l.member_id = :member_id
            ORDER BY l.approved_at DESC
            """
            ),
            {"member_id": member_id},
        )
        .mappings()
        .all()
    )

    items = []
    for l in loans:
        loan_id = l["loan_id"]
        principal_approved = _to_float(l["principal_approved"])
        principal_repaid = _to_float(l["principal_repaid"])
        outstanding_principal = max(0.0, principal_approved - principal_repaid)

        installments = (
            db.execute(
                text(
                    """
                SELECT
                    loan_installment_id,
                    installment_number,
                    due_date,
                    principal_due,
                    interest_due,
                    fees_due,
                    status
                FROM loan_installments
                WHERE loan_id = :loan_id
                ORDER BY installment_number ASC
                """
                ),
                {"loan_id": loan_id},
            )
            .mappings()
            .all()
        )

        counts = {
            "SCHEDULED": 0,
            "PARTIALLY_PAID": 0,
            "PAID": 0,
            "OVERDUE": 0,
            "WAIVED": 0,
        }
        for inst in installments:
            st = inst["status"]
            if st in counts:
                counts[st] += 1

        items.append(
            {
                "loan_id": loan_id,
                "loan_number": l["loan_number"],
                "application_number": l["application_number"],
                "product_name": l["product_name"],
                "principal_approved": principal_approved,
                "principal_repaid": principal_repaid,
                "interest_repaid": _to_float(l["interest_repaid"]),
                "fees_repaid": _to_float(l["fees_repaid"]),
                "outstanding_principal": round(outstanding_principal, 2),
                "annual_interest_rate": _to_float(l["annual_interest_rate_snapshot"]),
                "interest_method": l["interest_method_snapshot"],
                "term_months": l["term_months"],
                "repayment_frequency": l["repayment_frequency"],
                "status": l["status"],
                "approved_at": l["approved_at"].isoformat()
                if l["approved_at"]
                else None,
                "first_due_date": l["first_due_date"].isoformat()
                if l["first_due_date"]
                else None,
                "closed_at": l["closed_at"].isoformat() if l["closed_at"] else None,
                "installment_counts": counts,
                "installments": [
                    {
                        "loan_installment_id": i["loan_installment_id"],
                        "installment_number": i["installment_number"],
                        "due_date": i["due_date"].isoformat(),
                        "principal_due": _to_float(i["principal_due"]),
                        "interest_due": _to_float(i["interest_due"]),
                        "fees_due": _to_float(i["fees_due"]),
                        "total_due": round(
                            _to_float(i["principal_due"])
                            + _to_float(i["interest_due"])
                            + _to_float(i["fees_due"]),
                            2,
                        ),
                        "status": i["status"],
                    }
                    for i in installments
                ],
            }
        )

    return {"read_only": True, "items": items}

    # ---------- Requests: Guarantor Consent & Officer Info Requests ----------


INFO_UPLOAD_ROOT = Path(__file__).resolve().parents[2] / "uploads" / "loan_applications"
MAX_INFO_FILE_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_INFO_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png"}
ALLOWED_INFO_DOCUMENT_TYPES = {
    "MPESA_BANK_STATEMENT",
    "INCOME_VERIFICATION",
    "GUARANTOR_CONSENT",
    "PSV_INSURANCE",
    "LOGBOOK_OR_PROFORMA",
    "OTHER",
}


class GuarantorResponseRequest(BaseModel):
    decision: str = Field(..., description="ACCEPTED or DECLINED")


@router.get("/me/guarantor-requests")
def list_my_guarantor_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)

    rows = (
        db.execute(
            text(
                """
                SELECT
                    g.loan_application_guarantor_id,
                    g.loan_application_id,
                    g.guarantee_amount,
                    g.status,
                    g.response_at,
                    g.recorded_at,
                    la.application_number,
                    la.requested_amount,
                    la.requested_term_months,
                    la.purpose_code,
                    la.status AS application_status,
                    m.member_number AS applicant_member_number,
                    CONCAT_WS(' ', m.first_name, m.middle_name, m.last_name) AS applicant_name,
                    lp.product_name,
                    v.guarantor_can_have_active_loan
                FROM loan_application_guarantors g
                JOIN loan_applications la
                  ON la.loan_application_id = g.loan_application_id
                JOIN members m
                  ON m.member_id = la.member_id
                JOIN loan_product_versions v
                  ON v.loan_product_version_id = la.loan_product_version_id
                JOIN loan_products lp
                  ON lp.loan_product_id = v.loan_product_id
                WHERE g.guarantor_member_id = :member_id
                ORDER BY
                    CASE WHEN g.status IN ('PENDING', 'INVITED') THEN 0 ELSE 1 END,
                    g.recorded_at DESC
                """
            ),
            {"member_id": member_id},
        )
        .mappings()
        .all()
    )

    items = []
    pending_count = 0
    for r in rows:
        if r["status"] in ("PENDING", "INVITED"):
            pending_count += 1
        items.append(
            {
                "loan_application_guarantor_id": r["loan_application_guarantor_id"],
                "loan_application_id": r["loan_application_id"],
                "application_number": r["application_number"],
                "application_status": r["application_status"],
                "applicant_name": r["applicant_name"],
                "applicant_member_number": r["applicant_member_number"],
                "product_name": r["product_name"],
                "requested_amount": _to_float(r["requested_amount"]),
                "requested_term_months": r["requested_term_months"],
                "purpose_code": r["purpose_code"],
                "guarantee_amount": (
                    _to_float(r["guarantee_amount"])
                    if r["guarantee_amount"] is not None
                    else None
                ),
                "status": r["status"],
                "guarantor_can_have_active_loan": bool(
                    r["guarantor_can_have_active_loan"]
                ),
                "response_at": r["response_at"].isoformat()
                if r["response_at"]
                else None,
                "recorded_at": r["recorded_at"].isoformat()
                if r["recorded_at"]
                else None,
            }
        )

    return {"pending_count": pending_count, "items": items}


@router.patch("/me/guarantor-requests/{guarantor_id}/respond")
def respond_to_guarantor_request(
    guarantor_id: int,
    payload: GuarantorResponseRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)
    decision = (payload.decision or "").strip().upper()

    if decision not in ("ACCEPTED", "DECLINED"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Decision must be either ACCEPTED or DECLINED.",
        )

    row = (
        db.execute(
            text(
                """
                SELECT
                    g.loan_application_guarantor_id,
                    g.loan_application_id,
                    g.guarantor_member_id,
                    g.status,
                    la.application_number,
                    la.member_id AS applicant_member_id,
                    la.assigned_officer_user_id,
                    v.guarantor_can_have_active_loan,
                    u.user_id AS applicant_user_id,
                    CONCAT_WS(' ', gm.first_name, gm.last_name) AS guarantor_name,
                    gm.member_number AS guarantor_member_number
                FROM loan_application_guarantors g
                JOIN loan_applications la
                  ON la.loan_application_id = g.loan_application_id
                JOIN loan_product_versions v
                  ON v.loan_product_version_id = la.loan_product_version_id
                JOIN members gm
                  ON gm.member_id = g.guarantor_member_id
                LEFT JOIN users u
                  ON u.member_id = la.member_id AND u.user_type = 'MEMBER'
                WHERE g.loan_application_guarantor_id = :guarantor_id
                LIMIT 1
                """
            ),
            {"guarantor_id": guarantor_id},
        )
        .mappings()
        .first()
    )

    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Guarantor request not found.",
        )

    if int(row["guarantor_member_id"]) != int(member_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to respond to this guarantor request.",
        )

    if row["status"] not in ("PENDING", "INVITED"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"This guarantor request has already been marked {row['status']}.",
        )

    if decision == "ACCEPTED" and not bool(row["guarantor_can_have_active_loan"]):
        active_loan_count = db.execute(
            text(
                """
                SELECT COUNT(*)
                FROM loans
                WHERE member_id = :member_id
                  AND status IN ('ACTIVE', 'IN_ARREARS', 'DEFAULTED')
                """
            ),
            {"member_id": member_id},
        ).scalar()
        if active_loan_count and int(active_loan_count) > 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This loan product does not allow guarantors with an active or unpaid loan.",
            )

    db.execute(
        text(
            """
            UPDATE loan_application_guarantors
            SET status = :decision, response_at = NOW(3)
            WHERE loan_application_guarantor_id = :guarantor_id
            """
        ),
        {"decision": decision, "guarantor_id": guarantor_id},
    )

    verb = "accepted" if decision == "ACCEPTED" else "declined"
    notif_type = "SUCCESS" if decision == "ACCEPTED" else "WARNING"
    guarantor_label = f"{row['guarantor_name']} ({row['guarantor_member_number']})"

    # Notify applicant
    if row["applicant_user_id"]:
        db.execute(
            text(
                """
                INSERT INTO notifications
                    (user_id, event_code, notification_type, title, message, target_path, entity_type, entity_id)
                VALUES
                    (:user_id, :event_code, :ntype, :title, :message, :target_path, 'LOAN_APPLICATION', :entity_id)
                """
            ),
            {
                "user_id": row["applicant_user_id"],
                "event_code": f"GUARANTOR_{decision}",
                "ntype": notif_type,
                "title": f"Guarantor {verb.title()} ({row['application_number']})",
                "message": f"{guarantor_label} has {verb} your request to guarantee {row['application_number']}.",
                "target_path": "/member/loans/applications",
                "entity_id": row["loan_application_id"],
            },
        )

    # Notify assigned credit officer (if assigned)
    if row["assigned_officer_user_id"]:
        db.execute(
            text(
                """
                INSERT INTO notifications
                    (user_id, event_code, notification_type, title, message, target_path, entity_type, entity_id)
                VALUES
                    (:user_id, :event_code, :ntype, :title, :message, :target_path, 'LOAN_APPLICATION', :entity_id)
                """
            ),
            {
                "user_id": row["assigned_officer_user_id"],
                "event_code": f"GUARANTOR_{decision}",
                "ntype": notif_type,
                "title": f"Guarantor {verb.title()} ({row['application_number']})",
                "message": f"{guarantor_label} {verb} guaranteeing {row['application_number']}.",
                "target_path": f"/officer/applications/{row['application_number']}",
                "entity_id": row["loan_application_id"],
            },
        )

    db.commit()

    return {
        "loan_application_guarantor_id": guarantor_id,
        "status": decision,
        "message": f"Guarantor request {verb}.",
    }


@router.get("/me/info-requests")
def list_my_info_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)

    rows = (
        db.execute(
            text(
                """
                SELECT
                    r.loan_information_request_id,
                    r.loan_application_id,
                    r.request_message,
                    r.due_at,
                    r.status,
                    r.created_at,
                    r.responded_at,
                    la.application_number,
                    la.status AS application_status,
                    lp.product_name,
                    u.display_name AS officer_name
                FROM loan_information_requests r
                JOIN loan_applications la
                  ON la.loan_application_id = r.loan_application_id
                JOIN loan_product_versions v
                  ON v.loan_product_version_id = la.loan_product_version_id
                JOIN loan_products lp
                  ON lp.loan_product_id = v.loan_product_id
                JOIN users u
                  ON u.user_id = r.requested_by_user_id
                WHERE la.member_id = :member_id
                ORDER BY
                    CASE WHEN r.status = 'OPEN' THEN 0 ELSE 1 END,
                    r.created_at DESC
                """
            ),
            {"member_id": member_id},
        )
        .mappings()
        .all()
    )

    items = []
    open_count = 0
    for r in rows:
        if r["status"] == "OPEN":
            open_count += 1

        responses = (
            db.execute(
                text(
                    """
                    SELECT
                        resp.loan_information_response_id,
                        resp.response_message,
                        resp.created_at
                    FROM loan_information_responses resp
                    WHERE resp.loan_information_request_id = :req_id
                    ORDER BY resp.created_at DESC
                    """
                ),
                {"req_id": r["loan_information_request_id"]},
            )
            .mappings()
            .all()
        )

        resp_list = []
        for resp in responses:
            docs = (
                db.execute(
                    text(
                        """
                        SELECT
                            loan_information_response_document_id,
                            original_filename,
                            uploaded_at
                        FROM loan_information_response_documents
                        WHERE loan_information_response_id = :resp_id
                        ORDER BY uploaded_at ASC
                        """
                    ),
                    {"resp_id": resp["loan_information_response_id"]},
                )
                .mappings()
                .all()
            )
            resp_list.append(
                {
                    "loan_information_response_id": resp[
                        "loan_information_response_id"
                    ],
                    "response_message": resp["response_message"],
                    "created_at": resp["created_at"].isoformat()
                    if resp["created_at"]
                    else None,
                    "documents": [
                        {
                            "loan_information_response_document_id": d[
                                "loan_information_response_document_id"
                            ],
                            "original_filename": d["original_filename"],
                            "uploaded_at": d["uploaded_at"].isoformat()
                            if d["uploaded_at"]
                            else None,
                        }
                        for d in docs
                    ],
                }
            )

        items.append(
            {
                "loan_information_request_id": r["loan_information_request_id"],
                "loan_application_id": r["loan_application_id"],
                "application_number": r["application_number"],
                "application_status": r["application_status"],
                "product_name": r["product_name"],
                "officer_name": r["officer_name"],
                "request_message": r["request_message"],
                "due_at": r["due_at"].isoformat() if r["due_at"] else None,
                "status": r["status"],
                "created_at": r["created_at"].isoformat() if r["created_at"] else None,
                "responded_at": r["responded_at"].isoformat()
                if r["responded_at"]
                else None,
                "responses": resp_list,
            }
        )

    return {"open_count": open_count, "items": items}


@router.post("/me/info-requests/{request_id}/respond")
async def respond_to_info_request(
    request_id: int,
    response_message: str = Form(""),
    document_type: str = Form("OTHER"),
    file: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)
    clean_message = (response_message or "").strip()
    doc_type = (document_type or "OTHER").strip().upper()
    if doc_type not in ALLOWED_INFO_DOCUMENT_TYPES:
        doc_type = "OTHER"

    if not clean_message and file is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please provide a response message or attach a supporting document.",
        )

    req_row = (
        db.execute(
            text(
                """
                SELECT
                    r.loan_information_request_id,
                    r.loan_application_id,
                    r.requested_by_user_id,
                    r.status,
                    la.member_id,
                    la.application_number,
                    la.status AS application_status
                FROM loan_information_requests r
                JOIN loan_applications la
                  ON la.loan_application_id = r.loan_application_id
                WHERE r.loan_information_request_id = :req_id
                LIMIT 1
                """
            ),
            {"req_id": request_id},
        )
        .mappings()
        .first()
    )

    if not req_row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Information request not found.",
        )

    if int(req_row["member_id"]) != int(member_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to respond to this information request.",
        )

    if req_row["status"] != "OPEN":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"This request is already {req_row['status']}.",
        )

    saved_file_meta = None
    if file is not None and file.filename:
        ext = Path(file.filename).suffix.lower()
        if ext not in ALLOWED_INFO_EXTENSIONS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Only PDF, JPG, JPEG, and PNG files are allowed.",
            )
        contents = await file.read()
        if len(contents) > MAX_INFO_FILE_BYTES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="File size exceeds the 5 MB limit.",
            )

        app_dir = INFO_UPLOAD_ROOT / str(req_row["loan_application_id"])
        app_dir.mkdir(parents=True, exist_ok=True)
        stored_name = f"{uuid.uuid4().hex}{ext}"
        storage_key = (
            f"loan_applications/{req_row['loan_application_id']}/{stored_name}"
        )
        (app_dir / stored_name).write_bytes(contents)

        saved_file_meta = {
            "storage_key": storage_key,
            "original_filename": Path(file.filename).name[:255],
        }

    resp_result = db.execute(
        text(
            """
            INSERT INTO loan_information_responses
                (loan_information_request_id, responded_by_user_id, response_message)
            VALUES
                (:req_id, :user_id, :message)
            """
        ),
        {
            "req_id": request_id,
            "user_id": current_user.user_id,
            "message": clean_message or None,
        },
    )
    response_id = resp_result.lastrowid

    if saved_file_meta:
        db.execute(
            text(
                """
                INSERT INTO loan_information_response_documents
                    (loan_information_response_id, storage_key, original_filename)
                VALUES
                    (:resp_id, :storage_key, :original_filename)
                """
            ),
            {
                "resp_id": response_id,
                "storage_key": saved_file_meta["storage_key"],
                "original_filename": saved_file_meta["original_filename"],
            },
        )
        # Also mirror into loan_application_documents so officer sees it in Supporting Documents
        db.execute(
            text(
                """
                INSERT INTO loan_application_documents
                    (loan_application_id, document_type, storage_key, original_filename, verification_status, uploaded_by_user_id)
                VALUES
                    (:app_id, :doc_type, :storage_key, :original_filename, 'PENDING', :user_id)
                """
            ),
            {
                "app_id": req_row["loan_application_id"],
                "doc_type": doc_type,
                "storage_key": saved_file_meta["storage_key"],
                "original_filename": saved_file_meta["original_filename"],
                "user_id": current_user.user_id,
            },
        )

    db.execute(
        text(
            """
            UPDATE loan_information_requests
            SET status = 'RESPONDED', responded_at = NOW(3)
            WHERE loan_information_request_id = :req_id
            """
        ),
        {"req_id": request_id},
    )

    # Return application from MORE_INFO_NEEDED back to UNDER_REVIEW
    if req_row["application_status"] == "MORE_INFO_NEEDED":
        db.execute(
            text(
                """
                UPDATE loan_applications
                SET status = 'UNDER_REVIEW', updated_at = NOW(3)
                WHERE loan_application_id = :app_id
                """
            ),
            {"app_id": req_row["loan_application_id"]},
        )
        db.execute(
            text(
                """
                INSERT INTO loan_application_status_history
                    (loan_application_id, from_status, to_status, reason, changed_by_user_id)
                VALUES
                    (:app_id, 'MORE_INFO_NEEDED', 'UNDER_REVIEW', 'Member responded to information request.', :user_id)
                """
            ),
            {
                "app_id": req_row["loan_application_id"],
                "user_id": current_user.user_id,
            },
        )

    # Notify the requesting officer
    db.execute(
        text(
            """
            INSERT INTO notifications
                (user_id, event_code, notification_type, title, message, target_path, entity_type, entity_id)
            VALUES
                (:user_id, 'INFO_REQUEST_RESPONDED', 'INFO', :title, :message, :target_path, 'LOAN_APPLICATION', :entity_id)
            """
        ),
        {
            "user_id": req_row["requested_by_user_id"],
            "title": f"Member Responded ({req_row['application_number']})",
            "message": (
                f"The applicant replied to your information request on {req_row['application_number']}"
                + (
                    f" and uploaded {saved_file_meta['original_filename']}."
                    if saved_file_meta
                    else "."
                )
            ),
            "target_path": f"/officer/applications/{req_row['application_number']}",
            "entity_id": req_row["loan_application_id"],
        },
    )

    db.commit()

    return {
        "loan_information_request_id": request_id,
        "loan_information_response_id": response_id,
        "status": "RESPONDED",
        "uploaded_file": saved_file_meta["original_filename"]
        if saved_file_meta
        else None,
        "message": "Your response has been sent to the Credit Officer.",
    }
