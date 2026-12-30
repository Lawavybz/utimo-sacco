import csv
import io
import json
from datetime import date, datetime, timedelta, timezone
import calendar
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routers.auth import get_current_user, get_user_roles
from models import User
from app.core.notifications import notify_role

FINANCE_READ_ROLES = {"ACCOUNTANT", "ADMINISTRATOR"}
FINANCE_WRITE_ROLES = {"ACCOUNTANT", "ADMINISTRATOR"}
EAT = timezone(timedelta(hours=3), name="EAT")

CHANNEL_MAP = {
    "M-Pesa Paybill": "MPESA_PAYBILL",
    "M-Pesa Till": "MPESA_TILL",
    "M-Pesa B2C": "MPESA_PAYBILL",
    "Cash Drawer (HQ)": "CASH",
    "Cash": "CASH",
    "KCB Bank Transfer": "BANK_TRANSFER",
    "Co-op Collections": "BANK_TRANSFER",
    "Bank Transfer": "BANK_TRANSFER",
    "Bank EFT": "BANK_TRANSFER",
    "Cheque": "CHEQUE",
    "Internal": "INTERNAL",
    "Other": "OTHER",
}

CHANNEL_LABEL = {
    "MPESA_PAYBILL": "M-Pesa Paybill",
    "MPESA_TILL": "M-Pesa Till",
    "CASH": "Cash Drawer (HQ)",
    "BANK_TRANSFER": "Bank Transfer",
    "CHEQUE": "Cheque",
    "INTERNAL": "Internal",
    "OTHER": "Other",
}

TX_TYPE_LABEL = {
    "CONTRIBUTION": "Savings Contribution",
    "SHARE_PURCHASE": "Share Capital Purchase",
    "WITHDRAWAL": "Permitted Withdrawal",
    "LOAN_REPAYMENT": "Loan Repayment",
    "LOAN_DISBURSEMENT": "Loan Disbursement",
    "DIVIDEND": "Dividend",
    "FEE": "Fee",
    "INCOME": "Income",
    "EXPENSE": "Expense",
    "TRANSFER": "Transfer",
    "REVERSAL": "Reversal Request",
    "ADJUSTMENT": "Adjustment Entry",
}


# ---------- Schemas ----------
class ContributionRequest(BaseModel):
    member_id: int
    account_type: str = Field(..., description="'savings' or 'shares'")
    amount: float = Field(..., gt=0, le=500000)
    transaction_date: Optional[str] = None
    channel: str = Field(..., min_length=2)
    external_reference: str = Field(..., min_length=3, max_length=100)
    description: Optional[str] = Field(None, max_length=500)


class DividendRunCreateRequest(BaseModel):
    run_name: str = Field(..., min_length=3, max_length=120)
    financial_year: int = Field(..., ge=2020, le=2100)
    account_type: str = Field(..., description="SHARE_CAPITAL or NORMAL_SAVINGS")
    rate_percent: float = Field(..., gt=0, le=100)
    submit_immediately: bool = Field(False)


class WithdrawalRequest(BaseModel):
    member_id: int
    amount: float = Field(..., gt=0)
    channel: str = Field(..., min_length=2)
    external_reference: str = Field(..., min_length=3, max_length=100)
    description: Optional[str] = Field(None, max_length=500)


class RepaymentRequest(BaseModel):
    loan_id: int
    amount: float = Field(..., gt=0)
    repayment_date: Optional[str] = None
    channel: str = Field(..., min_length=2)
    external_reference: str = Field(..., min_length=3, max_length=100)
    description: Optional[str] = Field(None, max_length=500)


class LoanDisbursementRequest(BaseModel):
    loan_id: int
    disbursement_method: str = Field(..., min_length=2, max_length=40)
    reference: str = Field(..., min_length=2, max_length=100)
    disbursed_at: Optional[str] = None
    first_due_date: Optional[str] = None
    description: Optional[str] = Field(None, max_length=500)


class ReversalCreateRequest(BaseModel):
    original_ref: str = Field(..., min_length=3, max_length=60)
    correction_type: str = Field(
        ..., description="FULL_REVERSAL, PARTIAL_ADJUSTMENT, or REALLOCATION"
    )
    amount: float = Field(..., gt=0)
    reason: str = Field(..., min_length=10, max_length=400)
    supporting_reference: Optional[str] = Field(None, max_length=120)


