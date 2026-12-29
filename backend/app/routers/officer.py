from datetime import datetime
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

router = APIRouter(prefix="/api/officer", tags=["Credit Officer"])

OFFICER_ROLES = {"CREDIT_OFFICER", "CREDIT_COMMITTEE", "ADMINISTRATOR"}
OFFICER_WRITE_ROLES = {"CREDIT_OFFICER", "ADMINISTRATOR"}

VALID_APP_STATUSES = {
    "DRAFT",
    "SUBMITTED",
    "PENDING_REVIEW",
    "UNDER_REVIEW",
    "MORE_INFO_NEEDED",
    "APPRAISAL_DRAFT",
    "AWAITING_COMMITTEE",
    "RETURNED_FOR_APPRAISAL",
    "APPROVED",
    "ADJUSTED",
    "DECLINED",
    "WITHDRAWN",
    "CLOSED",
}

VALID_RECOMMENDATIONS = {
    "RECOMMEND_APPROVAL",
    "RECOMMEND_ADJUSTMENT",
    "RECOMMEND_DECLINE",
    "RETURN_FOR_INFORMATION",
}

QUEUE_ACTIVE_STATUSES = {
    "SUBMITTED",
    "PENDING_REVIEW",
    "UNDER_REVIEW",
    "MORE_INFO_NEEDED",
    "APPRAISAL_DRAFT",
    "RETURNED_FOR_APPRAISAL",
}


# ---------- Schemas ----------
class StatusUpdateRequest(BaseModel):
    status: str
    reason: Optional[str] = Field(None, max_length=1000)


class InfoRequestCreate(BaseModel):
    request_message: str = Field(..., min_length=5, max_length=2000)
    due_at: Optional[datetime] = None


class AppraisalSubmitRequest(BaseModel):
    recommendation: str
    recommended_amount: Optional[float] = Field(None, gt=0)
    recommended_term_months: Optional[int] = Field(None, gt=0)
    evidence_summary: str = Field(..., min_length=5)
    policy_notes: Optional[str] = None
    model_difference_reason: Optional[str] = None
    conditions: Optional[str] = None
    submit_to_committee: bool = True


# ---------- Helpers ----------
def _require_officer(current_user: User, db: Session, write: bool = False) -> None:
    roles = set(get_user_roles(db, current_user.user_id))
    allowed = OFFICER_WRITE_ROLES if write else OFFICER_ROLES
    if not (roles & allowed):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Authorized Credit Officer access required.",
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


def _resolve_application(db: Session, app_ref: str) -> dict:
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
            LEFT JOIN users u_member ON u_member.member_id = m.member_id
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
            detail="Loan application not found.",
        )
    return dict(row)


