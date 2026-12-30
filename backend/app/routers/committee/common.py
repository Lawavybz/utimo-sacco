from datetime import date
from decimal import Decimal
from typing import Optional

from fastapi import HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.routers.auth import get_user_roles
from models import User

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