class ReversalDecisionRequest(BaseModel):
    decision: str = Field(..., description="APPROVED or REJECTED")
    reason: str = Field(..., min_length=5, max_length=1000)


class ReconciliationSubmitRequest(BaseModel):
    notes: Optional[str] = Field(None, max_length=4000)


class ReconciliationPeriodCreateRequest(BaseModel):
    bank_cash_account_id: int
    period_start: str = Field(..., min_length=10, max_length=10)
    period_end: str = Field(..., min_length=10, max_length=10)
    statement_opening_balance: float = Field(0.0)
    statement_closing_balance: float = Field(0.0)
    notes: Optional[str] = Field(None, max_length=4000)


# ---------- Helpers ----------
def _require_finance(current_user: User, db: Session, write: bool = False) -> set[str]:
    roles = set(get_user_roles(db, current_user.user_id))
    allowed = FINANCE_WRITE_ROLES if write else FINANCE_READ_ROLES
    if not (roles & allowed):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Authorized Finance & Accounts access required.",
        )
    return roles


def _to_float(val) -> float:
    if val is None:
        return 0.0
    if isinstance(val, Decimal):
        return float(val)
    return float(val)


def _to_dec(val) -> Decimal:
    return Decimal(str(round(float(val or 0), 2)))


def _iso(val) -> Optional[str]:
    if val is None:
        return None
    return val.isoformat() if hasattr(val, "isoformat") else str(val)


def _full_name(first, middle, last) -> str:
    return " ".join(p for p in [first, middle, last] if p)


def _short_staff_name(display_name: Optional[str]) -> str:
    if not display_name:
        return "System"
    parts = display_name.strip().split()
    if len(parts) >= 2:
        return f"{parts[0][0]}. {parts[-1]}"
    return parts[0]


def _normalize_channel(channel: str) -> str:
    c = (channel or "").strip()
    if c.upper() in CHANNEL_LABEL:
        return c.upper()
    return CHANNEL_MAP.get(c, "OTHER")


def _parse_tx_datetime(raw: Optional[str]) -> datetime:
    now_eat = datetime.now(EAT).replace(tzinfo=None)
    if not raw:
        return now_eat
    raw = raw.strip()
    try:
        if len(raw) == 10:
            d = date.fromisoformat(raw)
            return datetime(
                d.year, d.month, d.day, now_eat.hour, now_eat.minute, now_eat.second
            )
        return datetime.fromisoformat(raw.replace("Z", ""))
    except ValueError:
        return now_eat