# ---------- Dashboard & Sidebar Counts ----------
@router.get("/dashboard")
def get_officer_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)

    status_counts_rows = (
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
    counts_by_status = {r["status"]: int(r["cnt"]) for r in status_counts_rows}

    queue_count = sum(counts_by_status.get(s, 0) for s in QUEUE_ACTIVE_STATUSES)
    awaiting_committee = counts_by_status.get("AWAITING_COMMITTEE", 0)
    more_info_count = counts_by_status.get("MORE_INFO_NEEDED", 0)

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

    active_loans_count = (
        db.execute(
            text(
                "SELECT COUNT(*) FROM loans WHERE status IN ('ACTIVE','IN_ARREARS','DEFAULTED')"
            )
        ).scalar()
        or 0
    )

    arrears_count = (
        db.execute(
            text(
                "SELECT COUNT(*) FROM loans WHERE status IN ('IN_ARREARS','DEFAULTED')"
            )
        ).scalar()
        or 0
    )

    risk_alerts_count = (
        db.execute(
            text(
                """
            SELECT COUNT(*)
            FROM risk_assessments
            WHERE assessment_status IN ('FAILED','UNAVAILABLE','STALE','INCOMPLETE')
            """
            )
        ).scalar()
        or 0
    )

    recent_apps = (
        db.execute(
            text(
                """
            SELECT
                la.loan_application_id,
                la.application_number,
                la.requested_amount,
                la.status,
                la.updated_at,
                m.member_number,
                m.first_name,
                m.middle_name,
                m.last_name,
                lp.product_name
            FROM loan_applications la
            JOIN members m ON m.member_id = la.member_id
            JOIN loan_product_versions lpv ON lpv.loan_product_version_id = la.loan_product_version_id
            JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
            WHERE la.status <> 'DRAFT'
            ORDER BY la.updated_at DESC
            LIMIT 8
            """
            )
        )
        .mappings()
        .all()
    )

    return {
        "counts": {
            "queue": int(queue_count),
            "more_info_needed": int(more_info_count),
            "awaiting_committee": int(awaiting_committee),
            "active_loans": int(active_loans_count),
            "arrears": int(arrears_count),
            "risk_alerts": int(risk_alerts_count),
            "unread_notifications": int(unread_notifications),
            "by_status": counts_by_status,
        },
        "recent_applications": [
            {
                "loan_application_id": r["loan_application_id"],
                "application_number": r["application_number"],
                "member_number": r["member_number"],
                "member_name": _full_name(
                    r["first_name"], r["middle_name"], r["last_name"]
                ),
                "product_name": r["product_name"],
                "requested_amount": _to_float(r["requested_amount"]),
                "status": r["status"],
                "updated_at": _iso(r["updated_at"]),
            }
            for r in recent_apps
        ],
    }


# ---------- Queue ----------
@router.get("/queue")
def list_application_queue(
    status_filter: Optional[str] = Query(None, alias="status"),
    q: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)

    clauses = ["la.status <> 'DRAFT'"]
    params = {"limit": limit}

    if status_filter and status_filter.upper() != "ALL":
        sf = status_filter.strip().upper()
        if sf == "ACTIVE_QUEUE":
            clauses.append(
                "la.status IN ('SUBMITTED','PENDING_REVIEW','UNDER_REVIEW','MORE_INFO_NEEDED','APPRAISAL_DRAFT','RETURNED_FOR_APPRAISAL')"
            )
        else:
            clauses.append("la.status = :status_filter")
            params["status_filter"] = sf

    if q and q.strip():
        clauses.append(
            "(la.application_number LIKE :q OR m.member_number LIKE :q OR m.first_name LIKE :q OR m.last_name LIKE :q)"
        )
        params["q"] = f"%{q.strip()}%"

    where_sql = " AND ".join(clauses)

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
                m.member_id,
                m.member_number,
                m.first_name,
                m.middle_name,
                m.last_name,
                lp.product_name,
                lp.product_code,
                u_off.display_name AS assigned_officer_name,
                ra.risk_tier,
                ra.default_probability,
                ra.assessment_status
            FROM loan_applications la
            JOIN members m ON m.member_id = la.member_id
            JOIN loan_product_versions lpv ON lpv.loan_product_version_id = la.loan_product_version_id
            JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
            LEFT JOIN users u_off ON u_off.user_id = la.assigned_officer_user_id
            LEFT JOIN risk_assessments ra ON ra.risk_assessment_id = (
                SELECT ra2.risk_assessment_id
                FROM risk_assessments ra2
                WHERE ra2.loan_application_id = la.loan_application_id
                ORDER BY ra2.assessed_at DESC, ra2.risk_assessment_id DESC
                LIMIT 1
            )
            WHERE {where_sql}
            ORDER BY COALESCE(la.submitted_at, la.created_at) DESC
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
                "assigned_officer_name": r["assigned_officer_name"],
                "submitted_at": _iso(r["submitted_at"]),
                "updated_at": _iso(r["updated_at"]),
                "risk_tier": r["risk_tier"],
                "default_probability": _to_float(r["default_probability"])
                if r["default_probability"] is not None
                else None,
                "assessment_status": r["assessment_status"],
            }
            for r in rows
        ]
    }


