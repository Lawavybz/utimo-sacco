import json
from datetime import date, datetime
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routers.auth import get_current_user, get_user_roles
from models import User
from app.core.notifications import notify_role

router = APIRouter(prefix="/api/committee", tags=["Credit Committee"])

COMMITTEE_READ_ROLES = {"CREDIT_COMMITTEE", "ADMINISTRATOR"}
COMMITTEE_WRITE_ROLES = {"CREDIT_COMMITTEE", "ADMINISTRATOR"}

VALID_OUTCOMES = {
    "APPROVED",
    "ADJUSTED",
    "DECLINED",
    "RETURNED_FOR_CLARIFICATION",
}

OUTCOME_TO_APP_STATUS = {
    "APPROVED": "APPROVED",
    "ADJUSTED": "ADJUSTED",
    "DECLINED": "DECLINED",
    "RETURNED_FOR_CLARIFICATION": "RETURNED_FOR_APPRAISAL",
}

VALID_VOTES = {"APPROVE", "ADJUST", "DECLINE", "ABSTAIN"}


# ---------- Schemas ----------
class CommitteeDecisionRequest(BaseModel):
    outcome: str = Field(
        ...,
        description="APPROVED, ADJUSTED, DECLINED, or RETURNED_FOR_CLARIFICATION",
    )
    approved_amount: Optional[float] = Field(None, gt=0)
    approved_term_months: Optional[int] = Field(None, gt=0)
    conditions: Optional[str] = None
    internal_reason: str = Field(..., min_length=5, max_length=4000)
    member_explanation: Optional[str] = Field(None, max_length=2000)
    vote: Optional[str] = Field(
        None, description="Optional personal vote: APPROVE/ADJUST/DECLINE/ABSTAIN"
    )


# ---------- Helpers ----------
def _require_committee(current_user: User, db: Session, write: bool = False) -> None:
    roles = set(get_user_roles(db, current_user.user_id))
    allowed = COMMITTEE_WRITE_ROLES if write else COMMITTEE_READ_ROLES
    if not (roles & allowed):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Authorized Credit Committee access required.",
        )


def _to_float(val) -> float:
    if val is None:
        return 0.0
    if isinstance(val, Decimal):
        return float(val)
    return float(val)


def _iso(val) -> Optional[str]:
    if val is None:
        return None
    return val.isoformat() if hasattr(val, "isoformat") else str(val)


def _full_name(first, middle, last) -> str:
    return " ".join(p for p in [first, middle, last] if p)