def _generate_tx_number(db: Session, prefix_code: str) -> str:
    year = datetime.now(EAT).year
    prefix = f"{prefix_code}-{year}-"
    last_num = db.execute(
        text(
            """
            SELECT transaction_number
            FROM financial_transactions
            WHERE transaction_number LIKE :prefix
            ORDER BY financial_transaction_id DESC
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


def _generate_je_number(db: Session) -> str:
    year = datetime.now(EAT).year
    prefix = f"JRN-{year}-"
    last_num = db.execute(
        text(
            """
            SELECT entry_number
            FROM journal_entries
            WHERE entry_number LIKE :prefix
            ORDER BY journal_entry_id DESC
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


def _generate_withdrawal_req_number(db: Session) -> str:
    year = datetime.now(EAT).year
    prefix = f"WRQ-{year}-"
    last_num = db.execute(
        text(
            """
            SELECT request_number
            FROM withdrawal_requests
            WHERE request_number LIKE :prefix
            ORDER BY withdrawal_request_id DESC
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


def _resolve_cash_account(db: Session, channel_enum: str) -> tuple[Optional[int], int]:
    """Return (bank_cash_account_id, gl_account_id) matching channel or fallback active asset GL."""
    acct_type_map = {
        "MPESA_PAYBILL": "MPESA_PAYBILL",
        "MPESA_TILL": "MPESA_TILL",
        "CASH": "CASH_DRAWER",
        "BANK_TRANSFER": "BANK",
        "CHEQUE": "BANK",
    }
    target_type = acct_type_map.get(channel_enum)
    row = None
    if target_type:
        row = (
            db.execute(
                text(
                    """
                SELECT bank_cash_account_id, gl_account_id
                FROM bank_cash_accounts
                WHERE account_type = :atype AND status = 'ACTIVE'
                ORDER BY bank_cash_account_id ASC
                LIMIT 1
                """
                ),
                {"atype": target_type},
            )
            .mappings()
            .first()
        )

    if not row:
        row = (
            db.execute(
                text(
                    """
                SELECT bank_cash_account_id, gl_account_id
                FROM bank_cash_accounts
                WHERE status = 'ACTIVE'
                ORDER BY bank_cash_account_id ASC
                LIMIT 1
                """
                )
            )
            .mappings()
            .first()
        )

    if row:
        return int(row["bank_cash_account_id"]), int(row["gl_account_id"])

    gl_id = db.execute(
        text(
            """
            SELECT gl_account_id
            FROM gl_accounts
            WHERE account_type = 'ASSET' AND is_active = 1
            ORDER BY gl_account_id ASC
            LIMIT 1
            """
        )
    ).scalar()
    if not gl_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active cash/bank GL account is configured in gl_accounts. Seed Chart of Accounts first.",
        )
    return None, int(gl_id)


def _resolve_gl_by_type_and_hint(
    db: Session, account_type: str, hints: list[str]
) -> int:
    for h in hints:
        gl_id = db.execute(
            text(
                """
                SELECT gl_account_id
                FROM gl_accounts
                WHERE account_type = :atype AND is_active = 1
                  AND (UPPER(account_code) LIKE :h OR UPPER(account_name) LIKE :h)
                ORDER BY gl_account_id ASC
                LIMIT 1
                """
            ),
            {"atype": account_type, "h": f"%{h.upper()}%"},
        ).scalar()
        if gl_id:
            return int(gl_id)

    gl_id = db.execute(
        text(
            """
            SELECT gl_account_id
            FROM gl_accounts
            WHERE account_type = :atype AND is_active = 1
            ORDER BY gl_account_id ASC
            LIMIT 1
            """
        ),
        {"atype": account_type},
    ).scalar()
    if not gl_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"No active {account_type} GL account is configured in gl_accounts. Seed Chart of Accounts first.",
        )
    return int(gl_id)


def _create_balanced_journal(
    db: Session,
    tx_id: int,
    entry_date: date,
    description: str,
    user_id: int,
    lines: list[dict],
) -> int:
    """Create a POSTED journal entry after asserting exact double-entry balance."""
    total_dr = sum(_to_dec(l.get("debit", 0)) for l in lines)
    total_cr = sum(_to_dec(l.get("credit", 0)) for l in lines)
    if total_dr <= 0 or total_dr != total_cr:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Unbalanced journal entry prevented (DR={total_dr}, CR={total_cr}).",
        )

    entry_number = _generate_je_number(db)
    res = db.execute(
        text(
            """
            INSERT INTO journal_entries (
                entry_number, financial_transaction_id, entry_date, status,
                description, created_by_user_id, posted_by_user_id, posted_at
            ) VALUES (
                :entry_number, :tx_id, :entry_date, 'POSTED',
                :description, :uid, :uid, NOW(3)
            )
            """
        ),
        {
            "entry_number": entry_number,
            "tx_id": tx_id,
            "entry_date": entry_date,
            "description": description[:500],
            "uid": user_id,
        },
    )
    je_id = int(res.lastrowid)

    line_no = 1
    for l in lines:
        dr = _to_dec(l.get("debit", 0))
        cr = _to_dec(l.get("credit", 0))
        if dr == 0 and cr == 0:
            continue
        db.execute(
            text(
                """
                INSERT INTO journal_lines (
                    journal_entry_id, line_number, gl_account_id,
                    member_account_id, loan_id, bank_cash_account_id,
                    debit_amount, credit_amount, description
                ) VALUES (
                    :je_id, :ln, :gl_id,
                    :ma_id, :loan_id, :bca_id,
                    :dr, :cr, :desc
                )
                """
            ),
            {
                "je_id": je_id,
                "ln": line_no,
                "gl_id": l["gl_account_id"],
                "ma_id": l.get("member_account_id"),
                "loan_id": l.get("loan_id"),
                "bca_id": l.get("bank_cash_account_id"),
                "dr": dr,
                "cr": cr,
                "desc": (l.get("description") or description)[:300],
            },
        )
        line_no += 1
    return je_id


def _log_audit(
    db: Session,
    user_id: int,
    action: str,
    entity_type: str,
    entity_id: int,
    after_data: dict,
    reason: Optional[str] = None,
) -> None:
    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id,
                after_data, reason
            ) VALUES (
                :uid, :action, :etype, :eid, :after_data, :reason
            )
            """
        ),
        {
            "uid": user_id,
            "action": action,
            "etype": entity_type,
            "eid": entity_id,
            "after_data": json.dumps(after_data, default=str),
            "reason": (reason or "")[:1000] if reason else None,
        },
    )


def _notify_member(
    db: Session,
    member_id: int,
    event_code: str,
    title: str,
    message: str,
    target_path: str,
    entity_type: str,
    entity_id: int,
) -> None:
    uid = db.execute(
        text(
            "SELECT user_id FROM users WHERE member_id = :mid AND user_type = 'MEMBER' LIMIT 1"
        ),
        {"mid": member_id},
    ).scalar()
    if uid:
        db.execute(
            text(
                """
                INSERT INTO notifications (
                    user_id, event_code, notification_type, title, message,
                    target_path, entity_type, entity_id
                ) VALUES (
                    :uid, :ecode, 'SUCCESS', :title, :msg, :tpath, :etype, :eid
                )
                """
            ),
            {
                "uid": int(uid),
                "ecode": event_code,
                "title": title[:180],
                "msg": message[:1000],
                "tpath": target_path,
                "etype": entity_type,
                "eid": entity_id,
            },
        )


def _get_or_create_member_account(
    db: Session, member_id: int, account_type: str
) -> dict:
    """Resolve NORMAL_SAVINGS or SHARE_CAPITAL account for a member."""
    sp_type = "NORMAL_SAVINGS" if account_type == "savings" else "SHARE_CAPITAL"
    row = (
        db.execute(
            text(
                """
            SELECT ma.member_account_id, ma.account_number, sp.product_name, sp.account_type
            FROM member_accounts ma
            JOIN savings_products sp ON sp.savings_product_id = ma.savings_product_id
            WHERE ma.member_id = :mid AND sp.account_type = :atype AND ma.status = 'ACTIVE'
            ORDER BY ma.member_account_id ASC
            LIMIT 1
            """
            ),
            {"mid": member_id, "atype": sp_type},
        )
        .mappings()
        .first()
    )
    if row:
        return dict(row)

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail=f"Member has no active {sp_type.replace('_', ' ').title()} account.",
    )


def _sidebar_counts(db: Session, user_id: int) -> dict:
    pending_txns = (
        db.execute(
            text("SELECT COUNT(*) FROM financial_transactions WHERE status = 'PENDING'")
        ).scalar()
        or 0
    )
    pending_reversals = (
        db.execute(
            text(
                """
                SELECT COUNT(*) FROM financial_transactions
                WHERE status = 'PENDING'
                  AND (transaction_type IN ('REVERSAL', 'ADJUSTMENT')
                       OR reversal_of_transaction_id IS NOT NULL)
                """
            )
        ).scalar()
        or 0
    )
    unmatched = (
        db.execute(
            text(
                "SELECT COUNT(*) FROM reconciliation_matches WHERE match_status = 'UNMATCHED'"
            )
        ).scalar()
        or 0
    )
    unread_notif = (
        db.execute(
            text(
                "SELECT COUNT(*) FROM notifications WHERE user_id = :uid AND read_at IS NULL"
            ),
            {"uid": user_id},
        ).scalar()
        or 0
    )
    approved_dividends = (
        db.execute(
            text("SELECT COUNT(*) FROM dividend_runs WHERE status = 'APPROVED'")
        ).scalar()
        or 0
    )
    approved_loans = (
        db.execute(
            text("SELECT COUNT(*) FROM loans WHERE status = 'APPROVED'")
        ).scalar()
        or 0
    )
    return {
        "pending_transactions": int(pending_txns),
        "pending_reversals": int(pending_reversals),
        "reconciliation_unmatched": int(unmatched),
        "unread_notifications": int(unread_notif),
        "approved_dividends": int(approved_dividends),
        "approved_loans": int(approved_loans),
    }