# ---------- Application Detail ----------
@router.get("/applications/{app_ref}")
def get_application_detail(
    app_ref: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)
    app_row = _resolve_application(db, app_ref)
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

    # Guarantors
    guarantor_rows = (
        db.execute(
            text(
                """
            SELECT
                g.loan_application_guarantor_id,
                g.guarantor_member_id,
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

    # Documents
    doc_rows = (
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

    # Info requests & responses
    info_rows = (
        db.execute(
            text(
                """
            SELECT
                r.loan_information_request_id,
                r.request_message,
                r.due_at,
                r.status,
                r.created_at,
                r.responded_at,
                u.display_name AS requested_by_name
            FROM loan_information_requests r
            JOIN users u ON u.user_id = r.requested_by_user_id
            WHERE r.loan_application_id = :app_id
            ORDER BY r.created_at DESC
            """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .all()
    )

    # Appraisals
    appraisal_rows = (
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

    # Eligibility checks
    elig_rows = (
        db.execute(
            text(
                """
            SELECT rule_code, rule_version, result, explanation, checked_at
            FROM eligibility_check_results
            WHERE loan_application_id = :app_id
            ORDER BY checked_at DESC
            """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .all()
    )

    # Latest risk assessment
    risk_row = (
        db.execute(
            text(
                """
            SELECT
                risk_assessment_id,
                assessment_status,
                default_probability,
                risk_tier,
                suggested_amount,
                policy_cap_amount,
                feature_schema_version,
                error_code,
                error_message_safe,
                assessed_at
            FROM risk_assessments
            WHERE loan_application_id = :app_id
            ORDER BY assessed_at DESC, risk_assessment_id DESC
            LIMIT 1
            """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .first()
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
        },
        "guarantors": [
            {
                "id": g["loan_application_guarantor_id"],
                "member_id": g["guarantor_member_id"],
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
            for g in guarantor_rows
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
            for d in doc_rows
        ],
        "info_requests": [
            {
                "loan_information_request_id": r["loan_information_request_id"],
                "request_message": r["request_message"],
                "due_at": _iso(r["due_at"]),
                "status": r["status"],
                "requested_by_name": r["requested_by_name"],
                "created_at": _iso(r["created_at"]),
                "responded_at": _iso(r["responded_at"]),
            }
            for r in info_rows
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
            for a in appraisal_rows
        ],
        "eligibility_checks": [
            {
                "rule_code": e["rule_code"],
                "rule_version": e["rule_version"],
                "result": e["result"],
                "explanation": e["explanation"],
                "checked_at": _iso(e["checked_at"]),
            }
            for e in elig_rows
        ],
        "latest_risk_assessment": (
            {
                "risk_assessment_id": risk_row["risk_assessment_id"],
                "assessment_status": risk_row["assessment_status"],
                "default_probability": _to_float(risk_row["default_probability"])
                if risk_row["default_probability"] is not None
                else None,
                "risk_tier": risk_row["risk_tier"],
                "suggested_amount": _to_float(risk_row["suggested_amount"])
                if risk_row["suggested_amount"] is not None
                else None,
                "policy_cap_amount": _to_float(risk_row["policy_cap_amount"])
                if risk_row["policy_cap_amount"] is not None
                else None,
                "feature_schema_version": risk_row["feature_schema_version"],
                "error_code": risk_row["error_code"],
                "error_message_safe": risk_row["error_message_safe"],
                "assessed_at": _iso(risk_row["assessed_at"]),
            }
            if risk_row
            else None
        ),
    }


# ---------- Status Update ----------
@router.patch("/applications/{app_ref}/status")
def update_application_status(
    app_ref: str,
    payload: StatusUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db, write=True)
    app_row = _resolve_application(db, app_ref)
    app_id = int(app_row["loan_application_id"])

    new_status = payload.status.strip().upper()
    if new_status not in VALID_APP_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid status: {new_status}",
        )

    old_status = app_row["status"]
    db.execute(
        text(
            """
            UPDATE loan_applications
            SET status = :new_status,
                assigned_officer_user_id = COALESCE(assigned_officer_user_id, :officer_id),
                updated_at = NOW(3)
            WHERE loan_application_id = :app_id
            """
        ),
        {
            "new_status": new_status,
            "officer_id": current_user.user_id,
            "app_id": app_id,
        },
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
            "reason": (payload.reason or "").strip() or None,
            "uid": current_user.user_id,
        },
    )
    db.commit()

    return {
        "loan_application_id": app_id,
        "application_number": app_row["application_number"],
        "from_status": old_status,
        "status": new_status,
    }


# ---------- Request More Information ----------
@router.post(
    "/applications/{app_ref}/info-requests",
    status_code=status.HTTP_201_CREATED,
)
def create_info_request(
    app_ref: str,
    payload: InfoRequestCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db, write=True)
    app_row = _resolve_application(db, app_ref)
    app_id = int(app_row["loan_application_id"])

    msg = payload.request_message.strip()
    res = db.execute(
        text(
            """
            INSERT INTO loan_information_requests
                (loan_application_id, requested_by_user_id, request_message, due_at, status, created_at)
            VALUES
                (:app_id, :uid, :msg, :due_at, 'OPEN', NOW(3))
            """
        ),
        {
            "app_id": app_id,
            "uid": current_user.user_id,
            "msg": msg,
            "due_at": payload.due_at,
        },
    )

    old_status = app_row["status"]
    db.execute(
        text(
            """
            UPDATE loan_applications
            SET status = 'MORE_INFO_NEEDED',
                assigned_officer_user_id = COALESCE(assigned_officer_user_id, :uid),
                updated_at = NOW(3)
            WHERE loan_application_id = :app_id
            """
        ),
        {"uid": current_user.user_id, "app_id": app_id},
    )

    db.execute(
        text(
            """
            INSERT INTO loan_application_status_history
                (loan_application_id, from_status, to_status, reason, changed_by_user_id, changed_at)
            VALUES
                (:app_id, :from_status, 'MORE_INFO_NEEDED', :reason, :uid, NOW(3))
            """
        ),
        {
            "app_id": app_id,
            "from_status": old_status,
            "reason": f"More information requested: {msg[:250]}",
            "uid": current_user.user_id,
        },
    )

    if app_row.get("member_user_id"):
        db.execute(
            text(
                """
                INSERT INTO notifications
                    (user_id, event_code, notification_type, title, message, target_path, entity_type, entity_id, created_at)
                VALUES
                    (:target_uid, 'LOAN_INFO_REQUESTED', 'WARNING', :title, :msg,
                     '/member/loans/requests', 'loan_application', :app_id, NOW(3))
                """
            ),
            {
                "target_uid": app_row["member_user_id"],
                "title": f"Action needed: {app_row['application_number']}",
                "msg": msg[:950],
                "app_id": app_id,
            },
        )

    db.commit()

    return {
        "loan_information_request_id": res.lastrowid,
        "application_number": app_row["application_number"],
        "status": "MORE_INFO_NEEDED",
    }


# ---------- Appraisal Submission ----------
@router.post(
    "/applications/{app_ref}/appraisals",
    status_code=status.HTTP_201_CREATED,
)
def submit_appraisal(
    app_ref: str,
    payload: AppraisalSubmitRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db, write=True)
    app_row = _resolve_application(db, app_ref)
    app_id = int(app_row["loan_application_id"])

    rec = payload.recommendation.strip().upper()
    if rec not in VALID_RECOMMENDATIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid recommendation. Allowed: {', '.join(sorted(VALID_RECOMMENDATIONS))}",
        )

    max_ver = (
        db.execute(
            text(
                "SELECT COALESCE(MAX(version_number), 0) FROM loan_appraisals WHERE loan_application_id = :app_id"
            ),
            {"app_id": app_id},
        ).scalar()
        or 0
    )
    next_version = int(max_ver) + 1

    res = db.execute(
        text(
            """
            INSERT INTO loan_appraisals
                (loan_application_id, version_number, officer_user_id, recommendation,
                 recommended_amount, recommended_term_months, evidence_summary,
                 policy_notes, model_difference_reason, conditions, submitted_at, created_at)
            VALUES
                (:app_id, :ver, :uid, :rec,
                 :rec_amt, :rec_term, :evidence,
                 :policy_notes, :model_diff, :conditions,
                 CASE WHEN :submit_flag = 1 THEN NOW(3) ELSE NULL END, NOW(3))
            """
        ),
        {
            "app_id": app_id,
            "ver": next_version,
            "uid": current_user.user_id,
            "rec": rec,
            "rec_amt": payload.recommended_amount,
            "rec_term": payload.recommended_term_months,
            "evidence": payload.evidence_summary.strip(),
            "policy_notes": (payload.policy_notes or "").strip() or None,
            "model_diff": (payload.model_difference_reason or "").strip() or None,
            "conditions": (payload.conditions or "").strip() or None,
            "submit_flag": 1 if payload.submit_to_committee else 0,
        },
    )

    new_status = (
        "AWAITING_COMMITTEE" if payload.submit_to_committee else "APPRAISAL_DRAFT"
    )
    old_status = app_row["status"]

    db.execute(
        text(
            """
            UPDATE loan_applications
            SET status = :new_status,
                assigned_officer_user_id = COALESCE(assigned_officer_user_id, :uid),
                updated_at = NOW(3)
            WHERE loan_application_id = :app_id
            """
        ),
        {"new_status": new_status, "uid": current_user.user_id, "app_id": app_id},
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
            "reason": f"Appraisal v{next_version} ({rec}) recorded by officer.",
            "uid": current_user.user_id,
        },
    )

    if payload.submit_to_committee:
        notify_role(
            db,
            "ADMINISTRATOR",
            event_code="APPRAISAL_SUBMITTED_TO_COMMITTEE",
            title=f"Appraisal Sent to Committee ({app_row['application_number']})",
            message=f"{current_user.display_name} submitted appraisal v{next_version} ({rec.replace('_', ' ').title()}) for {app_row['application_number']}.",
            target_path="/admin/loans/committee",
            entity_type="LOAN_APPLICATION",
            entity_id=app_id,
            notification_type="PENDING",
            exclude_user_id=current_user.user_id,
        )

    notify_role(
        db,
        "CREDIT_COMMITTEE",
        event_code="APPRAISAL_SUBMITTED_TO_COMMITTEE",
        title=f"Case Ready for Decision ({app_row['application_number']})",
        message=f"{current_user.display_name} submitted appraisal v{next_version} ({rec.replace('_', ' ').title()}) for {app_row['application_number']}.",
        target_path=f"/committee/cases/{app_row['application_number']}",
        entity_type="LOAN_APPLICATION",
        entity_id=app_id,
        notification_type="PENDING",
        exclude_user_id=current_user.user_id,
    )

    db.commit()

    return {
        "loan_appraisal_id": res.lastrowid,
        "version_number": next_version,
        "application_number": app_row["application_number"],
        "status": new_status,
    }


# ---------- Activity History ----------
@router.get("/applications/{app_ref}/history")
def get_application_history(
    app_ref: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)
    app_row = _resolve_application(db, app_ref)
    app_id = int(app_row["loan_application_id"])

    rows = (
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

    risk_rows = (
        db.execute(
            text(
                """
            SELECT
                ra.risk_assessment_id,
                ra.assessment_status,
                ra.default_probability,
                ra.risk_tier,
                ra.assessed_at,
                COALESCE(mm.model_version, mm.model_name) AS model_version
            FROM risk_assessments ra
            LEFT JOIN ml_models mm ON mm.ml_model_id = ra.ml_model_id
            WHERE ra.loan_application_id = :app_id
            ORDER BY ra.assessed_at DESC, ra.risk_assessment_id DESC
            """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .all()
    )

    history_items = [
        {
            "id": r["status_history_id"],
            "from_status": r["from_status"],
            "to_status": r["to_status"],
            "reason": r["reason"],
            "actor_name": r["changed_by_name"] or "System",
            "changed_by_name": r["changed_by_name"] or "System",
            "changed_at": _iso(r["changed_at"]),
        }
        for r in rows
    ]

    return {
        "application_number": app_row["application_number"],
        "items": history_items,
        "status_history": history_items,
        "risk_assessments": [
            {
                "risk_assessment_id": r["risk_assessment_id"],
                "assessment_status": r["assessment_status"],
                "default_probability": _to_float(r["default_probability"])
                if r["default_probability"] is not None
                else None,
                "risk_tier": r["risk_tier"],
                "model_version": r["model_version"],
                "assessed_at": _iso(r["assessed_at"]),
            }
            for r in risk_rows
        ],
    }


# ---------- Risk Assessments ----------
@router.get("/risk-assessments")
def list_risk_assessments(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)

    rows = (
        db.execute(
            text(
                """
            SELECT
                ra.risk_assessment_id,
                ra.loan_application_id,
                ra.assessment_status,
                ra.default_probability,
                ra.risk_tier,
                ra.suggested_amount,
                ra.policy_cap_amount,
                ra.error_message_safe,
                ra.assessed_at,
                la.application_number,
                la.requested_amount,
                la.status AS application_status,
                m.member_number,
                m.first_name,
                m.middle_name,
                m.last_name,
                lp.product_name,
                mm.model_name,
                mm.model_version,
                mm.algorithm_name
            FROM risk_assessments ra
            JOIN loan_applications la ON la.loan_application_id = ra.loan_application_id
            JOIN members m ON m.member_id = la.member_id
            JOIN loan_product_versions lpv ON lpv.loan_product_version_id = la.loan_product_version_id
            JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
            LEFT JOIN ml_models mm ON mm.ml_model_id = ra.ml_model_id
            ORDER BY ra.assessed_at DESC, ra.risk_assessment_id DESC
            LIMIT 200
            """
            )
        )
        .mappings()
        .all()
    )

    return {
        "items": [
            {
                "risk_assessment_id": r["risk_assessment_id"],
                "loan_application_id": r["loan_application_id"],
                "application_number": r["application_number"],
                "member_number": r["member_number"],
                "member_name": _full_name(
                    r["first_name"], r["middle_name"], r["last_name"]
                ),
                "product_name": r["product_name"],
                "requested_amount": _to_float(r["requested_amount"]),
                "application_status": r["application_status"],
                "assessment_status": r["assessment_status"],
                "default_probability": _to_float(r["default_probability"])
                if r["default_probability"] is not None
                else None,
                "risk_tier": r["risk_tier"],
                "suggested_amount": _to_float(r["suggested_amount"])
                if r["suggested_amount"] is not None
                else None,
                "policy_cap_amount": _to_float(r["policy_cap_amount"])
                if r["policy_cap_amount"] is not None
                else None,
                "model_name": r["model_name"],
                "model_version": r["model_version"],
                "algorithm_name": r["algorithm_name"],
                "error_message_safe": r["error_message_safe"],
                "assessed_at": _iso(r["assessed_at"]),
            }
            for r in rows
        ]
    }


@router.get("/applications/{app_ref}/risk")
def get_application_risk(
    app_ref: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)
    app_row = _resolve_application(db, app_ref)
    app_id = int(app_row["loan_application_id"])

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
                ra.input_cutoff_at,
                ra.feature_schema_version,
                ra.error_code,
                ra.error_message_safe,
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

    if not ra:
        return {
            "application_number": app_row["application_number"],
            "requested_amount": _to_float(app_row["requested_amount"]),
            "assessment": None,
            "factors": [],
            "features": [],
        }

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

    features = (
        db.execute(
            text(
                """
            SELECT feature_code, feature_type, numeric_value, text_value, boolean_value, date_value
            FROM risk_assessment_features
            WHERE risk_assessment_id = :ra_id
            ORDER BY feature_code ASC
            """
            ),
            {"ra_id": ra["risk_assessment_id"]},
        )
        .mappings()
        .all()
    )

    return {
        "application_number": app_row["application_number"],
        "requested_amount": _to_float(app_row["requested_amount"]),
        "assessment": {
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
            "input_cutoff_at": _iso(ra["input_cutoff_at"]),
            "feature_schema_version": ra["feature_schema_version"],
            "error_code": ra["error_code"],
            "error_message_safe": ra["error_message_safe"],
            "assessed_at": _iso(ra["assessed_at"]),
            "model_name": ra["model_name"],
            "model_version": ra["model_version"],
            "algorithm_name": ra["algorithm_name"],
        },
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
        "features": [
            {
                "feature_code": ft["feature_code"],
                "feature_type": ft["feature_type"],
                "numeric_value": _to_float(ft["numeric_value"])
                if ft["numeric_value"] is not None
                else None,
                "text_value": ft["text_value"],
                "boolean_value": ft["boolean_value"],
                "date_value": _iso(ft["date_value"]),
            }
            for ft in features
        ],
    }


# ---------- Active Loans Portfolio ----------
@router.get("/active-loans")
def list_officer_active_loans(
    status_filter: Optional[str] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)

    clauses = ["1=1"]
    params = {}
    if status_filter and status_filter.upper() != "ALL":
        clauses.append("l.status = :st")
        params["st"] = status_filter.strip().upper()

    rows = (
        db.execute(
            text(
                f"""
            SELECT
                l.loan_id,
                l.loan_number,
                l.principal_approved,
                l.term_months,
                l.repayment_frequency,
                l.status,
                l.approved_at,
                l.first_due_date,
                m.member_number,
                m.first_name,
                m.middle_name,
                m.last_name,
                lp.product_name,
                COALESCE(rt.principal_repaid, 0) AS principal_repaid,
                COALESCE(rt.interest_repaid, 0) AS interest_repaid,
                COALESCE(rt.fees_repaid, 0) AS fees_repaid
            FROM loans l
            JOIN members m ON m.member_id = l.member_id
            JOIN loan_product_versions lpv ON lpv.loan_product_version_id = l.loan_product_version_id
            JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
            LEFT JOIN v_loan_repayment_totals rt ON rt.loan_id = l.loan_id
            WHERE {" AND ".join(clauses)}
            ORDER BY l.approved_at DESC, l.loan_id DESC
            LIMIT 100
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
                "loan_id": r["loan_id"],
                "loan_number": r["loan_number"],
                "member_number": r["member_number"],
                "member_name": _full_name(
                    r["first_name"], r["middle_name"], r["last_name"]
                ),
                "product_name": r["product_name"],
                "principal_approved": _to_float(r["principal_approved"]),
                "principal_repaid": _to_float(r["principal_repaid"]),
                "outstanding_principal": max(
                    0.0,
                    _to_float(r["principal_approved"])
                    - _to_float(r["principal_repaid"]),
                ),
                "term_months": r["term_months"],
                "repayment_frequency": r["repayment_frequency"],
                "status": r["status"],
                "approved_at": _iso(r["approved_at"]),
                "first_due_date": _iso(r["first_due_date"]),
            }
            for r in rows
        ]
    }