def _generate_loan_number(db: Session) -> str:
    year = date.today().year
    prefix = f"LN-{year}-"
    last_num = db.execute(
        text(
            """
            SELECT loan_number
            FROM loans
            WHERE loan_number LIKE :prefix
            ORDER BY loan_id DESC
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


def _resolve_case(db: Session, app_ref: str) -> dict:
    ref = app_ref.strip()
    if ref.isdigit():
        where_clause = "la.loan_application_id = :ref_id"
        params = {"ref_id": int(ref)}
    else:
        where_clause = "la.application_number = :ref_num"
        params = {"ref_num": ref}

    row = (
        db.execute(
            text(
                f"""
                SELECT
                    la.loan_application_id,
                    la.application_number,
                    la.member_id,
                    la.loan_product_version_id,
                    la.assigned_officer_user_id,
                    la.requested_amount,
                    la.requested_term_months,
                    la.purpose_code,
                    la.purpose_details,
                    la.declared_monthly_income,
                    la.income_source,
                    la.status,
                    la.submitted_at,
                    la.created_at,
                    la.updated_at,
                    m.member_number,
                    m.first_name,
                    m.middle_name,
                    m.last_name,
                    m.phone_e164,
                    m.email,
                    m.status AS member_status,
                    m.joined_on,
                    lp.product_code,
                    lp.product_name,
                    lpv.version_number,
                    lpv.annual_interest_rate,
                    lpv.interest_method,
                    lpv.maximum_savings_multiplier,
                    lpv.repayment_frequency,
                    lpv.required_guarantor_count,
                    u_member.user_id AS member_user_id,
                    u_officer.display_name AS assigned_officer_name
                FROM loan_applications la
                JOIN members m ON m.member_id = la.member_id
                JOIN loan_product_versions lpv ON lpv.loan_product_version_id = la.loan_product_version_id
                JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
                LEFT JOIN users u_member ON u_member.member_id = m.member_id AND u_member.user_type = 'MEMBER'
                LEFT JOIN users u_officer ON u_officer.user_id = la.assigned_officer_user_id
                WHERE {where_clause}
                LIMIT 1
                """
            ),
            params,
        )
        .mappings()
        .first()
    )

    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Loan application case not found.",
        )
    return dict(row)


# ---------- Dashboard & Sidebar Counts ----------
@router.get("/dashboard")
def get_committee_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_committee(current_user, db)

    status_rows = (
        db.execute(
            text(
                """
                SELECT status, COUNT(*) AS cnt
                FROM loan_applications
                WHERE status <> 'DRAFT'
                GROUP BY status
                """
            )
        )
        .mappings()
        .all()
    )
    by_status = {r["status"]: int(r["cnt"]) for r in status_rows}

    ready_count = by_status.get("AWAITING_COMMITTEE", 0)
    returned_count = by_status.get("RETURNED_FOR_APPRAISAL", 0)
    decided_count = (
        by_status.get("APPROVED", 0)
        + by_status.get("ADJUSTED", 0)
        + by_status.get("DECLINED", 0)
    )

    high_risk_waiting = (
        db.execute(
            text(
                """
                SELECT COUNT(*)
                FROM loan_applications la
                JOIN risk_assessments ra ON ra.risk_assessment_id = (
                    SELECT ra2.risk_assessment_id
                    FROM risk_assessments ra2
                    WHERE ra2.loan_application_id = la.loan_application_id
                    ORDER BY ra2.assessed_at DESC, ra2.risk_assessment_id DESC
                    LIMIT 1
                )
                WHERE la.status = 'AWAITING_COMMITTEE'
                  AND ra.risk_tier = 'HIGH'
                """
            )
        ).scalar()
        or 0
    )

    unread_notifications = (
        db.execute(
            text(
                """
                SELECT COUNT(*)
                FROM notifications
                WHERE user_id = :uid AND read_at IS NULL
                """
            ),
            {"uid": current_user.user_id},
        ).scalar()
        or 0
    )

    ready_cases = (
        db.execute(
            text(
                """
                SELECT
                    la.loan_application_id,
                    la.application_number,
                    la.requested_amount,
                    la.requested_term_months,
                    la.status,
                    la.updated_at,
                    m.member_number,
                    m.first_name,
                    m.middle_name,
                    m.last_name,
                    lp.product_name,
                    ap.recommendation,
                    ap.recommended_amount,
                    u_off.display_name AS officer_name,
                    ra.risk_tier,
                    ra.default_probability
                FROM loan_applications la
                JOIN members m ON m.member_id = la.member_id
                JOIN loan_product_versions lpv ON lpv.loan_product_version_id = la.loan_product_version_id
                JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
                LEFT JOIN loan_appraisals ap ON ap.loan_appraisal_id = (
                    SELECT ap2.loan_appraisal_id
                    FROM loan_appraisals ap2
                    WHERE ap2.loan_application_id = la.loan_application_id
                    ORDER BY ap2.version_number DESC
                    LIMIT 1
                )
                LEFT JOIN users u_off ON u_off.user_id = ap.officer_user_id
                LEFT JOIN risk_assessments ra ON ra.risk_assessment_id = (
                    SELECT ra2.risk_assessment_id
                    FROM risk_assessments ra2
                    WHERE ra2.loan_application_id = la.loan_application_id
                    ORDER BY ra2.assessed_at DESC, ra2.risk_assessment_id DESC
                    LIMIT 1
                )
                WHERE la.status = 'AWAITING_COMMITTEE'
                ORDER BY la.updated_at DESC
                LIMIT 8
                """
            )
        )
        .mappings()
        .all()
    )

    recent_decisions = (
        db.execute(
            text(
                """
                SELECT
                    cd.committee_decision_id,
                    cd.outcome,
                    cd.approved_amount,
                    cd.approved_term_months,
                    cd.decision_round,
                    cd.recorded_at,
                    la.application_number,
                    m.member_number,
                    m.first_name,
                    m.middle_name,
                    m.last_name,
                    lp.product_name,
                    u.display_name AS recorded_by_name
                FROM committee_decisions cd
                JOIN loan_applications la ON la.loan_application_id = cd.loan_application_id
                JOIN members m ON m.member_id = la.member_id
                JOIN loan_product_versions lpv ON lpv.loan_product_version_id = la.loan_product_version_id
                JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
                LEFT JOIN users u ON u.user_id = cd.recorded_by_user_id
                ORDER BY cd.recorded_at DESC
                LIMIT 6
                """
            )
        )
        .mappings()
        .all()
    )

    return {
        "counts": {
            "ready": int(ready_count),
            "returned": int(returned_count),
            "decided": int(decided_count),
            "high_risk_waiting": int(high_risk_waiting),
            "unread_notifications": int(unread_notifications),
            "by_status": by_status,
        },
        "ready_cases": [
            {
                "loan_application_id": r["loan_application_id"],
                "application_number": r["application_number"],
                "member_number": r["member_number"],
                "member_name": _full_name(
                    r["first_name"], r["middle_name"], r["last_name"]
                ),
                "product_name": r["product_name"],
                "requested_amount": _to_float(r["requested_amount"]),
                "requested_term_months": r["requested_term_months"],
                "recommendation": r["recommendation"],
                "recommended_amount": _to_float(r["recommended_amount"])
                if r["recommended_amount"] is not None
                else None,
                "officer_name": r["officer_name"],
                "risk_tier": r["risk_tier"],
                "default_probability": _to_float(r["default_probability"])
                if r["default_probability"] is not None
                else None,
                "status": r["status"],
                "updated_at": _iso(r["updated_at"]),
            }
            for r in ready_cases
        ],
        "recent_decisions": [
            {
                "committee_decision_id": r["committee_decision_id"],
                "application_number": r["application_number"],
                "member_number": r["member_number"],
                "member_name": _full_name(
                    r["first_name"], r["middle_name"], r["last_name"]
                ),
                "product_name": r["product_name"],
                "outcome": r["outcome"],
                "approved_amount": _to_float(r["approved_amount"])
                if r["approved_amount"] is not None
                else None,
                "approved_term_months": r["approved_term_months"],
                "decision_round": r["decision_round"],
                "recorded_by_name": r["recorded_by_name"],
                "recorded_at": _iso(r["recorded_at"]),
            }
            for r in recent_decisions
        ],
    }


# ---------- Committee Queue ----------
@router.get("/queue")
def list_committee_queue(
    mode: str = Query(default="ready"),
    q: str = Query(default="", max_length=100),
    risk: str = Query(default="ALL"),
    limit: int = Query(default=100, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_committee(current_user, db)

    m = (mode or "ready").strip().lower()
    clauses = ["la.status <> 'DRAFT'"]
    params: dict = {"limit": limit}

    if m == "ready":
        clauses.append("la.status = 'AWAITING_COMMITTEE'")
    elif m == "returned":
        clauses.append("la.status = 'RETURNED_FOR_APPRAISAL'")
    elif m == "decided":
        clauses.append("la.status IN ('APPROVED', 'ADJUSTED', 'DECLINED')")

    if q and q.strip():
        clauses.append(
            "(la.application_number LIKE :q OR mem.member_number LIKE :q OR mem.first_name LIKE :q OR mem.last_name LIKE :q)"
        )
        params["q"] = f"%{q.strip()}%"

    if risk and risk.upper() != "ALL":
        clauses.append("ra.risk_tier = :risk_tier")
        params["risk_tier"] = risk.strip().upper()

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    la.loan_application_id,
                    la.application_number,
                    la.requested_amount,
                    la.requested_term_months,
                    la.purpose_code,
                    la.status,
                    la.submitted_at,
                    la.updated_at,
                    mem.member_id,
                    mem.member_number,
                    mem.first_name,
                    mem.middle_name,
                    mem.last_name,
                    lp.product_name,
                    lp.product_code,
                    ap.loan_appraisal_id,
                    ap.version_number AS appraisal_version,
                    ap.recommendation,
                    ap.recommended_amount,
                    ap.recommended_term_months,
                    ap.submitted_at AS appraisal_submitted_at,
                    u_off.display_name AS officer_name,
                    ra.risk_tier,
                    ra.default_probability,
                    ra.assessment_status,
                    cd.outcome AS latest_outcome,
                    cd.approved_amount AS latest_approved_amount,
                    cd.recorded_at AS latest_decided_at
                FROM loan_applications la
                JOIN members mem ON mem.member_id = la.member_id
                JOIN loan_product_versions lpv ON lpv.loan_product_version_id = la.loan_product_version_id
                JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
                LEFT JOIN loan_appraisals ap ON ap.loan_appraisal_id = (
                    SELECT ap2.loan_appraisal_id
                    FROM loan_appraisals ap2
                    WHERE ap2.loan_application_id = la.loan_application_id
                    ORDER BY ap2.version_number DESC
                    LIMIT 1
                )
                LEFT JOIN users u_off ON u_off.user_id = ap.officer_user_id
                LEFT JOIN risk_assessments ra ON ra.risk_assessment_id = (
                    SELECT ra2.risk_assessment_id
                    FROM risk_assessments ra2
                    WHERE ra2.loan_application_id = la.loan_application_id
                    ORDER BY ra2.assessed_at DESC, ra2.risk_assessment_id DESC
                    LIMIT 1
                )
                LEFT JOIN committee_decisions cd ON cd.committee_decision_id = (
                    SELECT cd2.committee_decision_id
                    FROM committee_decisions cd2
                    WHERE cd2.loan_application_id = la.loan_application_id
                    ORDER BY cd2.decision_round DESC
                    LIMIT 1
                )
                WHERE {" AND ".join(clauses)}
                ORDER BY la.updated_at DESC
                LIMIT :limit
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    return {
        "mode": m,
        "items": [
            {
                "loan_application_id": r["loan_application_id"],
                "application_number": r["application_number"],
                "member_id": r["member_id"],
                "member_number": r["member_number"],
                "member_name": _full_name(
                    r["first_name"], r["middle_name"], r["last_name"]
                ),
                "product_name": r["product_name"],
                "product_code": r["product_code"],
                "requested_amount": _to_float(r["requested_amount"]),
                "requested_term_months": r["requested_term_months"],
                "purpose_code": r["purpose_code"],
                "status": r["status"],
                "appraisal_version": r["appraisal_version"],
                "recommendation": r["recommendation"],
                "recommended_amount": _to_float(r["recommended_amount"])
                if r["recommended_amount"] is not None
                else None,
                "recommended_term_months": r["recommended_term_months"],
                "appraisal_submitted_at": _iso(r["appraisal_submitted_at"]),
                "officer_name": r["officer_name"],
                "risk_tier": r["risk_tier"],
                "default_probability": _to_float(r["default_probability"])
                if r["default_probability"] is not None
                else None,
                "assessment_status": r["assessment_status"],
                "latest_outcome": r["latest_outcome"],
                "latest_approved_amount": _to_float(r["latest_approved_amount"])
                if r["latest_approved_amount"] is not None
                else None,
                "latest_decided_at": _iso(r["latest_decided_at"]),
                "submitted_at": _iso(r["submitted_at"]),
                "updated_at": _iso(r["updated_at"]),
            }
            for r in rows
        ],
    }


# ---------- Case Review Detail ----------
@router.get("/cases/{app_ref}")
def get_committee_case_detail(
    app_ref: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_committee(current_user, db)
    app_row = _resolve_case(db, app_ref)
    app_id = int(app_row["loan_application_id"])

    # Member savings balances
    balance_rows = (
        db.execute(
            text(
                """
                SELECT sp.account_type, COALESCE(SUM(v.current_balance), 0) AS total
                FROM v_member_account_balances v
                JOIN savings_products sp ON sp.savings_product_id = v.savings_product_id
                WHERE v.member_id = :member_id
                GROUP BY sp.account_type
                """
            ),
            {"member_id": app_row["member_id"]},
        )
        .mappings()
        .all()
    )
    savings_summary = {r["account_type"]: _to_float(r["total"]) for r in balance_rows}

    # Member active loans summary
    active_loans = (
        db.execute(
            text(
                """
                SELECT
                    l.loan_id,
                    l.loan_number,
                    l.principal_approved,
                    l.status,
                    COALESCE(rt.principal_repaid, 0) AS principal_repaid
                FROM loans l
                LEFT JOIN v_loan_repayment_totals rt ON rt.loan_id = l.loan_id
                WHERE l.member_id = :member_id
                  AND l.status IN ('APPROVED', 'ACTIVE', 'IN_ARREARS', 'DEFAULTED')
                """
            ),
            {"member_id": app_row["member_id"]},
        )
        .mappings()
        .all()
    )
    active_loan_balance = sum(
        max(0.0, _to_float(l["principal_approved"]) - _to_float(l["principal_repaid"]))
        for l in active_loans
    )

    # Guarantors
    guarantors = (
        db.execute(
            text(
                """
                SELECT
                    g.loan_application_guarantor_id,
                    g.guarantee_amount,
                    g.status,
                    g.response_at,
                    m.member_number,
                    m.first_name,
                    m.middle_name,
                    m.last_name
                FROM loan_application_guarantors g
                JOIN members m ON m.member_id = g.guarantor_member_id
                WHERE g.loan_application_id = :app_id
                ORDER BY g.loan_application_guarantor_id ASC
                """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .all()
    )

    # Supporting documents
    documents = (
        db.execute(
            text(
                """
                SELECT
                    loan_application_document_id,
                    document_type,
                    original_filename,
                    verification_status,
                    uploaded_at,
                    reviewed_at,
                    review_note
                FROM loan_application_documents
                WHERE loan_application_id = :app_id
                ORDER BY uploaded_at DESC
                """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .all()
    )

    # Appraisals (latest first)
    appraisals = (
        db.execute(
            text(
                """
                SELECT
                    a.loan_appraisal_id,
                    a.version_number,
                    a.recommendation,
                    a.recommended_amount,
                    a.recommended_term_months,
                    a.evidence_summary,
                    a.policy_notes,
                    a.model_difference_reason,
                    a.conditions,
                    a.submitted_at,
                    a.created_at,
                    u.display_name AS officer_name
                FROM loan_appraisals a
                JOIN users u ON u.user_id = a.officer_user_id
                WHERE a.loan_application_id = :app_id
                ORDER BY a.version_number DESC
                """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .all()
    )

    # Latest risk assessment + factors
    ra = (
        db.execute(
            text(
                """
                SELECT
                    ra.risk_assessment_id,
                    ra.assessment_status,
                    ra.default_probability,
                    ra.risk_tier,
                    ra.suggested_amount,
                    ra.policy_cap_amount,
                    ra.raw_response,
                    ra.assessed_at,
                    mm.model_name,
                    mm.model_version,
                    mm.algorithm_name
                FROM risk_assessments ra
                LEFT JOIN ml_models mm ON mm.ml_model_id = ra.ml_model_id
                WHERE ra.loan_application_id = :app_id
                ORDER BY ra.assessed_at DESC, ra.risk_assessment_id DESC
                LIMIT 1
                """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .first()
    )

    risk_data = None
    if ra:
        raw_payload = {}
        if ra["raw_response"]:
            try:
                raw_payload = (
                    json.loads(ra["raw_response"])
                    if isinstance(ra["raw_response"], str)
                    else dict(ra["raw_response"])
                )
            except Exception:
                raw_payload = {}

        factors = (
            db.execute(
                text(
                    """
                    SELECT factor_code, display_label, contribution_value, direction, rank_order, explanation_text
                    FROM risk_assessment_factors
                    WHERE risk_assessment_id = :ra_id
                    ORDER BY rank_order ASC
                    """
                ),
                {"ra_id": ra["risk_assessment_id"]},
            )
            .mappings()
            .all()
        )
        risk_data = {
            "risk_assessment_id": ra["risk_assessment_id"],
            "assessment_status": ra["assessment_status"],
            "default_probability": _to_float(ra["default_probability"])
            if ra["default_probability"] is not None
            else None,
            "risk_tier": ra["risk_tier"],
            "suggested_amount": _to_float(ra["suggested_amount"])
            if ra["suggested_amount"] is not None
            else None,
            "policy_cap_amount": _to_float(ra["policy_cap_amount"])
            if ra["policy_cap_amount"] is not None
            else None,
            "baseline_probability": raw_payload.get("baseline_probability"),
            "data_quality": raw_payload.get("data_quality"),
            "missing_fields": raw_payload.get("missing_fields") or [],
            "model_name": ra["model_name"],
            "model_version": ra["model_version"],
            "algorithm_name": ra["algorithm_name"],
            "assessed_at": _iso(ra["assessed_at"]),
            "factors": [
                {
                    "factor_code": f["factor_code"],
                    "display_label": f["display_label"],
                    "contribution_value": _to_float(f["contribution_value"])
                    if f["contribution_value"] is not None
                    else None,
                    "direction": f["direction"],
                    "rank_order": f["rank_order"],
                    "explanation_text": f["explanation_text"],
                }
                for f in factors
            ],
        }

    # Prior committee decisions
    decisions = (
        db.execute(
            text(
                """
                SELECT
                    cd.committee_decision_id,
                    cd.decision_round,
                    cd.outcome,
                    cd.approved_amount,
                    cd.approved_term_months,
                    cd.conditions,
                    cd.internal_reason,
                    cd.member_explanation,
                    cd.recorded_at,
                    u.display_name AS recorded_by_name
                FROM committee_decisions cd
                LEFT JOIN users u ON u.user_id = cd.recorded_by_user_id
                WHERE cd.loan_application_id = :app_id
                ORDER BY cd.decision_round DESC
                """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .all()
    )

    # Status history
    history = (
        db.execute(
            text(
                """
                SELECT
                    h.status_history_id,
                    h.from_status,
                    h.to_status,
                    h.reason,
                    h.changed_at,
                    u.display_name AS changed_by_name
                FROM loan_application_status_history h
                LEFT JOIN users u ON u.user_id = h.changed_by_user_id
                WHERE h.loan_application_id = :app_id
                ORDER BY h.changed_at DESC, h.status_history_id DESC
                """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .all()
    )

    return {
        "application": {
            "loan_application_id": app_id,
            "application_number": app_row["application_number"],
            "product_code": app_row["product_code"],
            "product_name": app_row["product_name"],
            "version_number": app_row["version_number"],
            "annual_interest_rate": _to_float(app_row["annual_interest_rate"]),
            "interest_method": app_row["interest_method"],
            "maximum_savings_multiplier": _to_float(
                app_row["maximum_savings_multiplier"]
            ),
            "repayment_frequency": app_row["repayment_frequency"],
            "required_guarantor_count": app_row["required_guarantor_count"],
            "requested_amount": _to_float(app_row["requested_amount"]),
            "requested_term_months": app_row["requested_term_months"],
            "purpose_code": app_row["purpose_code"],
            "purpose_details": app_row["purpose_details"],
            "declared_monthly_income": _to_float(app_row["declared_monthly_income"])
            if app_row["declared_monthly_income"] is not None
            else None,
            "income_source": app_row["income_source"],
            "status": app_row["status"],
            "assigned_officer_name": app_row["assigned_officer_name"],
            "submitted_at": _iso(app_row["submitted_at"]),
            "created_at": _iso(app_row["created_at"]),
            "updated_at": _iso(app_row["updated_at"]),
        },
        "member": {
            "member_id": app_row["member_id"],
            "member_number": app_row["member_number"],
            "full_name": _full_name(
                app_row["first_name"], app_row["middle_name"], app_row["last_name"]
            ),
            "phone_e164": app_row["phone_e164"],
            "email": app_row["email"],
            "status": app_row["member_status"],
            "joined_on": _iso(app_row["joined_on"]),
            "normal_savings": savings_summary.get("NORMAL_SAVINGS", 0.0),
            "share_capital": savings_summary.get("SHARE_CAPITAL", 0.0),
            "active_loan_count": len(active_loans),
            "active_loan_balance": round(active_loan_balance, 2),
        },
        "guarantors": [
            {
                "id": g["loan_application_guarantor_id"],
                "member_number": g["member_number"],
                "full_name": _full_name(
                    g["first_name"], g["middle_name"], g["last_name"]
                ),
                "guarantee_amount": _to_float(g["guarantee_amount"])
                if g["guarantee_amount"] is not None
                else None,
                "status": g["status"],
                "response_at": _iso(g["response_at"]),
            }
            for g in guarantors
        ],
        "documents": [
            {
                "loan_application_document_id": d["loan_application_document_id"],
                "document_type": d["document_type"],
                "original_filename": d["original_filename"],
                "verification_status": d["verification_status"],
                "uploaded_at": _iso(d["uploaded_at"]),
                "reviewed_at": _iso(d["reviewed_at"]),
                "review_note": d["review_note"],
            }
            for d in documents
        ],
        "appraisals": [
            {
                "loan_appraisal_id": a["loan_appraisal_id"],
                "version_number": a["version_number"],
                "recommendation": a["recommendation"],
                "recommended_amount": _to_float(a["recommended_amount"])
                if a["recommended_amount"] is not None
                else None,
                "recommended_term_months": a["recommended_term_months"],
                "evidence_summary": a["evidence_summary"],
                "policy_notes": a["policy_notes"],
                "model_difference_reason": a["model_difference_reason"],
                "conditions": a["conditions"],
                "officer_name": a["officer_name"],
                "submitted_at": _iso(a["submitted_at"]),
                "created_at": _iso(a["created_at"]),
            }
            for a in appraisals
        ],
        "latest_risk_assessment": risk_data,
        "decisions": [
            {
                "committee_decision_id": d["committee_decision_id"],
                "decision_round": d["decision_round"],
                "outcome": d["outcome"],
                "approved_amount": _to_float(d["approved_amount"])
                if d["approved_amount"] is not None
                else None,
                "approved_term_months": d["approved_term_months"],
                "conditions": d["conditions"],
                "internal_reason": d["internal_reason"],
                "member_explanation": d["member_explanation"],
                "recorded_by_name": d["recorded_by_name"],
                "recorded_at": _iso(d["recorded_at"]),
            }
            for d in decisions
        ],
        "status_history": [
            {
                "id": h["status_history_id"],
                "from_status": h["from_status"],
                "to_status": h["to_status"],
                "reason": h["reason"],
                "changed_by_name": h["changed_by_name"] or "System",
                "changed_at": _iso(h["changed_at"]),
            }
            for h in history
        ],
    }


# ---------- Record Committee Decision ----------
@router.post(
    "/cases/{app_ref}/decision",
    status_code=status.HTTP_201_CREATED,
)
def record_committee_decision(
    app_ref: str,
    payload: CommitteeDecisionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_committee(current_user, db, write=True)
    app_row = _resolve_case(db, app_ref)
    app_id = int(app_row["loan_application_id"])

    outcome = (payload.outcome or "").strip().upper()
    if outcome not in VALID_OUTCOMES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid outcome. Allowed: {', '.join(sorted(VALID_OUTCOMES))}",
        )

    approved_amount = payload.approved_amount
    approved_term = payload.approved_term_months
    if outcome in ("APPROVED", "ADJUSTED"):
        if approved_amount is None:
            approved_amount = _to_float(app_row["requested_amount"])
        if approved_term is None:
            approved_term = int(app_row["requested_term_months"])
    else:
        approved_amount = None
        approved_term = None

    latest_appraisal_id = db.execute(
        text(
            """
            SELECT loan_appraisal_id
            FROM loan_appraisals
            WHERE loan_application_id = :app_id
            ORDER BY version_number DESC
            LIMIT 1
            """
        ),
        {"app_id": app_id},
    ).scalar()

    latest_risk_id = db.execute(
        text(
            """
            SELECT risk_assessment_id
            FROM risk_assessments
            WHERE loan_application_id = :app_id
            ORDER BY assessed_at DESC, risk_assessment_id DESC
            LIMIT 1
            """
        ),
        {"app_id": app_id},
    ).scalar()

    max_round = (
        db.execute(
            text(
                "SELECT COALESCE(MAX(decision_round), 0) FROM committee_decisions WHERE loan_application_id = :app_id"
            ),
            {"app_id": app_id},
        ).scalar()
        or 0
    )
    next_round = int(max_round) + 1

    res = db.execute(
        text(
            """
            INSERT INTO committee_decisions
                (loan_application_id, loan_appraisal_id, risk_assessment_id, decision_round,
                 outcome, approved_amount, approved_term_months, conditions,
                 internal_reason, member_explanation, recorded_by_user_id, recorded_at)
            VALUES
                (:app_id, :appraisal_id, :risk_id, :round_no,
                 :outcome, :amt, :term, :conditions,
                 :internal_reason, :member_explanation, :uid, NOW(3))
            """
        ),
        {
            "app_id": app_id,
            "appraisal_id": latest_appraisal_id,
            "risk_id": latest_risk_id,
            "round_no": next_round,
            "outcome": outcome,
            "amt": approved_amount,
            "term": approved_term,
            "conditions": (payload.conditions or "").strip() or None,
            "internal_reason": payload.internal_reason.strip(),
            "member_explanation": (payload.member_explanation or "").strip() or None,
            "uid": current_user.user_id,
        },
    )
    decision_id = int(res.lastrowid)

    # Optional individual vote record
    if payload.vote:
        v = payload.vote.strip().upper()
        if v in VALID_VOTES:
            db.execute(
                text(
                    """
                    INSERT INTO committee_votes
                        (committee_decision_id, committee_member_user_id, vote, reason, voted_at)
                    VALUES
                        (:decision_id, :uid, :vote, :reason, NOW(3))
                    ON DUPLICATE KEY UPDATE vote = VALUES(vote), reason = VALUES(reason), voted_at = NOW(3)
                    """
                ),
                {
                    "decision_id": decision_id,
                    "uid": current_user.user_id,
                    "vote": v,
                    "reason": payload.internal_reason.strip()[:2000],
                },
            )

    new_status = OUTCOME_TO_APP_STATUS[outcome]
    old_status = app_row["status"]

    db.execute(
        text(
            """
            UPDATE loan_applications
            SET status = :new_status, updated_at = NOW(3)
            WHERE loan_application_id = :app_id
            """
        ),
        {"new_status": new_status, "app_id": app_id},
    )

    db.execute(
        text(
            """
            INSERT INTO loan_application_status_history
                (loan_application_id, from_status, to_status, reason, changed_by_user_id, changed_at)
            VALUES
                (:app_id, :from_status, :to_status, :reason, :uid, NOW(3))
            """
        ),
        {
            "app_id": app_id,
            "from_status": old_status,
            "to_status": new_status,
            "reason": f"Committee decision round {next_round}: {outcome}.",
            "uid": current_user.user_id,
        },
    )

    # Create loans record atomically if APPROVED or ADJUSTED and not already created
    loan_number = None
    if outcome in ("APPROVED", "ADJUSTED"):
        existing_loan = db.execute(
            text(
                "SELECT loan_number FROM loans WHERE loan_application_id = :app_id LIMIT 1"
            ),
            {"app_id": app_id},
        ).scalar()
        if existing_loan:
            loan_number = existing_loan
        else:
            loan_number = _generate_loan_number(db)
            db.execute(
                text(
                    """
                    INSERT INTO loans
                        (loan_number, loan_application_id, member_id, loan_product_version_id,
                         principal_approved, annual_interest_rate_snapshot, interest_method_snapshot,
                         term_months, repayment_frequency, status, approved_at, created_at)
                    VALUES
                        (:loan_number, :app_id, :member_id, :prod_ver_id,
                         :principal, :rate, :method,
                         :term_months, :freq, 'APPROVED', NOW(3), NOW(3))
                    """
                ),
                {
                    "loan_number": loan_number,
                    "app_id": app_id,
                    "member_id": app_row["member_id"],
                    "prod_ver_id": app_row["loan_product_version_id"],
                    "principal": approved_amount,
                    "rate": _to_float(app_row["annual_interest_rate"]),
                    "method": app_row["interest_method"],
                    "term_months": approved_term,
                    "freq": app_row["repayment_frequency"],
                },
            )

    # Member notification (STRICT: member_explanation ONLY — never internal_reason or ML/risk info)
    if app_row.get("member_user_id"):
        label_map = {
            "APPROVED": "Loan Approved",
            "ADJUSTED": "Loan Approved with Adjustments",
            "DECLINED": "Loan Application Declined",
            "RETURNED_FOR_CLARIFICATION": "Application Under Further Review",
        }
        ntype_map = {
            "APPROVED": "SUCCESS",
            "ADJUSTED": "INFO",
            "DECLINED": "ERROR",
            "RETURNED_FOR_CLARIFICATION": "WARNING",
        }
        safe_msg = (payload.member_explanation or "").strip() or (
            f"The Credit Committee has recorded a decision ({outcome.replace('_', ' ').title()}) on {app_row['application_number']}."
        )
        db.execute(
            text(
                """
                INSERT INTO notifications
                    (user_id, event_code, notification_type, title, message, target_path, entity_type, entity_id, created_at)
                VALUES
                    (:uid, :event_code, :ntype, :title, :msg, '/member/loans/applications', 'LOAN_APPLICATION', :app_id, NOW(3))
                """
            ),
            {
                "uid": app_row["member_user_id"],
                "event_code": f"COMMITTEE_{outcome}",
                "ntype": ntype_map[outcome],
                "title": f"{label_map[outcome]} ({app_row['application_number']})",
                "msg": safe_msg[:950],
                "app_id": app_id,
            },
        )

    # Notify assigned officer
    if app_row.get("assigned_officer_user_id"):
        db.execute(
            text(
                """
                INSERT INTO notifications
                    (user_id, event_code, notification_type, title, message, target_path, entity_type, entity_id, created_at)
                VALUES
                    (:uid, :event_code, 'INFO', :title, :msg, :target_path, 'LOAN_APPLICATION', :app_id, NOW(3))
                """
            ),
            {
                "uid": app_row["assigned_officer_user_id"],
                "event_code": f"COMMITTEE_{outcome}",
                "title": f"Committee Decision: {app_row['application_number']}",
                "msg": f"Outcome recorded: {outcome.replace('_', ' ').title()} (round {next_round}).",
                "target_path": f"/officer/applications/{app_row['application_number']}",
                "app_id": app_id,
            },
        )

    notify_role(
        db,
        "ADMINISTRATOR",
        event_code=f"COMMITTEE_{outcome}",
        title=f"Committee Decision: {app_row['application_number']}",
        message=f"Outcome recorded: {outcome.replace('_', ' ').title()} (round {next_round}).",
        target_path="/admin/loans/applications",
        entity_type="LOAN_APPLICATION",
        entity_id=app_id,
        notification_type="SUCCESS" if outcome == "APPROVED" else "INFO",
        exclude_user_id=current_user.user_id,
    )

    if outcome in ("APPROVED", "ADJUSTED"):
        notify_role(
            db,
            "ACCOUNTANT",
            event_code=f"LOAN_{outcome}_FOR_DISBURSEMENT",
            title=f"Approved Loan Ready ({loan_number or app_row['application_number']})",
            message=f"{app_row['application_number']} was {outcome.lower()} for KSh {float(approved_amount or 0):,.2f} and awaits disbursement.",
            target_path="/finance/transactions",
            entity_type="LOAN_APPLICATION",
            entity_id=app_id,
            notification_type="SUCCESS",
            exclude_user_id=current_user.user_id,
        )

    db.commit()

    return {
        "committee_decision_id": decision_id,
        "decision_round": next_round,
        "application_number": app_row["application_number"],
        "outcome": outcome,
        "status": new_status,
        "loan_number": loan_number,
    }


# ---------- Decision History ----------
@router.get("/decisions")
def list_committee_decisions(
    q: str = Query(default="", max_length=100),
    outcome: str = Query(default="ALL"),
    limit: int = Query(default=100, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_committee(current_user, db)

    clauses = ["1=1"]
    params: dict = {"limit": limit}

    if outcome and outcome.upper() != "ALL":
        clauses.append("cd.outcome = :outcome")
        params["outcome"] = outcome.strip().upper()

    if q and q.strip():
        clauses.append(
            "(la.application_number LIKE :q OR m.member_number LIKE :q OR m.first_name LIKE :q OR m.last_name LIKE :q)"
        )
        params["q"] = f"%{q.strip()}%"

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    cd.committee_decision_id,
                    cd.decision_round,
                    cd.outcome,
                    cd.approved_amount,
                    cd.approved_term_months,
                    cd.conditions,
                    cd.internal_reason,
                    cd.member_explanation,
                    cd.recorded_at,
                    la.application_number,
                    la.requested_amount,
                    m.member_number,
                    m.first_name,
                    m.middle_name,
                    m.last_name,
                    lp.product_name,
                    ra.risk_tier,
                    ra.default_probability,
                    u.display_name AS recorded_by_name
                FROM committee_decisions cd
                JOIN loan_applications la ON la.loan_application_id = cd.loan_application_id
                JOIN members m ON m.member_id = la.member_id
                JOIN loan_product_versions lpv ON lpv.loan_product_version_id = la.loan_product_version_id
                JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
                LEFT JOIN risk_assessments ra ON ra.risk_assessment_id = cd.risk_assessment_id
                LEFT JOIN users u ON u.user_id = cd.recorded_by_user_id
                WHERE {" AND ".join(clauses)}
                ORDER BY cd.recorded_at DESC, cd.committee_decision_id DESC
                LIMIT :limit
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    return {
        "items": [
            {
                "committee_decision_id": r["committee_decision_id"],
                "decision_round": r["decision_round"],
                "application_number": r["application_number"],
                "member_number": r["member_number"],
                "member_name": _full_name(
                    r["first_name"], r["middle_name"], r["last_name"]
                ),
                "product_name": r["product_name"],
                "requested_amount": _to_float(r["requested_amount"]),
                "outcome": r["outcome"],
                "approved_amount": _to_float(r["approved_amount"])
                if r["approved_amount"] is not None
                else None,
                "approved_term_months": r["approved_term_months"],
                "conditions": r["conditions"],
                "internal_reason": r["internal_reason"],
                "member_explanation": r["member_explanation"],
                "risk_tier": r["risk_tier"],
                "default_probability": _to_float(r["default_probability"])
                if r["default_probability"] is not None
                else None,
                "recorded_by_name": r["recorded_by_name"],
                "recorded_at": _iso(r["recorded_at"]),
            }
            for r in rows
        ]
    }


# ---------- Reports ----------
@router.get("/reports")
def get_committee_reports(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_committee(current_user, db)

    by_outcome = (
        db.execute(
            text(
                """
                SELECT
                    outcome,
                    COUNT(*) AS count,
                    COALESCE(SUM(approved_amount), 0) AS total_approved
                FROM committee_decisions
                GROUP BY outcome
                ORDER BY count DESC
                """
            )
        )
        .mappings()
        .all()
    )

    by_tier = (
        db.execute(
            text(
                """
                SELECT
                    COALESCE(ra.risk_tier, 'UNCLASSIFIED') AS risk_tier,
                    COUNT(*) AS count
                FROM committee_decisions cd
                LEFT JOIN risk_assessments ra ON ra.risk_assessment_id = cd.risk_assessment_id
                GROUP BY COALESCE(ra.risk_tier, 'UNCLASSIFIED')
                ORDER BY count DESC
                """
            )
        )
        .mappings()
        .all()
    )

    awaiting = (
        db.execute(
            text(
                "SELECT COUNT(*) FROM loan_applications WHERE status = 'AWAITING_COMMITTEE'"
            )
        ).scalar()
        or 0
    )

    outcome_map = {r["outcome"]: int(r["count"]) for r in by_outcome}
    total_approved_value = sum(_to_float(r["total_approved"]) for r in by_outcome)

    return {
        "generated_by": current_user.display_name,
        "awaiting_committee": int(awaiting),
        "total_decisions": sum(outcome_map.values()),
        "approved_count": outcome_map.get("APPROVED", 0),
        "adjusted_count": outcome_map.get("ADJUSTED", 0),
        "declined_count": outcome_map.get("DECLINED", 0),
        "returned_count": outcome_map.get("RETURNED_FOR_CLARIFICATION", 0),
        "total_approved_value": round(total_approved_value, 2),
        "decisions_by_outcome": [
            {
                "outcome": r["outcome"],
                "count": int(r["count"]),
                "total_approved": _to_float(r["total_approved"]),
            }
            for r in by_outcome
        ],
        "decisions_by_risk_tier": [
            {"risk_tier": r["risk_tier"], "count": int(r["count"])} for r in by_tier
        ],
    }


# ---------- Notifications ----------
@router.get("/notifications")
def list_committee_notifications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_committee(current_user, db)

    rows = (
        db.execute(
            text(
                """
                SELECT notification_id, event_code, notification_type, title, message, target_path, read_at, created_at
                FROM notifications
                WHERE user_id = :uid
                ORDER BY created_at DESC
                LIMIT 50
                """
            ),
            {"uid": current_user.user_id},
        )
        .mappings()
        .all()
    )

    unread_count = sum(1 for r in rows if r["read_at"] is None)
    return {
        "unread_count": unread_count,
        "items": [
            {
                "notification_id": r["notification_id"],
                "event_code": r["event_code"],
                "notification_type": r["notification_type"],
                "title": r["title"],
                "message": r["message"],
                "target_path": r["target_path"],
                "read_at": _iso(r["read_at"]),
                "unread": r["read_at"] is None,
                "created_at": _iso(r["created_at"]),
            }
            for r in rows
        ],
    }


@router.post("/notifications/{notification_id}/read")
def mark_committee_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_committee(current_user, db)
    db.execute(
        text(
            """
            UPDATE notifications
            SET read_at = COALESCE(read_at, NOW(3))
            WHERE notification_id = :nid AND user_id = :uid
            """
        ),
        {"nid": notification_id, "uid": current_user.user_id},
    )
    db.commit()
    return {"notification_id": notification_id, "unread": False}


@router.post("/notifications/read-all")
def mark_all_committee_notifications_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_committee(current_user, db)
    db.execute(
        text(
            """
            UPDATE notifications
            SET read_at = NOW(3)
            WHERE user_id = :uid AND read_at IS NULL
            """
        ),
        {"uid": current_user.user_id},
    )
    db.commit()
    return {"status": "ok"}
