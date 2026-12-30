from datetime import date
from decimal import Decimal
from pathlib import Path
from typing import Optional

from fastapi import HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from models import User

# Adjust parents[2] -> parents[3] because this module lives inside backend/app/routers/loans/
INFO_UPLOAD_ROOT = Path(__file__).resolve().parents[3] / "uploads" / "loan_applications"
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