# ---------- Notifications ----------
@router.get("/notifications")
def list_officer_notifications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)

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
def mark_officer_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)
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
def mark_all_officer_notifications_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)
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


# ---------- Reports Summary ----------
@router.get("/reports")
def get_officer_reports(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)

    by_status = (
        db.execute(
            text(
                """
            SELECT status, COUNT(*) AS count, COALESCE(SUM(requested_amount), 0) AS total_amount
            FROM loan_applications
            WHERE status <> 'DRAFT'
            GROUP BY status
            ORDER BY count DESC
            """
            )
        )
        .mappings()
        .all()
    )

    by_status_map = {r["status"]: int(r["count"]) for r in by_status}
    total_apps = sum(by_status_map.values())

    by_risk = (
        db.execute(
            text(
                """
            SELECT risk_tier, COUNT(*) AS count
            FROM risk_assessments
            GROUP BY risk_tier
            ORDER BY count DESC
            """
            )
        )
        .mappings()
        .all()
    )

    risk_meta = (
        db.execute(
            text(
                """
            SELECT
                COUNT(*) AS total_runs,
                SUM(CASE WHEN ra.assessment_status = 'STALE' THEN 1 ELSE 0 END) AS stale_count,
                SUM(CASE WHEN ra.assessment_status IN ('FAILED', 'UNAVAILABLE') THEN 1 ELSE 0 END) AS failed_count,
                (
                    SELECT COALESCE(mm.model_version, mm.model_name)
                    FROM risk_assessments ra2
                    LEFT JOIN ml_models mm ON mm.ml_model_id = ra2.ml_model_id
                    ORDER BY ra2.assessed_at DESC, ra2.risk_assessment_id DESC
                    LIMIT 1
                ) AS latest_model_version,
                (
                    SELECT ra3.assessed_at
                    FROM risk_assessments ra3
                    ORDER BY ra3.assessed_at DESC, ra3.risk_assessment_id DESC
                    LIMIT 1
                ) AS latest_assessed_at
            FROM risk_assessments ra
            """
            )
        )
        .mappings()
        .first()
    )

    portfolio = (
        db.execute(
            text(
                """
            SELECT
                COUNT(*) AS loan_count,
                COALESCE(SUM(l.principal_approved), 0) AS total_disbursed,
                COALESCE(SUM(
                    CASE
                        WHEN l.status IN ('ACTIVE', 'IN_ARREARS', 'DEFAULTED')
                        THEN GREATEST(0, l.principal_approved - COALESCE(rt.principal_repaid, 0))
                        ELSE 0
                    END
                ), 0) AS active_exposure,
                SUM(CASE WHEN l.status IN ('IN_ARREARS', 'DEFAULTED') THEN 1 ELSE 0 END) AS arrears_count
            FROM loans l
            LEFT JOIN v_loan_repayment_totals rt ON rt.loan_id = l.loan_id
            WHERE l.status IN ('ACTIVE','IN_ARREARS','DEFAULTED','PAID_OFF')
            """
            )
        )
        .mappings()
        .first()
    )

    approved = by_status_map.get("APPROVED", 0)
    adjusted = by_status_map.get("ADJUSTED", 0)
    declined = by_status_map.get("DECLINED", 0)

    return {
        "generated_by": current_user.display_name,
        "pipeline": {
            "total": total_apps,
            "by_status": by_status_map,
        },
        "outcomes": {
            "total": approved + adjusted + declined,
            "approved": approved,
            "adjusted": adjusted,
            "declined": declined,
        },
        "risk_summary": {
            "total_runs": int(risk_meta["total_runs"] or 0),
            "stale_count": int(risk_meta["stale_count"] or 0),
            "failed_count": int(risk_meta["failed_count"] or 0),
            "model_version": risk_meta["latest_model_version"],
            "latest_assessed_at": _iso(risk_meta["latest_assessed_at"]),
        },
        "applications_by_status": [
            {
                "status": r["status"],
                "count": int(r["count"]),
                "total_amount": _to_float(r["total_amount"]),
            }
            for r in by_status
        ],
        "assessments_by_tier": [
            {"risk_tier": r["risk_tier"], "count": int(r["count"])} for r in by_risk
        ],
        "portfolio": {
            "loan_count": int(portfolio["loan_count"] or 0),
            "total_disbursed": _to_float(portfolio["total_disbursed"]),
            "active_exposure": _to_float(portfolio["active_exposure"]),
            "arrears_count": int(portfolio["arrears_count"] or 0),
        },
    }


