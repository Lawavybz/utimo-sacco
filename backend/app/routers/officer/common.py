from datetime import datetime
from decimal import Decimal
from typing import Optional

from fastapi import HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.routers.auth import get_user_roles
from models import User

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