# ---------- Member Search ----------
@router.get("/members")
def search_officer_members(
    q: str = Query(default="", max_length=100),
    limit: int = Query(default=100, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)
    search_raw = q.strip()
    like_q = f"%{search_raw}%"

    rows = (
        db.execute(
            text(
                """
                SELECT
                    m.member_id,
                    m.member_number,
                    m.first_name,
                    m.middle_name,
                    m.last_name,
                    m.status,
                    m.joined_on,
                    b.branch_name,
                    (
                        SELECT GROUP_CONCAT(DISTINCT v.registration_number ORDER BY v.registration_number SEPARATOR ', ')
                        FROM member_vehicle_roles mvr
                        JOIN vehicles v ON v.vehicle_id = mvr.vehicle_id
                        WHERE mvr.member_id = m.member_id
                          AND (mvr.valid_to IS NULL OR mvr.valid_to >= CURDATE())
                    ) AS vehicle_registration,
                    (
                        SELECT GROUP_CONCAT(DISTINCT r.route_name ORDER BY r.route_name SEPARATOR ', ')
                        FROM member_vehicle_roles mvr
                        JOIN vehicles v ON v.vehicle_id = mvr.vehicle_id
                        JOIN routes r ON r.route_id = v.route_id
                        WHERE mvr.member_id = m.member_id
                          AND (mvr.valid_to IS NULL OR mvr.valid_to >= CURDATE())
                    ) AS route_name,
                    COALESCE((
                        SELECT SUM(bal.current_balance)
                        FROM v_member_account_balances bal
                        JOIN savings_products sp ON sp.savings_product_id = bal.savings_product_id
                        WHERE bal.member_id = m.member_id
                          AND sp.account_type = 'NORMAL_SAVINGS'
                    ), 0) AS savings_balance,
                    COALESCE((
                        SELECT SUM(bal.current_balance)
                        FROM v_member_account_balances bal
                        JOIN savings_products sp ON sp.savings_product_id = bal.savings_product_id
                        WHERE bal.member_id = m.member_id
                          AND sp.account_type = 'SHARE_CAPITAL'
                    ), 0) AS share_capital,
                    COALESCE((
                        SELECT COUNT(*)
                        FROM loans l
                        WHERE l.member_id = m.member_id
                          AND l.status IN ('ACTIVE', 'IN_ARREARS', 'DEFAULTED')
                    ), 0) AS active_loan_count,
                    COALESCE((
                        SELECT SUM(GREATEST(0, l.principal_approved - COALESCE(rt.principal_repaid, 0)))
                        FROM loans l
                        LEFT JOIN v_loan_repayment_totals rt ON rt.loan_id = l.loan_id
                        WHERE l.member_id = m.member_id
                          AND l.status IN ('ACTIVE', 'IN_ARREARS', 'DEFAULTED')
                    ), 0) AS active_loan_balance,
                    COALESCE((
                        SELECT SUM(li.principal_due + li.interest_due + li.fees_due)
                        FROM loan_installments li
                        JOIN loans l ON l.loan_id = li.loan_id
                        WHERE l.member_id = m.member_id
                          AND li.status = 'OVERDUE'
                    ), 0) AS arrears_amount,
                    (
                        SELECT la.application_number
                        FROM loan_applications la
                        WHERE la.member_id = m.member_id
                        ORDER BY COALESCE(la.submitted_at, la.created_at) DESC, la.loan_application_id DESC
                        LIMIT 1
                    ) AS latest_application_number
                FROM members m
                LEFT JOIN branches b ON b.branch_id = m.branch_id
                WHERE m.status = 'ACTIVE'
                  AND (
                    :raw_q = ''
                    OR m.member_number LIKE :like_q
                    OR m.first_name LIKE :like_q
                    OR COALESCE(m.middle_name, '') LIKE :like_q
                    OR m.last_name LIKE :like_q
                    OR CONCAT_WS(' ', m.first_name, m.middle_name, m.last_name) LIKE :like_q
                    OR EXISTS (
                        SELECT 1
                        FROM member_vehicle_roles mvr2
                        JOIN vehicles v2 ON v2.vehicle_id = mvr2.vehicle_id
                        WHERE mvr2.member_id = m.member_id
                          AND v2.registration_number LIKE :like_q
                    )
                  )
                ORDER BY m.first_name ASC, m.last_name ASC
                LIMIT :limit
                """
            ),
            {"raw_q": search_raw, "like_q": like_q, "limit": limit},
        )
        .mappings()
        .all()
    )

    items = []
    for r in rows:
        active_count = int(r["active_loan_count"] or 0)
        active_bal = _to_float(r["active_loan_balance"])
        summary = (
            f"KSh {active_bal:,.0f} ({active_count} active)"
            if active_count > 0
            else "None"
        )
        items.append(
            {
                "member_id": r["member_id"],
                "member_number": r["member_number"],
                "member_name": _full_name(
                    r["first_name"], r["middle_name"], r["last_name"]
                ),
                "branch_name": r["branch_name"],
                "route_name": r["route_name"],
                "vehicle_registration": r["vehicle_registration"],
                "savings_balance": _to_float(r["savings_balance"]),
                "share_capital": _to_float(r["share_capital"]),
                "active_loan_count": active_count,
                "active_loan_balance": active_bal,
                "active_loan_summary": summary,
                "arrears_amount": _to_float(r["arrears_amount"]),
                "latest_application_number": r["latest_application_number"],
            }
        )

    return {"items": items}
