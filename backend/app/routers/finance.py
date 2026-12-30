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

router = APIRouter(prefix="/api/finance", tags=["Finance & Accounts"])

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


# ---------- Dashboard ----------
@router.get("/dashboard")
def get_finance_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)
    now_eat = datetime.now(EAT)
    today = now_eat.date()
    month_start = date(today.year, today.month, 1)

    def _sum_range(types: tuple[str, ...], start_d: date, end_d: date) -> float:
        placeholders = ", ".join(f":t{i}" for i in range(len(types)))
        params = {f"t{i}": t for i, t in enumerate(types)}
        params.update({"s": start_d, "e": end_d})
        val = db.execute(
            text(
                f"""
                SELECT COALESCE(SUM(amount), 0)
                FROM financial_transactions
                WHERE status = 'POSTED'
                  AND transaction_type IN ({placeholders})
                  AND DATE(transaction_date) BETWEEN :s AND :e
                """
            ),
            params,
        ).scalar()
        return _to_float(val)

    contrib_today = _sum_range(("CONTRIBUTION", "SHARE_PURCHASE"), today, today)
    contrib_month = _sum_range(("CONTRIBUTION", "SHARE_PURCHASE"), month_start, today)
    repay_today = _sum_range(("LOAN_REPAYMENT",), today, today)
    repay_month = _sum_range(("LOAN_REPAYMENT",), month_start, today)
    outflow_today = _sum_range(
        ("WITHDRAWAL", "LOAN_DISBURSEMENT", "EXPENSE"), today, today
    )
    outflow_month = _sum_range(
        ("WITHDRAWAL", "LOAN_DISBURSEMENT", "EXPENSE"), month_start, today
    )

    # Cash & Bank GL balances
    acct_count = (
        db.execute(
            text("SELECT COUNT(*) FROM bank_cash_accounts WHERE status = 'ACTIVE'")
        ).scalar()
        or 0
    )
    cash_bank_total = (
        db.execute(
            text(
                """
            SELECT COALESCE(SUM(jl.debit_amount - jl.credit_amount), 0)
            FROM journal_lines jl
            JOIN journal_entries je ON je.journal_entry_id = jl.journal_entry_id
            JOIN bank_cash_accounts bca ON bca.gl_account_id = jl.gl_account_id
            WHERE je.status = 'POSTED' AND bca.status = 'ACTIVE'
            """
            )
        ).scalar()
        or 0
    )

    pending_row = (
        db.execute(
            text(
                """
            SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total
            FROM financial_transactions
            WHERE status = 'PENDING'
            """
            )
        )
        .mappings()
        .first()
    )

    # Latest reconciliation attention
    recon_row = (
        db.execute(
            text(
                """
            SELECT rp.reconciliation_period_id, bca.account_name, rp.period_start, rp.period_end,
                   COALESCE(rp.difference_amount, 0) AS difference_amount,
                   (SELECT COUNT(*) FROM reconciliation_matches rm
                    WHERE rm.reconciliation_period_id = rp.reconciliation_period_id
                      AND rm.match_status = 'UNMATCHED') AS unmatched_count
            FROM reconciliation_periods rp
            JOIN bank_cash_accounts bca ON bca.bank_cash_account_id = rp.bank_cash_account_id
            ORDER BY rp.period_end DESC, rp.reconciliation_period_id DESC
            LIMIT 1
            """
            )
        )
        .mappings()
        .first()
    )

    recent_rows = (
        db.execute(
            text(
                """
            SELECT ft.financial_transaction_id, ft.transaction_number, ft.transaction_type,
                   ft.transaction_date, ft.amount, ft.channel, ft.status,
                   m.member_number, m.first_name, m.middle_name, m.last_name,
                   u.display_name AS staff_name
            FROM financial_transactions ft
            LEFT JOIN members m ON m.member_id = ft.member_id
            LEFT JOIN users u ON u.user_id = ft.created_by_user_id
            ORDER BY ft.created_at DESC, ft.financial_transaction_id DESC
            LIMIT 8
            """
            )
        )
        .mappings()
        .all()
    )

    recent_transactions = [
        {
            "id": int(r["financial_transaction_id"]),
            "date": _iso(r["transaction_date"]),
            "ref": r["transaction_number"],
            "member": f"{_full_name(r['first_name'], r['middle_name'], r['last_name'])} ({r['member_number']})"
            if r["member_number"]
            else "SACCO Internal",
            "type": TX_TYPE_LABEL.get(r["transaction_type"], r["transaction_type"]),
            "raw_type": r["transaction_type"],
            "amount": _to_float(r["amount"]),
            "channel": CHANNEL_LABEL.get(r["channel"], r["channel"]),
            "status": r["status"],
            "staff": _short_staff_name(r["staff_name"]),
        }
        for r in recent_rows
    ]

    return {
        "as_of_eat": now_eat.isoformat(),
        "sidebar_counts": _sidebar_counts(db, current_user.user_id),
        "kpis": {
            "contributions_today": contrib_today,
            "contributions_month": contrib_month,
            "repayments_today": repay_today,
            "repayments_month": repay_month,
            "outflows_today": outflow_today,
            "outflows_month": outflow_month,
            "cash_bank_total": _to_float(cash_bank_total),
            "active_accounts_count": int(acct_count),
            "pending_count": int(pending_row["cnt"] or 0),
            "pending_amount": _to_float(pending_row["total"]),
            "reconciliation": {
                "unmatched_count": int(recon_row["unmatched_count"])
                if recon_row
                else 0,
                "difference_amount": abs(_to_float(recon_row["difference_amount"]))
                if recon_row
                else 0.0,
                "account_name": recon_row["account_name"]
                if recon_row
                else "No open period",
                "period_label": recon_row["period_end"].strftime("%b %Y")
                if recon_row and recon_row["period_end"]
                else "—",
            },
        },
        "recent_transactions": recent_transactions,
    }


# ---------- Lookups ----------
@router.get("/members")
def list_finance_members(
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)
    where = ""
    params = {}
    if search and search.strip():
        q = f"%{search.strip()}%"
        where = "WHERE m.member_number LIKE :q OR m.first_name LIKE :q OR m.last_name LIKE :q"
        params["q"] = q

    members = (
        db.execute(
            text(
                f"""
            SELECT m.member_id, m.member_number, m.first_name, m.middle_name, m.last_name, m.status
            FROM members m
            {where}
            ORDER BY m.member_number ASC
            LIMIT 200
            """
            ),
            params,
        )
        .mappings()
        .all()
    )

    bal_rows = (
        db.execute(
            text(
                """
            SELECT v.member_id, v.member_account_id, v.account_number,
                   v.current_balance, sp.account_type
            FROM v_member_account_balances v
            JOIN savings_products sp ON sp.savings_product_id = v.savings_product_id
            """
            )
        )
        .mappings()
        .all()
    )

    by_member: dict[int, dict] = {}
    for b in bal_rows:
        mid = int(b["member_id"])
        info = by_member.setdefault(mid, {})
        if b["account_type"] == "NORMAL_SAVINGS":
            info["savings_account_id"] = int(b["member_account_id"])
            info["savings_account_number"] = b["account_number"]
            info["current_savings"] = _to_float(b["current_balance"])
        elif b["account_type"] == "SHARE_CAPITAL":
            info["shares_account_id"] = int(b["member_account_id"])
            info["shares_account_number"] = b["account_number"]
            info["current_shares"] = _to_float(b["current_balance"])

    items = []
    for m in members:
        mid = int(m["member_id"])
        accts = by_member.get(mid, {})
        items.append(
            {
                "member_id": mid,
                "member_number": m["member_number"],
                "full_name": _full_name(
                    m["first_name"], m["middle_name"], m["last_name"]
                ),
                "status": m["status"],
                "savings_account_number": accts.get("savings_account_number"),
                "shares_account_number": accts.get("shares_account_number"),
                "current_savings": accts.get("current_savings", 0.0),
                "current_shares": accts.get("current_shares", 0.0),
            }
        )
    return {"items": items}


@router.get("/loans")
def list_repayable_loans(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)
    rows = (
        db.execute(
            text(
                """
            SELECT l.loan_id, l.loan_number, l.principal_approved, l.status,
                   l.repayment_frequency, l.first_due_date,
                   m.member_id, m.member_number, m.first_name, m.middle_name, m.last_name,
                   COALESCE(rt.principal_repaid, 0) AS principal_repaid,
                   COALESCE(rt.interest_repaid, 0) AS interest_repaid
            FROM loans l
            JOIN members m ON m.member_id = l.member_id
            LEFT JOIN v_loan_repayment_totals rt ON rt.loan_id = l.loan_id
            WHERE l.status IN ('ACTIVE', 'IN_ARREARS', 'DEFAULTED', 'APPROVED')
            ORDER BY l.loan_id DESC
            LIMIT 200
            """
            )
        )
        .mappings()
        .all()
    )

    items = []
    for r in rows:
        lid = int(r["loan_id"])
        balance = max(
            0.0, _to_float(r["principal_approved"]) - _to_float(r["principal_repaid"])
        )
        next_inst = (
            db.execute(
                text(
                    """
                SELECT loan_installment_id, installment_number, due_date,
                       principal_due, interest_due, fees_due, status
                FROM loan_installments
                WHERE loan_id = :lid AND status IN ('OVERDUE', 'PARTIALLY_PAID', 'SCHEDULED')
                ORDER BY installment_number ASC
                LIMIT 1
                """
                ),
                {"lid": lid},
            )
            .mappings()
            .first()
        )

        scheduled_total = 0.0
        interest_portion = 0.0
        inst_no = 1
        next_due = _iso(r["first_due_date"])
        if next_inst:
            scheduled_total = (
                _to_float(next_inst["principal_due"])
                + _to_float(next_inst["interest_due"])
                + _to_float(next_inst["fees_due"])
            )
            interest_portion = _to_float(next_inst["interest_due"])
            inst_no = int(next_inst["installment_number"])
            next_due = _iso(next_inst["due_date"])

        items.append(
            {
                "loan_id": lid,
                "loan_number": r["loan_number"],
                "member_id": int(r["member_id"]),
                "member_number": r["member_number"],
                "member_name": _full_name(
                    r["first_name"], r["middle_name"], r["last_name"]
                ),
                "status": r["status"],
                "balance": balance,
                "scheduled_installment": scheduled_total,
                "interest_portion": interest_portion,
                "installment_no": inst_no,
                "next_due_date": next_due,
            }
        )
    return {"items": items}


# ---------- Record Contribution / Share Purchase ----------
@router.post("/contributions")
def record_contribution(
    payload: ContributionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)
    acct_type = payload.account_type.strip().lower()
    if acct_type not in {"savings", "shares"}:
        raise HTTPException(
            status_code=400, detail="account_type must be 'savings' or 'shares'."
        )

    member = (
        db.execute(
            text(
                "SELECT member_id, member_number, first_name, middle_name, last_name FROM members WHERE member_id = :mid"
            ),
            {"mid": payload.member_id},
        )
        .mappings()
        .first()
    )
    if not member:
        raise HTTPException(status_code=404, detail="Member not found.")

    ma = _get_or_create_member_account(db, payload.member_id, acct_type)
    channel_enum = _normalize_channel(payload.channel)
    tx_type = "CONTRIBUTION" if acct_type == "savings" else "SHARE_PURCHASE"
    prefix = "SAV" if acct_type == "savings" else "SHR"
    tx_number = _generate_tx_number(db, prefix)
    tx_dt = _parse_tx_datetime(payload.transaction_date)
    amt = _to_dec(payload.amount)

    bca_id, cash_gl_id = _resolve_cash_account(db, channel_enum)
    credit_gl_id = _resolve_gl_by_type_and_hint(
        db,
        "EQUITY" if acct_type == "shares" else "LIABILITY",
        ["SHARE", "CAPITAL"]
        if acct_type == "shares"
        else ["SAVINGS", "DEPOSIT", "MEMBER"],
    )

    try:
        res = db.execute(
            text(
                """
                INSERT INTO financial_transactions (
                    transaction_number, transaction_type, member_id, transaction_date,
                    amount, currency, channel, external_reference, status, description,
                    created_by_user_id, posted_by_user_id, posted_at
                ) VALUES (
                    :tnum, :ttype, :mid, :tdt,
                    :amt, 'KES', :chan, :eref, 'POSTED', :desc,
                    :uid, :uid, NOW(3)
                )
                """
            ),
            {
                "tnum": tx_number,
                "ttype": tx_type,
                "mid": payload.member_id,
                "tdt": tx_dt,
                "amt": amt,
                "chan": channel_enum,
                "eref": payload.external_reference.strip(),
                "desc": (
                    payload.description
                    or f"{TX_TYPE_LABEL[tx_type]} — {ma['account_number']}"
                )[:500],
                "uid": current_user.user_id,
            },
        )
        tx_id = int(res.lastrowid)

        db.execute(
            text(
                """
                INSERT INTO member_account_entries (
                    financial_transaction_id, member_account_id, entry_type, direction, amount
                ) VALUES (
                    :tx_id, :ma_id, :etype, 'CREDIT', :amt
                )
                """
            ),
            {
                "tx_id": tx_id,
                "ma_id": ma["member_account_id"],
                "etype": tx_type,
                "amt": amt,
            },
        )

        _create_balanced_journal(
            db,
            tx_id=tx_id,
            entry_date=tx_dt.date(),
            description=f"{TX_TYPE_LABEL[tx_type]} {tx_number} ({member['member_number']})",
            user_id=current_user.user_id,
            lines=[
                {
                    "gl_account_id": cash_gl_id,
                    "bank_cash_account_id": bca_id,
                    "debit": amt,
                    "credit": 0,
                    "description": f"Deposit received via {CHANNEL_LABEL[channel_enum]}",
                },
                {
                    "gl_account_id": credit_gl_id,
                    "member_account_id": ma["member_account_id"],
                    "debit": 0,
                    "credit": amt,
                    "description": f"Credit {ma['account_number']}",
                },
            ],
        )

        _log_audit(
            db,
            current_user.user_id,
            f"FINANCE_{tx_type}_POSTED",
            "financial_transactions",
            tx_id,
            {
                "transaction_number": tx_number,
                "amount": float(amt),
                "channel": channel_enum,
            },
            payload.description,
        )
        _notify_member(
            db,
            payload.member_id,
            f"{tx_type}_POSTED",
            f"Contribution Posted: {tx_number}",
            f"KSh {float(amt):,.2f} has been credited to {ma['account_number']} via {CHANNEL_LABEL[channel_enum]}.",
            "/member/savings",
            "financial_transactions",
            tx_id,
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Duplicate payment reference '{payload.external_reference}' for channel {CHANNEL_LABEL[channel_enum]}.",
        )

    return {
        "receipt_no": tx_number,
        "financial_transaction_id": tx_id,
        "member_name": _full_name(
            member["first_name"], member["middle_name"], member["last_name"]
        ),
        "member_number": member["member_number"],
        "account_number": ma["account_number"],
        "destination": f"{'Savings Contribution' if acct_type == 'savings' else 'Share Capital'} ({ma['account_number']})",
        "amount": float(amt),
        "channel": CHANNEL_LABEL[channel_enum],
        "reference": payload.external_reference.strip(),
        "transaction_date": tx_dt.date().isoformat(),
        "posted_by": current_user.display_name,
    }


# ---------- Record Withdrawal ----------
@router.post("/withdrawals")
def record_withdrawal(
    payload: WithdrawalRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)
    member = (
        db.execute(
            text(
                "SELECT member_id, member_number, first_name, middle_name, last_name FROM members WHERE member_id = :mid"
            ),
            {"mid": payload.member_id},
        )
        .mappings()
        .first()
    )
    if not member:
        raise HTTPException(status_code=404, detail="Member not found.")

    ma = _get_or_create_member_account(db, payload.member_id, "savings")
    avail = _to_float(
        db.execute(
            text(
                "SELECT current_balance FROM v_member_account_balances WHERE member_account_id = :maid"
            ),
            {"maid": ma["member_account_id"]},
        ).scalar()
    )
    amt = _to_dec(payload.amount)
    if float(amt) > avail:
        raise HTTPException(
            status_code=400,
            detail=f"Insufficient posted balance. Available: KSh {avail:,.2f}.",
        )

    channel_enum = _normalize_channel(payload.channel)
    tx_number = _generate_tx_number(db, "WDR")
    needs_approval = float(amt) > 50000.0
    tx_status = "PENDING" if needs_approval else "POSTED"
    now_eat = datetime.now(EAT).replace(tzinfo=None)

    try:
        res = db.execute(
            text(
                """
                INSERT INTO financial_transactions (
                    transaction_number, transaction_type, member_id, transaction_date,
                    amount, currency, channel, external_reference, status, description,
                    created_by_user_id, posted_by_user_id, posted_at
                ) VALUES (
                    :tnum, 'WITHDRAWAL', :mid, :tdt,
                    :amt, 'KES', :chan, :eref, :st, :desc,
                    :uid, :puid, :pat
                )
                """
            ),
            {
                "tnum": tx_number,
                "mid": payload.member_id,
                "tdt": now_eat,
                "amt": amt,
                "chan": channel_enum,
                "eref": payload.external_reference.strip(),
                "st": tx_status,
                "desc": (
                    payload.description
                    or f"Permitted withdrawal — {ma['account_number']}"
                )[:500],
                "uid": current_user.user_id,
                "puid": None if needs_approval else current_user.user_id,
                "pat": None if needs_approval else now_eat,
            },
        )
        tx_id = int(res.lastrowid)

        db.execute(
            text(
                """
                INSERT INTO withdrawal_requests (
                    request_number, member_account_id, requested_amount,
                    notice_period_days, status, paid_transaction_id
                ) VALUES (
                    :rnum, :maid, :amt, 0, :wst, :tx_id
                )
                """
            ),
            {
                "rnum": _generate_withdrawal_req_number(db),
                "maid": ma["member_account_id"],
                "amt": amt,
                "wst": "SUBMITTED" if needs_approval else "PAID",
                "tx_id": tx_id,
            },
        )

        if not needs_approval:
            bca_id, cash_gl_id = _resolve_cash_account(db, channel_enum)
            sav_gl_id = _resolve_gl_by_type_and_hint(
                db, "LIABILITY", ["SAVINGS", "DEPOSIT", "MEMBER"]
            )
            db.execute(
                text(
                    """
                    INSERT INTO member_account_entries (
                        financial_transaction_id, member_account_id, entry_type, direction, amount
                    ) VALUES (:tx_id, :maid, 'WITHDRAWAL', 'DEBIT', :amt)
                    """
                ),
                {"tx_id": tx_id, "maid": ma["member_account_id"], "amt": amt},
            )
            _create_balanced_journal(
                db,
                tx_id=tx_id,
                entry_date=now_eat.date(),
                description=f"Withdrawal {tx_number} ({member['member_number']})",
                user_id=current_user.user_id,
                lines=[
                    {
                        "gl_account_id": sav_gl_id,
                        "member_account_id": ma["member_account_id"],
                        "debit": amt,
                        "credit": 0,
                        "description": f"Debit {ma['account_number']}",
                    },
                    {
                        "gl_account_id": cash_gl_id,
                        "bank_cash_account_id": bca_id,
                        "debit": 0,
                        "credit": amt,
                        "description": f"Payout via {CHANNEL_LABEL[channel_enum]}",
                    },
                ],
            )
            _notify_member(
                db,
                payload.member_id,
                "WITHDRAWAL_PAID",
                f"Withdrawal Processed: {tx_number}",
                f"KSh {float(amt):,.2f} has been paid out from {ma['account_number']} via {CHANNEL_LABEL[channel_enum]}.",
                "/member/savings",
                "financial_transactions",
                tx_id,
            )

        _log_audit(
            db,
            current_user.user_id,
            "FINANCE_WITHDRAWAL_RECORDED",
            "financial_transactions",
            tx_id,
            {
                "transaction_number": tx_number,
                "status": tx_status,
                "amount": float(amt),
            },
            payload.description,
        )

        if needs_approval:
            notify_role(
                db,
                "ADMINISTRATOR",
                event_code="WITHDRAWAL_APPROVAL_REQUIRED",
                title=f"Withdrawal Approval Needed ({tx_number})",
                message=f"{current_user.display_name} recorded a withdrawal of KSh {float(amt):,.2f} for {member['member_number']} awaiting approval.",
                target_path="/admin/savings/withdrawals",
                entity_type="financial_transactions",
                entity_id=tx_id,
                notification_type="PENDING",
            )

            _notify_member(
                db,
                payload.member_id,
                "WITHDRAWAL_PENDING_APPROVAL",
                f"Withdrawal Awaiting Approval: {tx_number}",
                f"Your withdrawal of KSh {float(amt):,.2f} from {ma['account_number']} has been submitted for administrator approval.",
                "/member/savings",
                "financial_transactions",
                tx_id,
            )

        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"Duplicate payout reference '{payload.external_reference}' for channel {CHANNEL_LABEL[channel_enum]}.",
        )

    return {
        "transaction_number": tx_number,
        "status": tx_status,
        "requires_approval": needs_approval,
        "amount": float(amt),
        "member_name": _full_name(
            member["first_name"], member["middle_name"], member["last_name"]
        ),
        "channel": CHANNEL_LABEL[channel_enum],
    }


# ---------- Record Loan Repayment ----------
@router.post("/repayments")
def record_loan_repayment(
    payload: RepaymentRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)
    loan = (
        db.execute(
            text(
                """
            SELECT l.loan_id, l.loan_number, l.member_id, l.principal_approved, l.status,
                   m.member_number, m.first_name, m.middle_name, m.last_name,
                   COALESCE(rt.principal_repaid, 0) AS principal_repaid
            FROM loans l
            JOIN members m ON m.member_id = l.member_id
            LEFT JOIN v_loan_repayment_totals rt ON rt.loan_id = l.loan_id
            WHERE l.loan_id = :lid
            LIMIT 1
            """
            ),
            {"lid": payload.loan_id},
        )
        .mappings()
        .first()
    )
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found.")

    amt = _to_dec(payload.amount)
    channel_enum = _normalize_channel(payload.channel)
    tx_number = _generate_tx_number(db, "RPY")
    tx_dt = _parse_tx_datetime(payload.repayment_date)

    # Determine allocation: interest portion on earliest unpaid installment, rest to principal
    next_inst = (
        db.execute(
            text(
                """
            SELECT loan_installment_id, installment_number, principal_due, interest_due, fees_due, status
            FROM loan_installments
            WHERE loan_id = :lid AND status IN ('OVERDUE', 'PARTIALLY_PAID', 'SCHEDULED')
            ORDER BY installment_number ASC
            LIMIT 1
            """
            ),
            {"lid": payload.loan_id},
        )
        .mappings()
        .first()
    )

    interest_target = (
        _to_dec(next_inst["interest_due"]) if next_inst else Decimal("0.00")
    )
    interest_applied = min(amt, interest_target)
    principal_applied = amt - interest_applied

    bca_id, cash_gl_id = _resolve_cash_account(db, channel_enum)
    loan_gl_id = _resolve_gl_by_type_and_hint(
        db, "ASSET", ["LOAN", "RECEIVABLE", "PORTFOLIO"]
    )
    interest_gl_id = _resolve_gl_by_type_and_hint(db, "INCOME", ["INTEREST", "LOAN"])

    try:
        res = db.execute(
            text(
                """
                INSERT INTO financial_transactions (
                    transaction_number, transaction_type, member_id, loan_id, transaction_date,
                    amount, currency, channel, external_reference, status, description,
                    created_by_user_id, posted_by_user_id, posted_at
                ) VALUES (
                    :tnum, 'LOAN_REPAYMENT', :mid, :lid, :tdt,
                    :amt, 'KES', :chan, :eref, 'POSTED', :desc,
                    :uid, :uid, NOW(3)
                )
                """
            ),
            {
                "tnum": tx_number,
                "mid": loan["member_id"],
                "lid": loan["loan_id"],
                "tdt": tx_dt,
                "amt": amt,
                "chan": channel_enum,
                "eref": payload.external_reference.strip(),
                "desc": (
                    payload.description or f"Loan repayment — {loan['loan_number']}"
                )[:500],
                "uid": current_user.user_id,
            },
        )
        tx_id = int(res.lastrowid)

        rpy_res = db.execute(
            text(
                """
                INSERT INTO loan_repayments (financial_transaction_id, received_by_user_id)
                VALUES (:tx_id, :uid)
                """
            ),
            {"tx_id": tx_id, "uid": current_user.user_id},
        )
        rpy_id = int(rpy_res.lastrowid)

        inst_id = int(next_inst["loan_installment_id"]) if next_inst else None
        if interest_applied > 0:
            db.execute(
                text(
                    """
                    INSERT INTO repayment_allocations (loan_repayment_id, loan_installment_id, component, amount)
                    VALUES (:rid, :iid, 'INTEREST', :amt)
                    """
                ),
                {"rid": rpy_id, "iid": inst_id, "amt": interest_applied},
            )
        if principal_applied > 0:
            db.execute(
                text(
                    """
                    INSERT INTO repayment_allocations (loan_repayment_id, loan_installment_id, component, amount)
                    VALUES (:rid, :iid, 'PRINCIPAL', :amt)
                    """
                ),
                {"rid": rpy_id, "iid": inst_id, "amt": principal_applied},
            )

        if next_inst:
            due_total = (
                _to_dec(next_inst["principal_due"])
                + _to_dec(next_inst["interest_due"])
                + _to_dec(next_inst["fees_due"])
            )
            new_inst_status = "PAID" if amt >= due_total else "PARTIALLY_PAID"
            db.execute(
                text(
                    "UPDATE loan_installments SET status = :st WHERE loan_installment_id = :iid"
                ),
                {"st": new_inst_status, "iid": inst_id},
            )

        new_balance = max(
            0.0,
            _to_float(loan["principal_approved"])
            - _to_float(loan["principal_repaid"])
            - float(principal_applied),
        )
        if new_balance <= 0.0:
            db.execute(
                text(
                    "UPDATE loans SET status = 'PAID_OFF', closed_at = NOW(3) WHERE loan_id = :lid"
                ),
                {"lid": loan["loan_id"]},
            )

        lines = [
            {
                "gl_account_id": cash_gl_id,
                "bank_cash_account_id": bca_id,
                "debit": amt,
                "credit": 0,
                "description": f"Repayment received via {CHANNEL_LABEL[channel_enum]}",
            }
        ]
        if principal_applied > 0:
            lines.append(
                {
                    "gl_account_id": loan_gl_id,
                    "loan_id": loan["loan_id"],
                    "debit": 0,
                    "credit": principal_applied,
                    "description": f"Principal reduction {loan['loan_number']}",
                }
            )
        if interest_applied > 0:
            lines.append(
                {
                    "gl_account_id": interest_gl_id,
                    "loan_id": loan["loan_id"],
                    "debit": 0,
                    "credit": interest_applied,
                    "description": f"Interest income {loan['loan_number']}",
                }
            )

        _create_balanced_journal(
            db,
            tx_id=tx_id,
            entry_date=tx_dt.date(),
            description=f"Loan Repayment {tx_number} ({loan['loan_number']})",
            user_id=current_user.user_id,
            lines=lines,
        )
        _log_audit(
            db,
            current_user.user_id,
            "FINANCE_REPAYMENT_POSTED",
            "financial_transactions",
            tx_id,
            {
                "transaction_number": tx_number,
                "loan_number": loan["loan_number"],
                "amount": float(amt),
            },
            payload.description,
        )
        _notify_member(
            db,
            int(loan["member_id"]),
            "LOAN_REPAYMENT_POSTED",
            f"Loan Repayment Posted: {tx_number}",
            f"KSh {float(amt):,.2f} has been applied to {loan['loan_number']}. Remaining principal: KSh {new_balance:,.2f}.",
            "/member/loans/active",
            "financial_transactions",
            tx_id,
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"Duplicate payment reference '{payload.external_reference}' for channel {CHANNEL_LABEL[channel_enum]}.",
        )

    return {
        "receipt_no": tx_number,
        "loan_number": loan["loan_number"],
        "member": f"{_full_name(loan['first_name'], loan['middle_name'], loan['last_name'])} ({loan['member_number']})",
        "amount": float(amt),
        "principal_applied": float(principal_applied),
        "interest_applied": float(interest_applied),
        "new_balance": new_balance,
        "channel": CHANNEL_LABEL[channel_enum],
        "reference": payload.external_reference.strip(),
        "repayment_date": tx_dt.date().isoformat(),
    }


# ---------- Transaction History ----------
@router.get("/transactions")
def list_transactions(
    search: Optional[str] = Query(None),
    transaction_type: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    channel: Optional[str] = Query(None),
    staff: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    limit: int = Query(200, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)
    clauses = []
    params = {"lim": limit}
    if search and search.strip():
        params["q"] = f"%{search.strip()}%"
        clauses.append(
            "(ft.transaction_number LIKE :q OR ft.external_reference LIKE :q OR m.member_number LIKE :q OR m.first_name LIKE :q OR m.last_name LIKE :q OR u.display_name LIKE :q)"
        )
    if transaction_type and transaction_type != "All":
        params["ttype"] = transaction_type
        clauses.append("ft.transaction_type = :ttype")
    if status_filter and status_filter != "All":
        params["st"] = status_filter
        clauses.append("ft.status = :st")
    if channel and channel != "All":
        params["chan"] = _normalize_channel(channel)
        clauses.append("ft.channel = :chan")
    if staff and staff != "All":
        params["staff"] = f"%{staff.strip()}%"
        clauses.append("u.display_name LIKE :staff")
    if date_from:
        params["dfrom"] = date_from
        clauses.append("DATE(ft.transaction_date) >= :dfrom")
    if date_to:
        params["dto"] = date_to
        clauses.append("DATE(ft.transaction_date) <= :dto")

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    rows = (
        db.execute(
            text(
                f"""
            SELECT ft.financial_transaction_id, ft.transaction_number, ft.transaction_type,
                   ft.transaction_date, ft.amount, ft.channel, ft.external_reference,
                   ft.status, ft.description,
                   m.member_number, m.first_name, m.middle_name, m.last_name,
                   l.loan_number,
                   u.display_name AS staff_name
            FROM financial_transactions ft
            LEFT JOIN members m ON m.member_id = ft.member_id
            LEFT JOIN loans l ON l.loan_id = ft.loan_id
            LEFT JOIN users u ON u.user_id = ft.created_by_user_id
            {where_sql}
            ORDER BY ft.transaction_date DESC, ft.financial_transaction_id DESC
            LIMIT :lim
            """
            ),
            params,
        )
        .mappings()
        .all()
    )

    items = [
        {
            "id": int(r["financial_transaction_id"]),
            "date": _iso(r["transaction_date"]),
            "ref": r["transaction_number"],
            "external_reference": r["external_reference"],
            "member": f"{_full_name(r['first_name'], r['middle_name'], r['last_name'])} ({r['member_number']})"
            if r["member_number"]
            else "SACCO Internal",
            "account": r["loan_number"]
            or (
                f"SAV-{r['member_number'].split('-')[-1]}"
                if r["member_number"]
                else "GL"
            ),
            "type": TX_TYPE_LABEL.get(r["transaction_type"], r["transaction_type"]),
            "raw_type": r["transaction_type"],
            "amount": _to_float(r["amount"]),
            "channel": CHANNEL_LABEL.get(r["channel"], r["channel"]),
            "raw_channel": r["channel"],
            "status": r["status"],
            "staff": _short_staff_name(r["staff_name"]),
            "description": r["description"],
        }
        for r in rows
    ]
    return {"items": items}


@router.get("/transactions/{tx_ref}")
def get_transaction_detail(
    tx_ref: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)
    ref = tx_ref.strip()
    cond = (
        "ft.financial_transaction_id = :r"
        if ref.isdigit()
        else "ft.transaction_number = :r OR ft.external_reference = :r"
    )
    row = (
        db.execute(
            text(
                f"""
            SELECT ft.financial_transaction_id, ft.transaction_number, ft.transaction_type,
                   ft.member_id, ft.loan_id, ft.transaction_date, ft.amount, ft.channel,
                   ft.external_reference, ft.status, ft.description, ft.reversal_of_transaction_id,
                   m.member_number, m.first_name, m.middle_name, m.last_name,
                   u.display_name AS staff_name
            FROM financial_transactions ft
            LEFT JOIN members m ON m.member_id = ft.member_id
            LEFT JOIN users u ON u.user_id = ft.created_by_user_id
            WHERE {cond}
            LIMIT 1
            """
            ),
            {"r": int(ref) if ref.isdigit() else ref},
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Transaction not found.")

    member_balance = 0.0
    if row["member_id"]:
        member_balance = _to_float(
            db.execute(
                text(
                    """
                    SELECT COALESCE(SUM(v.current_balance), 0)
                    FROM v_member_account_balances v
                    JOIN savings_products sp ON sp.savings_product_id = v.savings_product_id
                    WHERE v.member_id = :mid AND sp.account_type = 'NORMAL_SAVINGS'
                    """
                ),
                {"mid": row["member_id"]},
            ).scalar()
        )

    linked = (
        db.execute(
            text(
                """
            SELECT transaction_number, status, amount, created_at
            FROM financial_transactions
            WHERE reversal_of_transaction_id = :tx_id
            ORDER BY financial_transaction_id DESC
            LIMIT 1
            """
            ),
            {"tx_id": row["financial_transaction_id"]},
        )
        .mappings()
        .first()
    )

    return {
        "id": int(row["financial_transaction_id"]),
        "transaction_number": row["transaction_number"],
        "transaction_type": row["transaction_type"],
        "type_label": TX_TYPE_LABEL.get(
            row["transaction_type"], row["transaction_type"]
        ),
        "transaction_date": _iso(row["transaction_date"]),
        "amount": _to_float(row["amount"]),
        "channel": CHANNEL_LABEL.get(row["channel"], row["channel"]),
        "external_reference": row["external_reference"],
        "status": row["status"],
        "description": row["description"],
        "member_name": _full_name(
            row["first_name"], row["middle_name"], row["last_name"]
        )
        if row["member_number"]
        else "SACCO Internal",
        "member_number": row["member_number"],
        "member_savings_balance": member_balance,
        "staff_name": row["staff_name"],
        "linked_correction": {
            "transaction_number": linked["transaction_number"],
            "status": linked["status"],
            "amount": _to_float(linked["amount"]),
        }
        if linked
        else None,
    }


# ---------- Reversals & Adjustments ----------
@router.get("/reversals")
def list_reversals(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)
    rows = (
        db.execute(
            text(
                """
            SELECT adj.financial_transaction_id, adj.transaction_number AS corr_ref,
                   adj.transaction_type, adj.amount, adj.status, adj.description, adj.created_at,
                   orig.transaction_number AS orig_ref,
                   m.member_number, m.first_name, m.middle_name, m.last_name,
                   u.display_name AS requested_by
            FROM financial_transactions adj
            LEFT JOIN financial_transactions orig ON orig.financial_transaction_id = adj.reversal_of_transaction_id
            LEFT JOIN members m ON m.member_id = adj.member_id
            LEFT JOIN users u ON u.user_id = adj.created_by_user_id
            WHERE adj.transaction_type IN ('REVERSAL', 'ADJUSTMENT')
               OR adj.reversal_of_transaction_id IS NOT NULL
            ORDER BY adj.created_at DESC, adj.financial_transaction_id DESC
            LIMIT 100
            """
            )
        )
        .mappings()
        .all()
    )

    return {
        "items": [
            {
                "id": int(r["financial_transaction_id"]),
                "corr_ref": r["corr_ref"],
                "orig_ref": r["orig_ref"] or "—",
                "member": f"{_full_name(r['first_name'], r['middle_name'], r['last_name'])} ({r['member_number']})"
                if r["member_number"]
                else "SACCO Internal",
                "type": "Full Reversal"
                if r["transaction_type"] == "REVERSAL"
                else "Adjustment",
                "amount": _to_float(r["amount"]),
                "requested_by": _short_staff_name(r["requested_by"]),
                "status": r["status"],
                "description": r["description"],
                "created_at": _iso(r["created_at"]),
            }
            for r in rows
        ]
    }


@router.post("/reversals")
def create_reversal_request(
    payload: ReversalCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)
    orig = (
        db.execute(
            text(
                """
            SELECT financial_transaction_id, transaction_number, member_id, loan_id,
                   amount, channel, status
            FROM financial_transactions
            WHERE transaction_number = :r OR external_reference = :r
            LIMIT 1
            """
            ),
            {"r": payload.original_ref.strip()},
        )
        .mappings()
        .first()
    )
    if not orig:
        raise HTTPException(
            status_code=404, detail="Original posted transaction not found."
        )
    if orig["status"] != "POSTED":
        raise HTTPException(
            status_code=400,
            detail="Only POSTED transactions can be reversed or adjusted.",
        )

    amt = _to_dec(payload.amount)
    if amt > _to_dec(orig["amount"]):
        raise HTTPException(
            status_code=400,
            detail="Adjustment amount cannot exceed original posted amount.",
        )

    tx_type = (
        "REVERSAL"
        if payload.correction_type.upper() == "FULL_REVERSAL"
        else "ADJUSTMENT"
    )
    tx_number = _generate_tx_number(db, "ADJ")
    desc = payload.reason.strip()
    if payload.supporting_reference:
        desc = f"{desc} | Support Ref: {payload.supporting_reference.strip()}"

    res = db.execute(
        text(
            """
            INSERT INTO financial_transactions (
                transaction_number, transaction_type, member_id, loan_id, transaction_date,
                amount, currency, channel, status, description, reversal_of_transaction_id,
                created_by_user_id
            ) VALUES (
                :tnum, :ttype, :mid, :lid, NOW(3),
                :amt, 'KES', 'INTERNAL', 'PENDING', :desc, :orig_id, :uid
            )
            """
        ),
        {
            "tnum": tx_number,
            "ttype": tx_type,
            "mid": orig["member_id"],
            "lid": orig["loan_id"],
            "amt": amt,
            "desc": desc[:500],
            "orig_id": orig["financial_transaction_id"],
            "uid": current_user.user_id,
        },
    )
    adj_id = int(res.lastrowid)
    _log_audit(
        db,
        current_user.user_id,
        "FINANCE_REVERSAL_REQUESTED",
        "financial_transactions",
        adj_id,
        {
            "corr_ref": tx_number,
            "orig_ref": orig["transaction_number"],
            "amount": float(amt),
        },
        desc,
    )
    notify_role(
        db,
        "ADMINISTRATOR",
        event_code="REVERSAL_REQUESTED",
        title=f"Reversal Request Pending ({tx_number})",
        message=f"{current_user.display_name} requested a {tx_type.lower()} of KSh {float(amt):,.2f} for {orig['transaction_number']}.",
        target_path="/admin/transactions/reversals",
        entity_type="financial_transactions",
        entity_id=adj_id,
        notification_type="PENDING",
    )

    notify_role(
        db,
        "ACCOUNTANT",
        event_code="REVERSAL_REQUESTED",
        title=f"Reversal Request Pending ({tx_number})",
        message=f"{current_user.display_name} requested a {tx_type.lower()} of KSh {float(amt):,.2f} for {orig['transaction_number']}.",
        target_path="/finance/reversals",
        entity_type="financial_transactions",
        entity_id=adj_id,
        notification_type="PENDING",
        exclude_user_id=current_user.user_id,
    )

    db.commit()

    return {
        "id": adj_id,
        "corr_ref": tx_number,
        "orig_ref": orig["transaction_number"],
        "status": "PENDING",
        "amount": float(amt),
    }


@router.post("/reversals/{tx_ref}/decide")
def decide_reversal(
    tx_ref: str,
    payload: ReversalDecisionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    roles = _require_finance(current_user, db, write=True)
    decision = payload.decision.strip().upper()
    if decision not in {"APPROVED", "REJECTED"}:
        raise HTTPException(
            status_code=400, detail="decision must be APPROVED or REJECTED."
        )

    adj = (
        db.execute(
            text(
                """
            SELECT financial_transaction_id, transaction_number, transaction_type,
                   member_id, loan_id, amount, status, reversal_of_transaction_id,
                   created_by_user_id
            FROM financial_transactions
            WHERE transaction_number = :r
            LIMIT 1
            """
            ),
            {"r": tx_ref.strip()},
        )
        .mappings()
        .first()
    )
    if not adj:
        raise HTTPException(status_code=404, detail="Correction entry not found.")
    if adj["status"] != "PENDING":
        raise HTTPException(
            status_code=400, detail="Correction entry is already finalized."
        )
    if (
        int(adj["created_by_user_id"]) == current_user.user_id
        and "ADMINISTRATOR" not in roles
    ):
        raise HTTPException(
            status_code=403,
            detail="Maker-checker control: a second supervisor must approve this reversal.",
        )

    db.execute(
        text(
            """
            INSERT INTO transaction_approval_events (
                financial_transaction_id, approval_step, reviewer_user_id, decision, reason
            ) VALUES (:tid, 1, :uid, :dec, :reason)
            """
        ),
        {
            "tid": adj["financial_transaction_id"],
            "uid": current_user.user_id,
            "dec": decision,
            "reason": payload.reason,
        },
    )

    if decision == "REJECTED":
        db.execute(
            text(
                "UPDATE financial_transactions SET status = 'REJECTED', posted_by_user_id = :uid, posted_at = NOW(3) WHERE financial_transaction_id = :tid"
            ),
            {"uid": current_user.user_id, "tid": adj["financial_transaction_id"]},
        )
    else:
        db.execute(
            text(
                "UPDATE financial_transactions SET status = 'POSTED', posted_by_user_id = :uid, posted_at = NOW(3) WHERE financial_transaction_id = :tid"
            ),
            {"uid": current_user.user_id, "tid": adj["financial_transaction_id"]},
        )
        if adj["reversal_of_transaction_id"] and adj["transaction_type"] == "REVERSAL":
            db.execute(
                text(
                    "UPDATE financial_transactions SET status = 'REVERSED' WHERE financial_transaction_id = :oid"
                ),
                {"oid": adj["reversal_of_transaction_id"]},
            )
            orig_lines = (
                db.execute(
                    text(
                        """
                    SELECT jl.gl_account_id, jl.member_account_id, jl.loan_id,
                           jl.bank_cash_account_id, jl.debit_amount, jl.credit_amount
                    FROM journal_entries je
                    JOIN journal_lines jl ON jl.journal_entry_id = je.journal_entry_id
                    WHERE je.financial_transaction_id = :oid
                    """
                    ),
                    {"oid": adj["reversal_of_transaction_id"]},
                )
                .mappings()
                .all()
            )
            if orig_lines:
                rev_lines = [
                    {
                        "gl_account_id": l["gl_account_id"],
                        "member_account_id": l["member_account_id"],
                        "loan_id": l["loan_id"],
                        "bank_cash_account_id": l["bank_cash_account_id"],
                        "debit": _to_float(l["credit_amount"]),
                        "credit": _to_float(l["debit_amount"]),
                        "description": f"Reversal {adj['transaction_number']}",
                    }
                    for l in orig_lines
                ]
                _create_balanced_journal(
                    db,
                    tx_id=int(adj["financial_transaction_id"]),
                    entry_date=datetime.now(EAT).date(),
                    description=f"Approved reversal {adj['transaction_number']}",
                    user_id=current_user.user_id,
                    lines=rev_lines,
                )

    _log_audit(
        db,
        current_user.user_id,
        f"FINANCE_REVERSAL_{decision}",
        "financial_transactions",
        int(adj["financial_transaction_id"]),
        {"corr_ref": adj["transaction_number"]},
        payload.reason,
    )
    notify_role(
        db,
        "ADMINISTRATOR",
        event_code=f"REVERSAL_{decision}",
        title=f"Reversal {decision.title()} ({adj['transaction_number']})",
        message=f"{current_user.display_name} marked {adj['transaction_number']} as {decision}. Reason: {payload.reason[:200]}",
        target_path="/admin/transactions/reversals",
        entity_type="financial_transactions",
        entity_id=int(adj["financial_transaction_id"]),
        notification_type="SUCCESS" if decision == "APPROVED" else "WARNING",
        exclude_user_id=current_user.user_id,
    )

    # Notify the original requester
    if int(adj["created_by_user_id"]) != current_user.user_id:
        db.execute(
            text(
                """
                INSERT INTO notifications
                    (user_id, event_code, notification_type, title, message, target_path, entity_type, entity_id)
                VALUES
                    (:uid, :ecode, :ntype, :title, :msg, '/finance/reversals', 'financial_transactions', :eid)
                """
            ),
            {
                "uid": int(adj["created_by_user_id"]),
                "ecode": f"REVERSAL_{decision}",
                "ntype": "SUCCESS" if decision == "APPROVED" else "WARNING",
                "title": f"Reversal {decision.title()} ({adj['transaction_number']})",
                "msg": f"{current_user.display_name} marked your request {adj['transaction_number']} as {decision}.",
                "eid": int(adj["financial_transaction_id"]),
            },
        )

    # Notify affected member if an approved reversal changed their ledger
    if decision == "APPROVED" and adj.get("member_id"):
        _notify_member(
            db,
            int(adj["member_id"]),
            "TRANSACTION_REVERSED",
            f"Transaction Adjusted: {adj['transaction_number']}",
            f"A correction of KSh {float(adj['amount']):,.2f} has been posted to your account.",
            "/member/statements",
            "financial_transactions",
            int(adj["financial_transaction_id"]),
        )

    db.commit()
    return {"corr_ref": adj["transaction_number"], "decision": decision}


# ---------- Cash & Bank ----------
@router.get("/cash-bank")
def get_cash_bank(
    view: str = Query("all"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)
    accts = (
        db.execute(
            text(
                """
            SELECT bca.bank_cash_account_id, bca.account_name, bca.account_type,
                   bca.masked_account_reference, bca.gl_account_id, bca.status,
                   COALESCE((
                       SELECT SUM(jl.debit_amount - jl.credit_amount)
                       FROM journal_lines jl
                       JOIN journal_entries je ON je.journal_entry_id = jl.journal_entry_id
                       WHERE je.status = 'POSTED' AND jl.gl_account_id = bca.gl_account_id
                   ), 0) AS ledger_balance,
                   COALESCE((
                       SELECT COUNT(*)
                       FROM reconciliation_matches rm
                       JOIN reconciliation_periods rp ON rp.reconciliation_period_id = rm.reconciliation_period_id
                       WHERE rp.bank_cash_account_id = bca.bank_cash_account_id
                         AND rm.match_status = 'UNMATCHED'
                   ), 0) AS unmatched_count
            FROM bank_cash_accounts bca
            WHERE bca.status = 'ACTIVE'
            ORDER BY bca.bank_cash_account_id ASC
            """
            )
        )
        .mappings()
        .all()
    )

    account_items = [
        {
            "bank_cash_account_id": int(a["bank_cash_account_id"]),
            "category": a["account_type"].replace("_", " ").title(),
            "account_type": a["account_type"],
            "name": a["account_name"],
            "acct_no": a["masked_account_reference"] or f"GL #{a['gl_account_id']}",
            "balance": _to_float(a["ledger_balance"]),
            "unmatched_count": int(a["unmatched_count"]),
        }
        for a in accts
    ]

    clauses = ["1=1"]
    params = {}
    if view == "cash":
        clauses.append("bca.account_type = 'CASH_DRAWER'")
    elif view == "bank":
        clauses.append("bca.account_type <> 'CASH_DRAWER'")

    if date_from and date_from.strip():
        clauses.append("DATE(je.entry_date) >= :dfrom")
        params["dfrom"] = date_from.strip()
    if date_to and date_to.strip():
        clauses.append("DATE(je.entry_date) <= :dto")
        params["dto"] = date_to.strip()

    where_sql = " AND ".join(clauses)

    act_rows = (
        db.execute(
            text(
                f"""
            SELECT je.entry_date, je.entry_number, ft.transaction_number,
                   bca.account_name, bca.account_type,
                   COALESCE(jl.description, je.description) AS description,
                   jl.debit_amount, jl.credit_amount, je.status
            FROM journal_lines jl
            JOIN journal_entries je ON je.journal_entry_id = jl.journal_entry_id
            JOIN bank_cash_accounts bca ON bca.gl_account_id = jl.gl_account_id
            LEFT JOIN financial_transactions ft ON ft.financial_transaction_id = je.financial_transaction_id
            WHERE {where_sql}
            ORDER BY je.entry_date DESC, jl.journal_line_id DESC
            LIMIT 200
            """
            ),
            params,
        )
        .mappings()
        .all()
    )

    activity = [
        {
            "date": _iso(r["entry_date"]),
            "ref": r["transaction_number"] or r["entry_number"],
            "account": r["account_name"],
            "desc": r["description"] or "Ledger entry",
            "direction": "Inflow" if _to_float(r["debit_amount"]) > 0 else "Outflow",
            "amount": _to_float(r["debit_amount"])
            if _to_float(r["debit_amount"]) > 0
            else _to_float(r["credit_amount"]),
            "status": r["status"].title(),
            "is_cash": r["account_type"] == "CASH_DRAWER",
        }
        for r in act_rows
    ]

    return {
        "total_balance": sum(a["balance"] for a in account_items),
        "accounts": account_items,
        "activity": activity,
        "as_of_eat": datetime.now(EAT).isoformat(),
    }


# ---------- Reconciliation ----------
@router.get("/reconciliation")
def get_reconciliation(
    period_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)

    active_accounts = (
        db.execute(
            text(
                """
            SELECT bank_cash_account_id, account_name, account_type, masked_account_reference
            FROM bank_cash_accounts
            WHERE status = 'ACTIVE'
            ORDER BY bank_cash_account_id ASC
            """
            )
        )
        .mappings()
        .all()
    )

    periods = (
        db.execute(
            text(
                """
            SELECT rp.reconciliation_period_id, rp.bank_cash_account_id,
                   bca.account_name, rp.period_start, rp.period_end,
                   rp.statement_opening_balance, rp.statement_closing_balance,
                   rp.system_closing_balance, rp.difference_amount,
                   rp.status, rp.notes,
                   u_prep.display_name AS preparer_name,
                   u_rev.display_name AS reviewer_name
            FROM reconciliation_periods rp
            JOIN bank_cash_accounts bca ON bca.bank_cash_account_id = rp.bank_cash_account_id
            LEFT JOIN users u_prep ON u_prep.user_id = rp.prepared_by_user_id
            LEFT JOIN users u_rev ON u_rev.user_id = rp.reviewed_by_user_id
            ORDER BY rp.period_end DESC, rp.reconciliation_period_id DESC
            """
            )
        )
        .mappings()
        .all()
    )

    selected = None
    if periods:
        if period_id:
            selected = next(
                (p for p in periods if int(p["reconciliation_period_id"]) == period_id),
                periods[0],
            )
        else:
            selected = periods[0]

    items = []
    if selected:
        match_rows = (
            db.execute(
                text(
                    """
                SELECT rm.reconciliation_match_id, rm.match_status, rm.explanation,
                       bsl.statement_reference, bsl.transaction_date, bsl.description,
                       bsl.debit_amount, bsl.credit_amount,
                       ft.transaction_number, ft.amount AS tx_amount
                FROM reconciliation_matches rm
                LEFT JOIN bank_statement_lines bsl ON bsl.bank_statement_line_id = rm.bank_statement_line_id
                LEFT JOIN financial_transactions ft ON ft.financial_transaction_id = rm.financial_transaction_id
                WHERE rm.reconciliation_period_id = :pid
                ORDER BY bsl.transaction_date DESC, rm.reconciliation_match_id DESC
                """
                ),
                {"pid": selected["reconciliation_period_id"]},
            )
            .mappings()
            .all()
        )
        for m in match_rows:
            stmt_amt = (
                _to_float(m["credit_amount"])
                if _to_float(m["credit_amount"]) > 0
                else _to_float(m["debit_amount"])
            )
            items.append(
                {
                    "id": int(m["reconciliation_match_id"]),
                    "date": _iso(m["transaction_date"]),
                    "stmt_ref": m["statement_reference"] or "—",
                    "stmt_desc": m["description"]
                    or m["explanation"]
                    or "Statement item",
                    "ledger": m["transaction_number"]
                    or m["explanation"]
                    or "No matching ledger entry",
                    "amount": stmt_amt if stmt_amt > 0 else _to_float(m["tx_amount"]),
                    "status": m["match_status"].replace("_", " ").title(),
                }
            )

    return {
        "accounts": [
            {
                "bank_cash_account_id": int(a["bank_cash_account_id"]),
                "account_name": a["account_name"],
                "account_type": a["account_type"],
                "masked_account_reference": a["masked_account_reference"],
            }
            for a in active_accounts
        ],
        "periods": [
            {
                "reconciliation_period_id": int(p["reconciliation_period_id"]),
                "account_name": p["account_name"],
                "period_start": _iso(p["period_start"]),
                "period_end": _iso(p["period_end"]),
                "status": p["status"],
            }
            for p in periods
        ],
        "selected": {
            "reconciliation_period_id": int(selected["reconciliation_period_id"]),
            "bank_cash_account_id": int(selected["bank_cash_account_id"]),
            "account_name": selected["account_name"],
            "period_start": _iso(selected["period_start"]),
            "period_end": _iso(selected["period_end"]),
            "statement_opening_balance": _to_float(
                selected["statement_opening_balance"]
            ),
            "system_closing_balance": _to_float(selected["system_closing_balance"]),
            "statement_closing_balance": _to_float(
                selected["statement_closing_balance"]
            ),
            "difference_amount": _to_float(selected["difference_amount"]),
            "status": selected["status"],
            "notes": selected["notes"] or "",
            "preparer_name": selected["preparer_name"] or "—",
            "reviewer_name": selected["reviewer_name"] or "Unassigned",
        }
        if selected
        else None,
        "items": items,
    }


@router.post("/reconciliation/periods")
def create_reconciliation_period(
    payload: ReconciliationPeriodCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)
    try:
        p_start = date.fromisoformat(payload.period_start.strip())
        p_end = date.fromisoformat(payload.period_end.strip())
    except ValueError:
        raise HTTPException(
            status_code=400, detail="Dates must be in YYYY-MM-DD format."
        )

    if p_end < p_start:
        raise HTTPException(
            status_code=400, detail="period_end cannot be earlier than period_start."
        )

    acct = (
        db.execute(
            text(
                """
            SELECT bank_cash_account_id, account_name, gl_account_id
            FROM bank_cash_accounts
            WHERE bank_cash_account_id = :aid AND status = 'ACTIVE'
            LIMIT 1
            """
            ),
            {"aid": payload.bank_cash_account_id},
        )
        .mappings()
        .first()
    )
    if not acct:
        raise HTTPException(
            status_code=404, detail="Active cash/bank account not found."
        )

    sys_bal = _to_dec(
        db.execute(
            text(
                """
            SELECT COALESCE(SUM(jl.debit_amount - jl.credit_amount), 0)
            FROM journal_lines jl
            JOIN journal_entries je ON je.journal_entry_id = jl.journal_entry_id
            WHERE je.status = 'POSTED'
              AND jl.gl_account_id = :gl_id
              AND DATE(je.entry_date) <= :pend
            """
            ),
            {"gl_id": acct["gl_account_id"], "pend": p_end},
        ).scalar()
    )
    open_bal = _to_dec(payload.statement_opening_balance)
    close_bal = _to_dec(payload.statement_closing_balance)
    diff = close_bal - sys_bal

    try:
        res = db.execute(
            text(
                """
                INSERT INTO reconciliation_periods (
                    bank_cash_account_id, period_start, period_end,
                    statement_opening_balance, statement_closing_balance,
                    system_closing_balance, difference_amount,
                    status, prepared_by_user_id, notes
                ) VALUES (
                    :aid, :pstart, :pend,
                    :open_bal, :close_bal,
                    :sys_bal, :diff,
                    'IN_PROGRESS', :uid, :notes
                )
                """
            ),
            {
                "aid": payload.bank_cash_account_id,
                "pstart": p_start,
                "pend": p_end,
                "open_bal": open_bal,
                "close_bal": close_bal,
                "sys_bal": sys_bal,
                "diff": diff,
                "uid": current_user.user_id,
                "notes": (payload.notes or "").strip() or None,
            },
        )
        period_id = int(res.lastrowid)
        _log_audit(
            db,
            current_user.user_id,
            "FINANCE_RECON_PERIOD_CREATED",
            "reconciliation_periods",
            period_id,
            {
                "account_name": acct["account_name"],
                "period_start": p_start.isoformat(),
                "period_end": p_end.isoformat(),
                "system_closing_balance": float(sys_bal),
                "statement_closing_balance": float(close_bal),
            },
            payload.notes,
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"A reconciliation period already exists for {acct['account_name']} ({p_start} to {p_end}).",
        )

    return {
        "reconciliation_period_id": period_id,
        "account_name": acct["account_name"],
        "system_closing_balance": float(sys_bal),
        "statement_closing_balance": float(close_bal),
        "difference_amount": float(diff),
        "status": "IN_PROGRESS",
    }


def _parse_csv_amount(raw) -> Decimal:
    if raw is None:
        return Decimal("0.00")
    cleaned = str(raw).replace(",", "").replace("KSh", "").replace("KES", "").strip()
    if not cleaned:
        return Decimal("0.00")
    try:
        return _to_dec(float(cleaned))
    except ValueError:
        return Decimal("0.00")


@router.post("/reconciliation/{period_id}/import-csv")
async def import_reconciliation_statement_csv(
    period_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)
    period = (
        db.execute(
            text(
                """
            SELECT rp.reconciliation_period_id, rp.bank_cash_account_id,
                   rp.period_start, rp.period_end, rp.statement_closing_balance,
                   rp.status, bca.gl_account_id, bca.account_name
            FROM reconciliation_periods rp
            JOIN bank_cash_accounts bca ON bca.bank_cash_account_id = rp.bank_cash_account_id
            WHERE rp.reconciliation_period_id = :pid
            LIMIT 1
            """
            ),
            {"pid": period_id},
        )
        .mappings()
        .first()
    )
    if not period:
        raise HTTPException(status_code=404, detail="Reconciliation period not found.")
    if period["status"] in {"SUBMITTED", "COMPLETED"}:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot import statement lines into a {period['status']} period.",
        )

    raw_bytes = await file.read()
    try:
        content = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="CSV file must be UTF-8 encoded.")

    reader = csv.DictReader(io.StringIO(content))
    if not reader.fieldnames:
        raise HTTPException(
            status_code=400, detail="CSV file is empty or missing headers."
        )

    def _pick(row_lc: dict, candidates: list[str]) -> str:
        for key in candidates:
            if key in row_lc and row_lc[key] is not None:
                val = str(row_lc[key]).strip()
                if val:
                    return val
        return ""

    # Track already-imported references in this period to flag duplicates
    existing_lines = (
        db.execute(
            text(
                """
            SELECT statement_reference, debit_amount, credit_amount
            FROM bank_statement_lines
            WHERE reconciliation_period_id = :pid
            """
            ),
            {"pid": period_id},
        )
        .mappings()
        .all()
    )
    seen_keys = {
        (
            (r["statement_reference"] or "").strip().upper(),
            float(
                r["credit_amount"]
                if _to_float(r["credit_amount"]) > 0
                else r["debit_amount"]
            ),
        )
        for r in existing_lines
        if r["statement_reference"]
    }

    imported = 0
    matched = 0
    unmatched = 0
    duplicates = 0
    skipped = 0

    for raw_row in reader:
        row_lc = {
            str(k).strip().lower(): v for k, v in raw_row.items() if k is not None
        }
        ref = _pick(
            row_lc,
            [
                "reference",
                "statement_reference",
                "ref",
                "receipt",
                "external_reference",
            ],
        )
        desc = (
            _pick(row_lc, ["description", "details", "narrative", "memo"])
            or "Statement line"
        )
        raw_date = _pick(row_lc, ["date", "transaction_date", "txn_date"])

        tx_date = period["period_end"]
        if raw_date:
            try:
                tx_date = date.fromisoformat(raw_date[:10])
            except ValueError:
                tx_date = period["period_end"]

        debit = _parse_csv_amount(
            _pick(
                row_lc, ["debit", "debit_amount", "outflow", "withdrawal", "paid_out"]
            )
        )
        credit = _parse_csv_amount(
            _pick(row_lc, ["credit", "credit_amount", "inflow", "deposit", "paid_in"])
        )

        # Fallback for single 'amount' column (positive = credit, negative = debit)
        if debit == 0 and credit == 0:
            single_amt = _parse_csv_amount(_pick(row_lc, ["amount"]))
            if single_amt > 0:
                credit = single_amt
            elif single_amt < 0:
                debit = abs(single_amt)

        # Respect schema check ck_statement_one_side
        if (debit > 0 and credit > 0) or (debit <= 0 and credit <= 0):
            skipped += 1
            continue

        line_res = db.execute(
            text(
                """
                INSERT INTO bank_statement_lines (
                    reconciliation_period_id, statement_reference, transaction_date,
                    description, debit_amount, credit_amount
                ) VALUES (
                    :pid, :ref, :tdate, :desc, :dr, :cr
                )
                """
            ),
            {
                "pid": period_id,
                "ref": ref[:120] if ref else None,
                "tdate": tx_date,
                "desc": desc[:500],
                "dr": debit,
                "cr": credit,
            },
        )
        line_id = int(line_res.lastrowid)
        imported += 1

        line_amt = float(credit if credit > 0 else debit)
        ref_key = (ref.strip().upper(), round(line_amt, 2)) if ref else None

        if ref_key and ref_key in seen_keys:
            duplicates += 1
            db.execute(
                text(
                    """
                    INSERT INTO reconciliation_matches (
                        reconciliation_period_id, bank_statement_line_id,
                        financial_transaction_id, match_status, explanation,
                        matched_by_user_id
                    ) VALUES (
                        :pid, :lid, NULL, 'DUPLICATE', :expl, :uid
                    )
                    """
                ),
                {
                    "pid": period_id,
                    "lid": line_id,
                    "expl": f"Duplicate statement reference {ref}",
                    "uid": current_user.user_id,
                },
            )
            continue

        if ref_key:
            seen_keys.add(ref_key)

        tx_match = None
        if ref:
            tx_match = (
                db.execute(
                    text(
                        """
                    SELECT financial_transaction_id, transaction_number, amount
                    FROM financial_transactions
                    WHERE status = 'POSTED'
                      AND (UPPER(TRIM(COALESCE(external_reference, ''))) = :r
                           OR UPPER(TRIM(transaction_number)) = :r)
                      AND ABS(amount - :amt) < 0.01
                    LIMIT 1
                    """
                    ),
                    {"r": ref.strip().upper(), "amt": line_amt},
                )
                .mappings()
                .first()
            )

        if tx_match:
            matched += 1
            db.execute(
                text(
                    """
                    INSERT INTO reconciliation_matches (
                        reconciliation_period_id, bank_statement_line_id,
                        financial_transaction_id, match_status, explanation,
                        matched_by_user_id
                    ) VALUES (
                        :pid, :lid, :tx_id, 'MATCHED', :expl, :uid
                    )
                    """
                ),
                {
                    "pid": period_id,
                    "lid": line_id,
                    "tx_id": tx_match["financial_transaction_id"],
                    "expl": f"Auto-matched to {tx_match['transaction_number']}",
                    "uid": current_user.user_id,
                },
            )
        else:
            unmatched += 1
            db.execute(
                text(
                    """
                    INSERT INTO reconciliation_matches (
                        reconciliation_period_id, bank_statement_line_id,
                        financial_transaction_id, match_status, explanation,
                        matched_by_user_id
                    ) VALUES (
                        :pid, :lid, NULL, 'UNMATCHED', :expl, :uid
                    )
                    """
                ),
                {
                    "pid": period_id,
                    "lid": line_id,
                    "expl": "No matching posted ledger entry found",
                    "uid": current_user.user_id,
                },
            )

    # Refresh system balance & difference on the period
    sys_bal = _to_dec(
        db.execute(
            text(
                """
            SELECT COALESCE(SUM(jl.debit_amount - jl.credit_amount), 0)
            FROM journal_lines jl
            JOIN journal_entries je ON je.journal_entry_id = jl.journal_entry_id
            WHERE je.status = 'POSTED'
              AND jl.gl_account_id = :gl_id
              AND DATE(je.entry_date) <= :pend
            """
            ),
            {"gl_id": period["gl_account_id"], "pend": period["period_end"]},
        ).scalar()
    )
    diff = _to_dec(period["statement_closing_balance"]) - sys_bal
    db.execute(
        text(
            """
            UPDATE reconciliation_periods
            SET system_closing_balance = :sys_bal,
                difference_amount = :diff
            WHERE reconciliation_period_id = :pid
            """
        ),
        {"sys_bal": sys_bal, "diff": diff, "pid": period_id},
    )

    _log_audit(
        db,
        current_user.user_id,
        "FINANCE_RECON_CSV_IMPORTED",
        "reconciliation_periods",
        period_id,
        {
            "filename": file.filename,
            "imported": imported,
            "matched": matched,
            "unmatched": unmatched,
            "duplicates": duplicates,
            "skipped": skipped,
        },
        f"Imported statement CSV: {file.filename}",
    )
    db.commit()

    return {
        "imported_count": imported,
        "matched_count": matched,
        "unmatched_count": unmatched,
        "duplicate_count": duplicates,
        "skipped_count": skipped,
    }


@router.post("/reconciliation/{period_id}/submit")
def submit_reconciliation(
    period_id: int,
    payload: ReconciliationSubmitRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)
    exists = db.execute(
        text(
            "SELECT reconciliation_period_id FROM reconciliation_periods WHERE reconciliation_period_id = :pid"
        ),
        {"pid": period_id},
    ).scalar()
    if not exists:
        raise HTTPException(status_code=404, detail="Reconciliation period not found.")

    db.execute(
        text(
            """
            UPDATE reconciliation_periods
            SET status = 'SUBMITTED', notes = :notes
            WHERE reconciliation_period_id = :pid
            """
        ),
        {"notes": payload.notes, "pid": period_id},
    )
    _log_audit(
        db,
        current_user.user_id,
        "FINANCE_RECON_SUBMITTED",
        "reconciliation_periods",
        period_id,
        {"status": "SUBMITTED"},
        payload.notes,
    )

    notify_role(
        db,
        "ADMINISTRATOR",
        event_code="RECONCILIATION_SUBMITTED",
        title=f"Reconciliation Submitted (Period #{period_id})",
        message=f"{current_user.display_name} submitted reconciliation period #{period_id} for review.",
        target_path="/admin/accounting/reconciliation",
        entity_type="reconciliation_periods",
        entity_id=period_id,
        notification_type="INFO",
    )

    db.commit()
    return {"reconciliation_period_id": period_id, "status": "SUBMITTED"}


# ---------- Reports ----------
@router.get("/reports")
def get_finance_reports(
    category: str = Query("Daily Contributions & Collections"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    channel: Optional[str] = Query("All"),
    include_pending: bool = Query(False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)
    today = datetime.now(EAT).date()
    d_from = date_from or date(today.year, today.month, 1).isoformat()
    d_to = date_to or today.isoformat()

    statuses = "('POSTED', 'PENDING')" if include_pending else "('POSTED')"
    chan_clause = ""
    params = {"dfrom": d_from, "dto": d_to}
    if channel and channel != "All":
        chan_clause = "AND channel = :chan"
        params["chan"] = _normalize_channel(channel)

    rows = (
        db.execute(
            text(
                f"""
            SELECT DATE(transaction_date) AS tx_date,
                   channel,
                   COUNT(*) AS entries,
                   COALESCE(SUM(CASE WHEN transaction_type = 'CONTRIBUTION' THEN amount ELSE 0 END), 0) AS savings_total,
                   COALESCE(SUM(CASE WHEN transaction_type = 'SHARE_PURCHASE' THEN amount ELSE 0 END), 0) AS shares_total,
                   COALESCE(SUM(amount), 0) AS total_amount
            FROM financial_transactions
            WHERE status IN {statuses}
              AND DATE(transaction_date) BETWEEN :dfrom AND :dto
              {chan_clause}
            GROUP BY DATE(transaction_date), channel
            ORDER BY DATE(transaction_date) DESC
            LIMIT 100
            """
            ),
            params,
        )
        .mappings()
        .all()
    )

    pending_summary = (
        db.execute(
            text(
                """
            SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total
            FROM financial_transactions
            WHERE status = 'PENDING' AND DATE(transaction_date) BETWEEN :dfrom AND :dto
            """
            ),
            {"dfrom": d_from, "dto": d_to},
        )
        .mappings()
        .first()
    )

    total_posted = sum(_to_float(r["total_amount"]) for r in rows)
    total_entries = sum(int(r["entries"]) for r in rows)

    return {
        "category": category,
        "date_from": d_from,
        "date_to": d_to,
        "generated_at": datetime.now(EAT).isoformat(),
        "prepared_by": current_user.display_name,
        "summary": {
            "posted_total": total_posted,
            "entry_count": total_entries,
            "pending_count": int(pending_summary["cnt"] or 0),
            "pending_amount": _to_float(pending_summary["total"]),
        },
        "rows": [
            {
                "date": _iso(r["tx_date"]),
                "channel": CHANNEL_LABEL.get(r["channel"], r["channel"]),
                "entries": int(r["entries"]),
                "savings": _to_float(r["savings_total"]),
                "shares": _to_float(r["shares_total"]),
                "total": _to_float(r["total_amount"]),
            }
            for r in rows
        ],
    }


# ---------- Notifications ----------
@router.get("/notifications")
def list_finance_notifications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)
    rows = (
        db.execute(
            text(
                """
            SELECT notification_id, event_code, notification_type, title, message,
                   target_path, read_at, created_at
            FROM notifications
            WHERE user_id = :uid
            ORDER BY created_at DESC
            LIMIT 100
            """
            ),
            {"uid": current_user.user_id},
        )
        .mappings()
        .all()
    )

    return {
        "items": [
            {
                "id": int(r["notification_id"]),
                "event_code": r["event_code"],
                "notification_type": r["notification_type"],
                "title": r["title"],
                "body": r["message"],
                "target_path": r["target_path"],
                "read": r["read_at"] is not None,
                "created_at": _iso(r["created_at"]),
            }
            for r in rows
        ]
    }


@router.post("/notifications/{notification_id}/read")
def mark_finance_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)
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
    return {"ok": True}


@router.post("/notifications/read-all")
def mark_all_finance_notifications_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)
    db.execute(
        text(
            "UPDATE notifications SET read_at = COALESCE(read_at, NOW(3)) WHERE user_id = :uid"
        ),
        {"uid": current_user.user_id},
    )
    db.commit()
    return {"ok": True}


# ---------- Dividends (Maker-Checker with Admin) ----------
@router.get("/dividends")
def list_finance_dividends(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)

    totals_row = (
        db.execute(
            text(
                """
                SELECT
                    COALESCE(SUM(CASE WHEN sp.account_type = 'SHARE_CAPITAL' THEN v.current_balance ELSE 0 END), 0) AS total_shares,
                    COALESCE(SUM(CASE WHEN sp.account_type = 'NORMAL_SAVINGS' THEN v.current_balance ELSE 0 END), 0) AS total_savings
                FROM member_accounts ma
                JOIN savings_products sp ON sp.savings_product_id = ma.savings_product_id
                LEFT JOIN v_member_account_balances v ON v.member_account_id = ma.member_account_id
                WHERE ma.status IN ('ACTIVE', 'FROZEN')
                """
            )
        )
        .mappings()
        .first()
    )

    runs = (
        db.execute(
            text(
                """
                SELECT
                    dr.dividend_run_id,
                    dr.run_name,
                    dr.financial_year,
                    dr.account_type,
                    dr.rate_percent,
                    dr.status,
                    dr.created_at,
                    u_app.display_name AS approved_by,
                    u_post.display_name AS posted_by,
                    COUNT(da.dividend_allocation_id) AS member_count,
                    COALESCE(SUM(da.allocated_amount), 0) AS total_allocated
                FROM dividend_runs dr
                LEFT JOIN dividend_allocations da ON da.dividend_run_id = dr.dividend_run_id
                LEFT JOIN users u_app ON u_app.user_id = dr.approved_by_user_id
                LEFT JOIN users u_post ON u_post.user_id = dr.posted_by_user_id
                GROUP BY
                    dr.dividend_run_id, dr.run_name, dr.financial_year,
                    dr.account_type, dr.rate_percent, dr.status,
                    dr.created_at, u_app.display_name, u_post.display_name
                ORDER BY dr.financial_year DESC, dr.dividend_run_id DESC
                """
            )
        )
        .mappings()
        .all()
    )

    type_labels = {
        "SHARE_CAPITAL": "Share Capital (Dividend)",
        "NORMAL_SAVINGS": "Normal Savings (Interest)",
        "FIXED_DEPOSIT": "Fixed Deposit",
        "WELFARE": "Welfare",
        "OTHER": "Other",
    }

    return {
        "base": {
            "total_shares_value": round(_to_float(totals_row["total_shares"]), 2)
            if totals_row
            else 0.0,
            "total_savings_value": round(_to_float(totals_row["total_savings"]), 2)
            if totals_row
            else 0.0,
        },
        "runs": [
            {
                "dividend_run_id": int(r["dividend_run_id"]),
                "run_name": r["run_name"],
                "financial_year": int(r["financial_year"]),
                "account_type": r["account_type"],
                "account_type_label": type_labels.get(
                    r["account_type"], r["account_type"]
                ),
                "rate_percent": _to_float(r["rate_percent"]),
                "status": r["status"],
                "member_count": int(r["member_count"] or 0),
                "total_allocated": round(_to_float(r["total_allocated"]), 2),
                "approved_by": r["approved_by"] or None,
                "posted_by": r["posted_by"] or None,
                "created_at": _iso(r["created_at"]),
            }
            for r in runs
        ],
    }


@router.get("/dividends/{run_id}/allocations")
def get_dividend_run_allocations(
    run_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)
    rows = (
        db.execute(
            text(
                """
                SELECT
                    da.dividend_allocation_id,
                    da.member_account_id,
                    da.eligible_balance,
                    da.allocated_amount,
                    da.financial_transaction_id,
                    ma.account_number,
                    m.member_number,
                    m.first_name,
                    m.middle_name,
                    m.last_name,
                    ft.transaction_number
                FROM dividend_allocations da
                JOIN member_accounts ma ON ma.member_account_id = da.member_account_id
                JOIN members m ON m.member_id = ma.member_id
                LEFT JOIN financial_transactions ft
                  ON ft.financial_transaction_id = da.financial_transaction_id
                WHERE da.dividend_run_id = :rid
                ORDER BY da.allocated_amount DESC, m.member_number ASC
                """
            ),
            {"rid": run_id},
        )
        .mappings()
        .all()
    )
    return {
        "items": [
            {
                "allocation_id": int(r["dividend_allocation_id"]),
                "member_number": r["member_number"],
                "member_name": _full_name(
                    r["first_name"], r["middle_name"], r["last_name"]
                ),
                "account_number": r["account_number"],
                "eligible_balance": round(_to_float(r["eligible_balance"]), 2),
                "allocated_amount": round(_to_float(r["allocated_amount"]), 2),
                "transaction_number": r["transaction_number"] or None,
            }
            for r in rows
        ]
    }


@router.post("/dividends")
def create_dividend_run(
    payload: DividendRunCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)

    acct_type = payload.account_type.strip().upper()
    if acct_type not in {"SHARE_CAPITAL", "NORMAL_SAVINGS"}:
        raise HTTPException(
            status_code=400,
            detail="account_type must be SHARE_CAPITAL or NORMAL_SAVINGS.",
        )

    rate_dec = Decimal(str(payload.rate_percent))
    eligible_rows = (
        db.execute(
            text(
                """
                SELECT
                    ma.member_account_id,
                    COALESCE(v.current_balance, 0) AS eligible_balance
                FROM member_accounts ma
                JOIN savings_products sp ON sp.savings_product_id = ma.savings_product_id
                LEFT JOIN v_member_account_balances v
                  ON v.member_account_id = ma.member_account_id
                WHERE ma.status IN ('ACTIVE', 'FROZEN')
                  AND sp.account_type = :atype
                  AND COALESCE(v.current_balance, 0) > 0
                """
            ),
            {"atype": acct_type},
        )
        .mappings()
        .all()
    )

    if not eligible_rows:
        raise HTTPException(
            status_code=400,
            detail=f"No active {acct_type.replace('_', ' ').title()} accounts with a positive balance were found.",
        )

    run_status = "REVIEW" if payload.submit_immediately else "DRAFT"

    try:
        res = db.execute(
            text(
                """
                INSERT INTO dividend_runs (
                    run_name, financial_year, account_type, rate_percent, status
                ) VALUES (
                    :name, :fy, :atype, :rate, :st
                )
                """
            ),
            {
                "name": payload.run_name.strip(),
                "fy": payload.financial_year,
                "atype": acct_type,
                "rate": rate_dec,
                "st": run_status,
            },
        )
        run_id = int(res.lastrowid)

        total_allocated = Decimal("0.00")
        member_count = 0
        for row in eligible_rows:
            elig = _to_dec(row["eligible_balance"])
            alloc = (elig * rate_dec / Decimal("100")).quantize(Decimal("0.01"))
            if alloc <= 0:
                continue
            db.execute(
                text(
                    """
                    INSERT INTO dividend_allocations (
                        dividend_run_id, member_account_id, eligible_balance, allocated_amount
                    ) VALUES (
                        :rid, :maid, :elig, :alloc
                    )
                    """
                ),
                {
                    "rid": run_id,
                    "maid": int(row["member_account_id"]),
                    "elig": elig,
                    "alloc": alloc,
                },
            )
            total_allocated += alloc
            member_count += 1

        _log_audit(
            db,
            current_user.user_id,
            "FINANCE_DIVIDEND_RUN_CREATED",
            "dividend_runs",
            run_id,
            {
                "run_name": payload.run_name.strip(),
                "financial_year": payload.financial_year,
                "account_type": acct_type,
                "rate_percent": float(rate_dec),
                "status": run_status,
                "member_count": member_count,
                "total_allocated": float(total_allocated),
            },
        )

        if payload.submit_immediately:
            notify_role(
                db,
                "ADMINISTRATOR",
                event_code="DIVIDEND_RUN_SUBMITTED",
                title=f"Dividend Run Awaiting Approval: {payload.run_name.strip()}",
                message=(
                    f"{current_user.display_name} submitted {payload.run_name.strip()} "
                    f"({float(rate_dec):.2f}%, FY {payload.financial_year}) for {member_count} "
                    f"members totalling KSh {float(total_allocated):,.2f}."
                ),
                target_path="/admin/savings/dividends",
                entity_type="dividend_runs",
                entity_id=run_id,
                notification_type="PENDING",
            )

        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"A dividend run already exists for FY {payload.financial_year} ({acct_type.replace('_', ' ').title()}).",
        )

    return {
        "dividend_run_id": run_id,
        "status": run_status,
        "member_count": member_count,
        "total_allocated": float(total_allocated),
    }


@router.post("/dividends/{run_id}/submit")
def submit_dividend_run_for_review(
    run_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)

    run_row = (
        db.execute(
            text(
                """
                SELECT
                    dr.dividend_run_id, dr.run_name, dr.financial_year, dr.rate_percent, dr.status,
                    COUNT(da.dividend_allocation_id) AS member_count,
                    COALESCE(SUM(da.allocated_amount), 0) AS total_allocated
                FROM dividend_runs dr
                LEFT JOIN dividend_allocations da ON da.dividend_run_id = dr.dividend_run_id
                WHERE dr.dividend_run_id = :rid
                GROUP BY dr.dividend_run_id, dr.run_name, dr.financial_year, dr.rate_percent, dr.status
                """
            ),
            {"rid": run_id},
        )
        .mappings()
        .first()
    )
    if not run_row:
        raise HTTPException(status_code=404, detail="Dividend run not found.")
    if run_row["status"] != "DRAFT":
        raise HTTPException(
            status_code=409,
            detail=f"Only DRAFT dividend runs can be submitted (current status: {run_row['status']}).",
        )

    db.execute(
        text("UPDATE dividend_runs SET status = 'REVIEW' WHERE dividend_run_id = :rid"),
        {"rid": run_id},
    )

    notify_role(
        db,
        "ADMINISTRATOR",
        event_code="DIVIDEND_RUN_SUBMITTED",
        title=f"Dividend Run Awaiting Approval: {run_row['run_name']}",
        message=(
            f"{current_user.display_name} submitted {run_row['run_name']} "
            f"({float(run_row['rate_percent']):.2f}%, FY {run_row['financial_year']}) for "
            f"{int(run_row['member_count'] or 0)} members totalling KSh {float(run_row['total_allocated'] or 0):,.2f}."
        ),
        target_path="/admin/savings/dividends",
        entity_type="dividend_runs",
        entity_id=run_id,
        notification_type="PENDING",
    )

    _log_audit(
        db,
        current_user.user_id,
        "FINANCE_DIVIDEND_RUN_SUBMITTED",
        "dividend_runs",
        run_id,
        {"status": "REVIEW"},
    )
    db.commit()
    return {"dividend_run_id": run_id, "status": "REVIEW"}


@router.post("/dividends/{run_id}/post")
def post_approved_dividend_run(
    run_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)

    run_row = (
        db.execute(
            text(
                """
                SELECT dividend_run_id, run_name, financial_year, account_type, rate_percent, status
                FROM dividend_runs
                WHERE dividend_run_id = :rid
                """
            ),
            {"rid": run_id},
        )
        .mappings()
        .first()
    )
    if not run_row:
        raise HTTPException(status_code=404, detail="Dividend run not found.")
    if run_row["status"] != "APPROVED":
        raise HTTPException(
            status_code=409,
            detail=f"Only APPROVED dividend runs can be posted (current status: {run_row['status']}).",
        )

    allocs = (
        db.execute(
            text(
                """
                SELECT
                    da.dividend_allocation_id,
                    da.member_account_id,
                    da.allocated_amount,
                    ma.member_id,
                    ma.account_number
                FROM dividend_allocations da
                JOIN member_accounts ma ON ma.member_account_id = da.member_account_id
                WHERE da.dividend_run_id = :rid
                  AND da.financial_transaction_id IS NULL
                  AND da.allocated_amount > 0
                """
            ),
            {"rid": run_id},
        )
        .mappings()
        .all()
    )
    if not allocs:
        raise HTTPException(
            status_code=400,
            detail="No unposted allocations remain in this dividend run.",
        )

    is_shares = run_row["account_type"] == "SHARE_CAPITAL"
    debit_gl_id = _resolve_gl_by_type_and_hint(
        db,
        "EXPENSE",
        ["DIVIDEND", "INTEREST", "DISTRIBUTION"],
    )
    credit_gl_id = _resolve_gl_by_type_and_hint(
        db,
        "EQUITY" if is_shares else "LIABILITY",
        ["SHARE", "CAPITAL"] if is_shares else ["SAVINGS", "DEPOSIT", "MEMBER"],
    )

    now_eat = datetime.now(EAT).replace(tzinfo=None)
    total_posted = Decimal("0.00")
    posted_count = 0

    for a in allocs:
        amt = _to_dec(a["allocated_amount"])
        if amt <= 0:
            continue
        tx_number = _generate_tx_number(db, "DIV")
        res = db.execute(
            text(
                """
                INSERT INTO financial_transactions (
                    transaction_number, transaction_type, member_id, transaction_date,
                    amount, currency, channel, external_reference, status, description,
                    created_by_user_id, posted_by_user_id, posted_at
                ) VALUES (
                    :tnum, 'DIVIDEND', :mid, :tdt,
                    :amt, 'KES', 'INTERNAL', :eref, 'POSTED', :desc,
                    :uid, :uid, NOW(3)
                )
                """
            ),
            {
                "tnum": tx_number,
                "mid": int(a["member_id"]),
                "tdt": now_eat,
                "amt": amt,
                "eref": f"DIV-{run_id}-{a['dividend_allocation_id']}",
                "desc": f"{run_row['run_name']} (FY {run_row['financial_year']}, {float(run_row['rate_percent']):.2f}%)"[
                    :500
                ],
                "uid": current_user.user_id,
            },
        )
        tx_id = int(res.lastrowid)

        db.execute(
            text(
                """
                INSERT INTO member_account_entries (
                    financial_transaction_id, member_account_id, entry_type, direction, amount
                ) VALUES (:tx_id, :maid, 'DIVIDEND', 'CREDIT', :amt)
                """
            ),
            {
                "tx_id": tx_id,
                "maid": int(a["member_account_id"]),
                "amt": amt,
            },
        )

        db.execute(
            text(
                """
                UPDATE dividend_allocations
                SET financial_transaction_id = :tx_id
                WHERE dividend_allocation_id = :aid
                """
            ),
            {"tx_id": tx_id, "aid": int(a["dividend_allocation_id"])},
        )

        _create_balanced_journal(
            db,
            tx_id=tx_id,
            entry_date=now_eat.date(),
            description=f"Dividend payout {tx_number} — {run_row['run_name']}",
            user_id=current_user.user_id,
            lines=[
                {
                    "gl_account_id": debit_gl_id,
                    "debit": amt,
                    "credit": 0,
                    "description": f"{run_row['run_name']} distribution",
                },
                {
                    "gl_account_id": credit_gl_id,
                    "member_account_id": int(a["member_account_id"]),
                    "debit": 0,
                    "credit": amt,
                    "description": f"Dividend credited to {a['account_number']}",
                },
            ],
        )

        _notify_member(
            db,
            int(a["member_id"]),
            "DIVIDEND_POSTED",
            f"Dividend Credited: {run_row['run_name']}",
            f"KSh {float(amt):,.2f} ({float(run_row['rate_percent']):.2f}%) has been credited to {a['account_number']} for FY {run_row['financial_year']}.",
            "/member/savings",
            "financial_transactions",
            tx_id,
        )
        total_posted += amt
        posted_count += 1

    db.execute(
        text(
            """
            UPDATE dividend_runs
            SET status = 'POSTED', posted_by_user_id = :uid
            WHERE dividend_run_id = :rid
            """
        ),
        {"uid": current_user.user_id, "rid": run_id},
    )

    notify_role(
        db,
        "ADMINISTRATOR",
        event_code="DIVIDEND_RUN_POSTED",
        title=f"Dividend Run Posted: {run_row['run_name']}",
        message=(
            f"{current_user.display_name} posted {run_row['run_name']} "
            f"for {posted_count} members totalling KSh {float(total_posted):,.2f}."
        ),
        target_path="/admin/savings/dividends",
        entity_type="dividend_runs",
        entity_id=run_id,
        notification_type="SUCCESS",
    )

    _log_audit(
        db,
        current_user.user_id,
        "FINANCE_DIVIDEND_RUN_POSTED",
        "dividend_runs",
        run_id,
        {
            "run_name": run_row["run_name"],
            "posted_count": posted_count,
            "total_posted": float(total_posted),
        },
    )
    db.commit()

    return {
        "dividend_run_id": run_id,
        "status": "POSTED",
        "posted_count": posted_count,
        "total_posted": float(total_posted),
    }



# ---------- Loan Disbursement Helpers & Endpoints ----------
DISBURSEMENT_METHOD_MAP = {
    "CHEQUE": ("CHEQUE", "CHEQUE"),
    "Cheque": ("CHEQUE", "CHEQUE"),
    "BANK_TRANSFER": ("BANK_TRANSFER", "BANK_TRANSFER"),
    "Bank Transfer": ("BANK_TRANSFER", "BANK_TRANSFER"),
    "KCB Bank Transfer": ("BANK_TRANSFER", "BANK_TRANSFER"),
    "Bank EFT": ("BANK_TRANSFER", "BANK_TRANSFER"),
    "MPESA": ("MPESA", "MPESA_PAYBILL"),
    "M-Pesa": ("MPESA", "MPESA_PAYBILL"),
    "M-Pesa Paybill": ("MPESA", "MPESA_PAYBILL"),
    "M-Pesa B2C": ("MPESA", "MPESA_PAYBILL"),
    "OTHER": ("OTHER", "OTHER"),
    "Other": ("OTHER", "OTHER"),
}

DISBURSEMENT_METHOD_LABEL = {
    "CHEQUE": "Cheque",
    "BANK_TRANSFER": "Bank Transfer",
    "MPESA": "M-Pesa",
    "OTHER": "Other",
}


def _normalize_disbursement_method(raw: str) -> tuple[str, str]:
    cleaned = (raw or "").strip()
    if cleaned in DISBURSEMENT_METHOD_MAP:
        return DISBURSEMENT_METHOD_MAP[cleaned]
    upper = cleaned.upper().replace(" ", "_").replace("-", "_")
    if upper in ("CHEQUE", "CHECK"):
        return ("CHEQUE", "CHEQUE")
    if "BANK" in upper or "EFT" in upper or "RTGS" in upper:
        return ("BANK_TRANSFER", "BANK_TRANSFER")
    if "MPESA" in upper or "M_PESA" in upper:
        return ("MPESA", "MPESA_PAYBILL")
    return ("OTHER", "OTHER")


def _add_months(d: date, months: int) -> date:
    month_idx = d.month - 1 + months
    year = d.year + month_idx // 12
    month = month_idx % 12 + 1
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, min(d.day, last_day))


def _default_first_due_date(disbursed_date: date, frequency: str) -> date:
    freq = (frequency or "MONTHLY").upper()
    if freq == "DAILY":
        return disbursed_date + timedelta(days=1)
    if freq == "WEEKLY":
        return disbursed_date + timedelta(days=7)
    return _add_months(disbursed_date, 1)


def _due_date_for_installment(first_due: date, frequency: str, index_zero: int) -> date:
    freq = (frequency or "MONTHLY").upper()
    if freq == "DAILY":
        return first_due + timedelta(days=index_zero)
    if freq == "WEEKLY":
        return first_due + timedelta(days=7 * index_zero)
    return _add_months(first_due, index_zero)


def _installment_count_and_periods_per_year(term_months: int, frequency: str) -> tuple[int, int]:
    term = max(1, int(term_months))
    freq = (frequency or "MONTHLY").upper()
    if freq == "DAILY":
        return term * 30, 360
    if freq == "WEEKLY":
        return max(1, term * 4), 48
    return term, 12


def _q2(val: Decimal) -> Decimal:
    return val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _build_installment_schedule(
    principal: Decimal,
    annual_rate_pct: Decimal,
    interest_method: str,
    term_months: int,
    frequency: str,
    first_due: date,
) -> list[dict]:
    """
    Generate exact, cent-balanced loan_installments rows matching schema.sql.
    annual_rate_pct is in percentage points (e.g. 1.00000 means 1% per year).
    """
    n, periods_per_year = _installment_count_and_periods_per_year(term_months, frequency)
    method = (interest_method or "FLAT").upper()
    principal = _q2(principal)
    annual_rate_dec = Decimal(str(annual_rate_pct or 0)) / Decimal("100")

    schedule: list[dict] = []

    if method == "REDUCING_BALANCE" and annual_rate_dec > 0:
        periodic_rate = float(annual_rate_dec) / float(periods_per_year)
        p_float = float(principal)
        factor = (1.0 + periodic_rate) ** n
        pmt = p_float * (periodic_rate * factor) / (factor - 1.0)
        pmt_dec = _q2(Decimal(str(pmt)))
        remaining = principal

        for i in range(n):
            due_dt = _due_date_for_installment(first_due, frequency, i)
            interest_due = _q2(remaining * Decimal(str(periodic_rate)))
            if i == n - 1:
                principal_due = remaining
            else:
                principal_due = _q2(pmt_dec - interest_due)
                if principal_due < Decimal("0.00"):
                    principal_due = Decimal("0.00")
                if principal_due > remaining:
                    principal_due = remaining
            remaining = _q2(remaining - principal_due)
            schedule.append(
                {
                    "installment_number": i + 1,
                    "due_date": due_dt,
                    "principal_due": principal_due,
                    "interest_due": interest_due,
                    "fees_due": Decimal("0.00"),
                }
            )
    else:
        total_interest = _q2(
            principal * annual_rate_dec * (Decimal(str(term_months)) / Decimal("12"))
        )
        base_principal = _q2(principal / Decimal(n))
        base_interest = _q2(total_interest / Decimal(n))
        principal_acc = Decimal("0.00")
        interest_acc = Decimal("0.00")

        for i in range(n):
            due_dt = _due_date_for_installment(first_due, frequency, i)
            if i == n - 1:
                p_due = _q2(principal - principal_acc)
                i_due = _q2(total_interest - interest_acc)
            else:
                p_due = base_principal
                i_due = base_interest
                principal_acc += p_due
                interest_acc += i_due
            schedule.append(
                {
                    "installment_number": i + 1,
                    "due_date": due_dt,
                    "principal_due": max(Decimal("0.00"), p_due),
                    "interest_due": max(Decimal("0.00"), i_due),
                    "fees_due": Decimal("0.00"),
                }
            )

    return schedule


@router.get("/disbursements/pending")
def list_loan_disbursements(
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)

    params: dict = {}
    pending_filter = ""
    history_filter = ""
    if search and search.strip():
        s = f"%{search.strip()}%"
        params["s"] = s
        pending_filter = """
            AND (
                l.loan_number LIKE :s
                OR la.application_number LIKE :s
                OR m.member_number LIKE :s
                OR m.first_name LIKE :s
                OR m.last_name LIKE :s
                OR lp.product_name LIKE :s
            )
        """
        history_filter = """
            AND (
                l.loan_number LIKE :s
                OR ft.transaction_number LIKE :s
                OR ld.cheque_or_transfer_reference LIKE :s
                OR m.member_number LIKE :s
                OR m.first_name LIKE :s
                OR m.last_name LIKE :s
            )
        """

    pending_rows = (
        db.execute(
            text(
                f"""
                SELECT l.loan_id, l.loan_number, l.loan_application_id,
                       la.application_number, l.member_id,
                       m.member_number, m.first_name, m.middle_name, m.last_name,
                       m.phone_e164, m.email,
                       lp.product_code, lp.product_name,
                       lpv.version_number,
                       l.principal_approved, l.annual_interest_rate_snapshot,
                       l.interest_method_snapshot, l.term_months,
                       l.repayment_frequency, l.status, l.approved_at
                FROM loans l
                JOIN loan_applications la ON la.loan_application_id = l.loan_application_id
                JOIN members m ON m.member_id = l.member_id
                JOIN loan_product_versions lpv ON lpv.loan_product_version_id = l.loan_product_version_id
                JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
                LEFT JOIN loan_disbursements ld ON ld.loan_id = l.loan_id
                WHERE l.status = 'APPROVED' AND ld.loan_disbursement_id IS NULL
                {pending_filter}
                ORDER BY l.approved_at ASC, l.loan_id ASC
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    today_eat = datetime.now(EAT).date()
    pending_loans = []
    pending_total = Decimal("0.00")

    for r in pending_rows:
        principal = _to_dec(r["principal_approved"])
        pending_total += principal
        default_fdd = _default_first_due_date(today_eat, r["repayment_frequency"])
        sched = _build_installment_schedule(
            principal=principal,
            annual_rate_pct=_to_dec(r["annual_interest_rate_snapshot"]),
            interest_method=r["interest_method_snapshot"],
            term_months=int(r["term_months"]),
            frequency=r["repayment_frequency"],
            first_due=default_fdd,
        )
        total_interest = sum((item["interest_due"] for item in sched), Decimal("0.00"))
        sample_inst = (
            sched[0]["principal_due"] + sched[0]["interest_due"] if sched else Decimal("0.00")
        )
        pending_loans.append(
            {
                "loan_id": int(r["loan_id"]),
                "loan_number": r["loan_number"],
                "application_number": r["application_number"],
                "member_id": int(r["member_id"]),
                "member_number": r["member_number"],
                "member_name": _full_name(r["first_name"], r["middle_name"], r["last_name"]),
                "phone_e164": r["phone_e164"],
                "email": r["email"],
                "product_code": r["product_code"],
                "product_name": r["product_name"],
                "version_number": int(r["version_number"]),
                "principal_approved": float(principal),
                "annual_interest_rate": float(r["annual_interest_rate_snapshot"] or 0),
                "interest_method": r["interest_method_snapshot"],
                "term_months": int(r["term_months"]),
                "repayment_frequency": r["repayment_frequency"],
                "status": r["status"],
                "approved_at": _iso(r["approved_at"]),
                "default_first_due_date": default_fdd.isoformat(),
                "installment_count_preview": len(sched),
                "estimated_total_interest": float(total_interest),
                "estimated_total_repayable": float(principal + total_interest),
                "estimated_installment_amount": float(sample_inst),
            }
        )

    history_rows = (
        db.execute(
            text(
                f"""
                SELECT ld.loan_disbursement_id, ld.loan_id, l.loan_number,
                       ft.transaction_number, ft.amount, ft.channel, ft.status AS tx_status,
                       ld.disbursement_method, ld.cheque_or_transfer_reference,
                       ld.disbursed_at,
                       m.member_number, m.first_name, m.middle_name, m.last_name,
                       lp.product_name,
                       l.repayment_frequency, l.term_months, l.first_due_date, l.status AS loan_status,
                       u.display_name AS recorded_by_name,
                       (SELECT COUNT(*) FROM loan_installments li WHERE li.loan_id = l.loan_id) AS installments_count
                FROM loan_disbursements ld
                JOIN loans l ON l.loan_id = ld.loan_id
                JOIN financial_transactions ft ON ft.financial_transaction_id = ld.financial_transaction_id
                JOIN members m ON m.member_id = l.member_id
                JOIN loan_product_versions lpv ON lpv.loan_product_version_id = l.loan_product_version_id
                JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
                JOIN users u ON u.user_id = ld.recorded_by_user_id
                WHERE 1=1
                {history_filter}
                ORDER BY ld.disbursed_at DESC, ld.loan_disbursement_id DESC
                LIMIT 100
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    disbursements = []
    disbursed_total = Decimal("0.00")
    for h in history_rows:
        amt = _to_dec(h["amount"])
        disbursed_total += amt
        disbursements.append(
            {
                "loan_disbursement_id": int(h["loan_disbursement_id"]),
                "loan_id": int(h["loan_id"]),
                "loan_number": h["loan_number"],
                "transaction_number": h["transaction_number"],
                "member_number": h["member_number"],
                "member_name": _full_name(h["first_name"], h["middle_name"], h["last_name"]),
                "product_name": h["product_name"],
                "amount": float(amt),
                "disbursement_method": h["disbursement_method"],
                "disbursement_method_label": DISBURSEMENT_METHOD_LABEL.get(
                    h["disbursement_method"], h["disbursement_method"]
                ),
                "reference": h["cheque_or_transfer_reference"],
                "disbursed_at": _iso(h["disbursed_at"]),
                "first_due_date": h["first_due_date"].isoformat() if h["first_due_date"] else None,
                "repayment_frequency": h["repayment_frequency"],
                "term_months": int(h["term_months"]),
                "loan_status": h["loan_status"],
                "installments_count": int(h["installments_count"] or 0),
                "recorded_by_name": h["recorded_by_name"],
            }
        )

    return {
        "summary": {
            "pending_count": len(pending_loans),
            "pending_amount": float(pending_total),
            "disbursed_count": len(disbursements),
            "disbursed_amount": float(disbursed_total),
        },
        "pending_loans": pending_loans,
        "disbursements": disbursements,
    }


@router.post("/disbursements")
def disburse_loan(
    payload: LoanDisbursementRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)

    loan = (
        db.execute(
            text(
                """
                SELECT l.loan_id, l.loan_number, l.loan_application_id,
                       l.member_id, l.principal_approved,
                       l.annual_interest_rate_snapshot, l.interest_method_snapshot,
                       l.term_months, l.repayment_frequency, l.status,
                       m.member_number, m.first_name, m.middle_name, m.last_name,
                       lp.product_name
                FROM loans l
                JOIN members m ON m.member_id = l.member_id
                JOIN loan_product_versions lpv ON lpv.loan_product_version_id = l.loan_product_version_id
                JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
                WHERE l.loan_id = :lid
                LIMIT 1
                """
            ),
            {"lid": payload.loan_id},
        )
        .mappings()
        .first()
    )
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found.")
    if loan["status"] != "APPROVED":
        raise HTTPException(
            status_code=400,
            detail=f"Only APPROVED loans can be disbursed (current status: {loan['status']}).",
        )

    existing_dsb = db.execute(
        text("SELECT loan_disbursement_id FROM loan_disbursements WHERE loan_id = :lid LIMIT 1"),
        {"lid": payload.loan_id},
    ).scalar()
    if existing_dsb:
        raise HTTPException(
            status_code=409,
            detail="This loan has already been disbursed.",
        )

    method_enum, channel_enum = _normalize_disbursement_method(payload.disbursement_method)
    ref = payload.reference.strip()
    if not ref:
        raise HTTPException(status_code=400, detail="Cheque or transfer reference is required.")

    disbursed_dt = _parse_tx_datetime(payload.disbursed_at)
    if payload.first_due_date and payload.first_due_date.strip():
        try:
            first_due = date.fromisoformat(payload.first_due_date.strip()[:10])
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail="first_due_date must be a valid YYYY-MM-DD date.",
            )
    else:
        first_due = _default_first_due_date(disbursed_dt.date(), loan["repayment_frequency"])

    if first_due < disbursed_dt.date():
        raise HTTPException(
            status_code=400,
            detail="First due date cannot be earlier than the disbursement date.",
        )

    amt = _q2(_to_dec(loan["principal_approved"]))
    tx_number = _generate_tx_number(db, "DSB")
    bca_id, cash_gl_id = _resolve_cash_account(db, channel_enum)
    loan_gl_id = _resolve_gl_by_type_and_hint(
        db, "ASSET", ["LOAN", "RECEIVABLE", "PORTFOLIO"]
    )
    member_name = _full_name(loan["first_name"], loan["middle_name"], loan["last_name"])

    schedule = _build_installment_schedule(
        principal=amt,
        annual_rate_pct=_to_dec(loan["annual_interest_rate_snapshot"]),
        interest_method=loan["interest_method_snapshot"],
        term_months=int(loan["term_months"]),
        frequency=loan["repayment_frequency"],
        first_due=first_due,
    )

    try:
        tx_res = db.execute(
            text(
                """
                INSERT INTO financial_transactions (
                    transaction_number, transaction_type, member_id, loan_id, transaction_date,
                    amount, currency, channel, external_reference, status, description,
                    created_by_user_id, posted_by_user_id, posted_at
                ) VALUES (
                    :tnum, 'LOAN_DISBURSEMENT', :mid, :lid, :tdt,
                    :amt, 'KES', :chan, :eref, 'POSTED', :desc,
                    :uid, :uid, NOW(3)
                )
                """
            ),
            {
                "tnum": tx_number,
                "mid": loan["member_id"],
                "lid": loan["loan_id"],
                "tdt": disbursed_dt,
                "amt": amt,
                "chan": channel_enum,
                "eref": ref,
                "desc": (
                    payload.description
                    or f"Loan disbursement ({DISBURSEMENT_METHOD_LABEL[method_enum]}) — {loan['loan_number']}"
                )[:500],
                "uid": current_user.user_id,
            },
        )
        tx_id = int(tx_res.lastrowid)

        dsb_res = db.execute(
            text(
                """
                INSERT INTO loan_disbursements (
                    loan_id, financial_transaction_id, disbursement_method,
                    cheque_or_transfer_reference, disbursed_at, recorded_by_user_id
                ) VALUES (
                    :lid, :tx_id, :method, :ref, :dt, :uid
                )
                """
            ),
            {
                "lid": loan["loan_id"],
                "tx_id": tx_id,
                "method": method_enum,
                "ref": ref,
                "dt": disbursed_dt,
                "uid": current_user.user_id,
            },
        )
        dsb_id = int(dsb_res.lastrowid)

        # Balanced double-entry journal: DR Loans Receivable / CR Bank or M-Pesa/Cash
        je_number = _create_balanced_journal(
            db=db,
            tx_id=tx_id,
            entry_date=disbursed_dt.date(),
            description=f"Loan disbursement {loan['loan_number']} to {member_name} via {DISBURSEMENT_METHOD_LABEL[method_enum]} ({ref})",
            user_id=current_user.user_id,
            lines=[
                {
                    "gl_account_id": loan_gl_id,
                    "debit": amt,
                    "credit": 0,
                    "description": f"Loans Receivable — {loan['loan_number']}",
                },
                {
                    "gl_account_id": cash_gl_id,
                    "bank_cash_account_id": bca_id,
                    "debit": 0,
                    "credit": amt,
                    "description": f"Disbursed via {DISBURSEMENT_METHOD_LABEL[method_enum]} ({ref})",
                },
            ],
        )

        # Remove any stray draft installments (defensive) then insert full schedule
        db.execute(
            text("DELETE FROM loan_installments WHERE loan_id = :lid"),
            {"lid": loan["loan_id"]},
        )
        for inst in schedule:
            db.execute(
                text(
                    """
                    INSERT INTO loan_installments (
                        loan_id, installment_number, due_date,
                        principal_due, interest_due, fees_due, status
                    ) VALUES (
                        :lid, :inum, :ddt, :pdue, :idue, :fdue, 'SCHEDULED'
                    )
                    """
                ),
                {
                    "lid": loan["loan_id"],
                    "inum": inst["installment_number"],
                    "ddt": inst["due_date"],
                    "pdue": inst["principal_due"],
                    "idue": inst["interest_due"],
                    "fdue": inst["fees_due"],
                },
            )

        # Activate loan and set first_due_date
        db.execute(
            text(
                """
                UPDATE loans
                SET status = 'ACTIVE', first_due_date = :fdd
                WHERE loan_id = :lid
                """
            ),
            {"fdd": first_due, "lid": loan["loan_id"]},
        )

        db.execute(
            text(
                """
                INSERT INTO loan_status_history (
                    loan_id, from_status, to_status, reason, changed_by_user_id
                ) VALUES (
                    :lid, 'APPROVED', 'ACTIVE', :reason, :uid
                )
                """
            ),
            {
                "lid": loan["loan_id"],
                "reason": f"Disbursed via {DISBURSEMENT_METHOD_LABEL[method_enum]} (Ref: {ref}). Generated {len(schedule)} installments.",
                "uid": current_user.user_id,
            },
        )

        total_principal = sum((i["principal_due"] for i in schedule), Decimal("0.00"))
        total_interest = sum((i["interest_due"] for i in schedule), Decimal("0.00"))

        _log_audit(
            db,
            current_user.user_id,
            "FINANCE_LOAN_DISBURSED",
            "loan_disbursements",
            dsb_id,
            {
                "loan_id": int(loan["loan_id"]),
                "loan_number": loan["loan_number"],
                "transaction_number": tx_number,
                "journal_number": je_number,
                "amount": float(amt),
                "disbursement_method": method_enum,
                "reference": ref,
                "first_due_date": first_due.isoformat(),
                "installments_created": len(schedule),
            },
            payload.description,
        )

        _notify_member(
            db,
            int(loan["member_id"]),
            "LOAN_DISBURSED",
            f"Loan Disbursed: {loan['loan_number']}",
            (
                f"Your {loan['product_name']} of KSh {float(amt):,.2f} has been disbursed via "
                f"{DISBURSEMENT_METHOD_LABEL[method_enum]} (Ref: {ref}). "
                f"Your first repayment is due on {first_due.strftime('%d %b %Y')}."
            ),
            "/member/loans/active",
            "loans",
            int(loan["loan_id"]),
        )

        notify_role(
            db,
            "ADMINISTRATOR",
            event_code="LOAN_DISBURSED",
            title=f"Loan Disbursed ({loan['loan_number']})",
            message=(
                f"{current_user.display_name} disbursed KSh {float(amt):,.2f} to {member_name} "
                f"({loan['member_number']}) via {DISBURSEMENT_METHOD_LABEL[method_enum]} (Ref: {ref})."
            ),
            target_path="/admin/loans/active",
            entity_type="loans",
            entity_id=int(loan["loan_id"]),
            notification_type="SUCCESS",
        )

        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"Duplicate reference or database conflict while disbursing loan: {str(exc.orig)}",
        )
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Failed to disburse loan: {str(exc)}",
        )

    sample_amount = (
        float(schedule[0]["principal_due"] + schedule[0]["interest_due"])
        if schedule
        else 0.0
    )

    return {
        "loan_disbursement_id": dsb_id,
        "loan_id": int(loan["loan_id"]),
        "loan_number": loan["loan_number"],
        "transaction_number": tx_number,
        "journal_number": je_number,
        "member_name": member_name,
        "member_number": loan["member_number"],
        "product_name": loan["product_name"],
        "amount": float(amt),
        "disbursement_method": method_enum,
        "disbursement_method_label": DISBURSEMENT_METHOD_LABEL[method_enum],
        "reference": ref,
        "disbursed_at": _iso(disbursed_dt),
        "first_due_date": first_due.isoformat(),
        "last_due_date": schedule[-1]["due_date"].isoformat() if schedule else first_due.isoformat(),
        "repayment_frequency": loan["repayment_frequency"],
        "term_months": int(loan["term_months"]),
        "installments_created": len(schedule),
        "total_principal": float(total_principal),
        "total_interest": float(total_interest),
        "total_repayable": float(total_principal + total_interest),
        "sample_installment_amount": sample_amount,
        "loan_status": "ACTIVE",
    }


# =============================================================================
# Vehicle Daily Contributions (ACCOUNTANT ONLY — Privacy by Design: NO Owner PII)
# =============================================================================
class VehicleContributionRequest(BaseModel):
    registration_number: str = Field(..., min_length=3, max_length=20)
    amount: float = Field(..., gt=0)
    transaction_date: Optional[str] = None
    channel: str = Field("MPESA_PAYBILL", max_length=30)
    external_reference: str = Field(..., min_length=2, max_length=120)
    description: Optional[str] = Field(None, max_length=500)


def _require_accountant_only(current_user: User, db: Session) -> set[str]:
    roles = set(get_user_roles(db, current_user.user_id))
    if "ACCOUNTANT" not in roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Vehicle daily contributions can only be recorded by Finance (ACCOUNTANT role).",
        )
    return roles


def _normalize_vehicle_plate(raw: str) -> str:
    return " ".join((raw or "").strip().upper().split())


def _resolve_active_vehicle_rate(
    db: Session,
    route_id: Optional[int],
    seating_capacity: int,
    as_of_date: date,
) -> tuple[Optional[int], Decimal]:
    if route_id is not None:
        row = (
            db.execute(
                text(
                    """
                    SELECT contribution_rate_id, amount_per_day
                    FROM vehicle_contribution_rates
                    WHERE route_id = :rid
                      AND seating_capacity = :cap
                      AND valid_from <= :dt
                      AND (valid_to IS NULL OR valid_to >= :dt)
                    ORDER BY valid_from DESC, contribution_rate_id DESC
                    LIMIT 1
                    """
                ),
                {"rid": route_id, "cap": seating_capacity, "dt": as_of_date},
            )
            .mappings()
            .first()
        )
        if row:
            return int(row["contribution_rate_id"]), _to_dec(row["amount_per_day"])

    row = (
        db.execute(
            text(
                """
                SELECT contribution_rate_id, amount_per_day
                FROM vehicle_contribution_rates
                WHERE route_id IS NULL
                  AND seating_capacity = :cap
                  AND valid_from <= :dt
                  AND (valid_to IS NULL OR valid_to >= :dt)
                ORDER BY valid_from DESC, contribution_rate_id DESC
                LIMIT 1
                """
            ),
            {"cap": seating_capacity, "dt": as_of_date},
        )
        .mappings()
        .first()
    )
    if row:
        return int(row["contribution_rate_id"]), _to_dec(row["amount_per_day"])
    return None, Decimal("0.00")


@router.get("/vehicles/lookup")
def lookup_vehicle_by_plate(
    plate: str = Query(..., min_length=2, max_length=20),
    date_str: Optional[str] = Query(None, alias="date"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Privacy-preserving plate lookup for Finance. NEVER returns owner PII."""
    _require_accountant_only(current_user, db)
    norm_plate = _normalize_vehicle_plate(plate)
    try:
        as_of = _parse_tx_datetime(date_str).date() if date_str else date.today()
    except Exception:
        as_of = date.today()

    veh = (
        db.execute(
            text(
                """
                SELECT
                    v.vehicle_id,
                    v.registration_number,
                    v.make,
                    v.model,
                    v.seating_capacity,
                    v.route_id,
                    r.route_code,
                    r.route_name,
                    v.status
                FROM vehicles v
                LEFT JOIN routes r ON r.route_id = v.route_id
                WHERE UPPER(TRIM(v.registration_number)) = :plate
                   OR REPLACE(UPPER(v.registration_number), ' ', '') = REPLACE(:plate, ' ', '')
                LIMIT 1
                """
            ),
            {"plate": norm_plate},
        )
        .mappings()
        .first()
    )
    if not veh:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No registered vehicle found with plate '{norm_plate}'.",
        )

    owner_exists = (
        db.execute(
            text(
                """
                SELECT 1
                FROM member_vehicle_roles
                WHERE vehicle_id = :vid
                  AND relationship_type = 'OWNER'
                  AND (valid_to IS NULL OR valid_to >= :dt)
                LIMIT 1
                """
            ),
            {"vid": veh["vehicle_id"], "dt": as_of},
        ).first()
        is not None
    )

    _, active_rate = _resolve_active_vehicle_rate(
        db, veh["route_id"], int(veh["seating_capacity"] or 0), as_of
    )

    due_row = (
        db.execute(
            text(
                """
                SELECT
                    d.vehicle_daily_due_id,
                    d.amount_due,
                    d.status,
                    d.waiver_reason,
                    COALESCE(
                        (
                            SELECT SUM(p.amount_applied)
                            FROM vehicle_due_payments p
                            JOIN financial_transactions ft
                              ON ft.financial_transaction_id = p.financial_transaction_id
                             AND ft.status = 'POSTED'
                            WHERE p.vehicle_daily_due_id = d.vehicle_daily_due_id
                        ),
                        0
                    ) AS amount_paid
                FROM vehicle_daily_dues d
                WHERE d.vehicle_id = :vid AND d.due_date = :dt
                LIMIT 1
                """
            ),
            {"vid": veh["vehicle_id"], "dt": as_of},
        )
        .mappings()
        .first()
    )

    if due_row:
        amount_due = _to_float(due_row["amount_due"])
        amount_paid = _to_float(due_row["amount_paid"])
        due_status = due_row["status"]
        waiver_reason = due_row["waiver_reason"]
    else:
        amount_due = _to_float(active_rate)
        amount_paid = 0.0
        due_status = "NOT_RECORDED"
        waiver_reason = None

    return {
        "vehicle_id": int(veh["vehicle_id"]),
        "registration_number": veh["registration_number"],
        "make": veh["make"],
        "model": veh["model"],
        "seating_capacity": int(veh["seating_capacity"]),
        "route_code": veh["route_code"],
        "route_name": veh["route_name"],
        "status": veh["status"],
        "date": as_of.isoformat(),
        "daily_rate": _to_float(active_rate),
        "amount_due": amount_due,
        "amount_paid": amount_paid,
        "balance_due": max(0.0, round(amount_due - amount_paid, 2)),
        "due_status": due_status,
        "waiver_reason": waiver_reason,
        "has_active_owner": owner_exists,
    }


@router.get("/vehicle-contributions/recent")
def list_recent_vehicle_contributions(
    limit: int = Query(25, ge=1, le=100),
    plate: Optional[str] = Query(None, max_length=20),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Recent posted vehicle contributions for Finance. NEVER returns owner PII."""
    _require_accountant_only(current_user, db)
    params: dict = {"lim": limit}
    where = "ft.vehicle_id IS NOT NULL AND ft.transaction_type = 'CONTRIBUTION'"
    if plate and plate.strip():
        params["plate"] = f"%{_normalize_vehicle_plate(plate)}%"
        where += " AND UPPER(v.registration_number) LIKE :plate"

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    ft.financial_transaction_id,
                    ft.transaction_number,
                    ft.transaction_date,
                    ft.amount,
                    ft.channel,
                    ft.external_reference,
                    ft.status,
                    ft.description,
                    v.registration_number,
                    v.make,
                    v.model,
                    r.route_code,
                    r.route_name
                FROM financial_transactions ft
                JOIN vehicles v ON v.vehicle_id = ft.vehicle_id
                LEFT JOIN routes r ON r.route_id = v.route_id
                WHERE {where}
                ORDER BY ft.transaction_date DESC, ft.financial_transaction_id DESC
                LIMIT :lim
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    items = []
    for r in rows:
        chan = r["channel"]
        items.append(
            {
                "transaction_id": int(r["financial_transaction_id"]),
                "transaction_number": r["transaction_number"],
                "transaction_date": _iso(r["transaction_date"]),
                "amount": _to_float(r["amount"]),
                "channel": chan,
                "channel_label": CHANNEL_LABEL.get(chan, chan),
                "external_reference": r["external_reference"],
                "status": r["status"],
                "description": r["description"],
                "registration_number": r["registration_number"],
                "vehicle_label": " ".join(p for p in [r["make"], r["model"]] if p) or "Matatu",
                "route_code": r["route_code"],
                "route_name": r["route_name"],
            }
        )
    return {"items": items}


@router.post("/vehicle-contributions", status_code=status.HTTP_201_CREATED)
def record_vehicle_contribution(
    payload: VehicleContributionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Post a daily vehicle contribution by plate number ONLY (Accountant only).
    Resolves the linked owner internally and credits their NORMAL_SAVINGS account.
    NEVER returns owner name, member number, phone, or email in the response.
    """
    _require_accountant_only(current_user, db)
    norm_plate = _normalize_vehicle_plate(payload.registration_number)
    tx_dt = _parse_tx_datetime(payload.transaction_date)
    due_date = tx_dt.date()
    amt = _to_dec(payload.amount)
    channel_enum = _normalize_channel(payload.channel)
    ext_ref = payload.external_reference.strip()

    veh = (
        db.execute(
            text(
                """
                SELECT
                    v.vehicle_id,
                    v.registration_number,
                    v.make,
                    v.model,
                    v.seating_capacity,
                    v.route_id,
                    r.route_code,
                    r.route_name,
                    v.status
                FROM vehicles v
                LEFT JOIN routes r ON r.route_id = v.route_id
                WHERE UPPER(TRIM(v.registration_number)) = :plate
                   OR REPLACE(UPPER(v.registration_number), ' ', '') = REPLACE(:plate, ' ', '')
                LIMIT 1
                """
            ),
            {"plate": norm_plate},
        )
        .mappings()
        .first()
    )
    if not veh:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Vehicle '{norm_plate}' is not registered.",
        )
    if veh["status"] in {"SOLD", "INACTIVE"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Vehicle '{veh['registration_number']}' is {veh['status']} and cannot receive daily contributions.",
        )

    owner_link = (
        db.execute(
            text(
                """
                SELECT member_id
                FROM member_vehicle_roles
                WHERE vehicle_id = :vid
                  AND relationship_type = 'OWNER'
                  AND (valid_to IS NULL OR valid_to >= :dt)
                ORDER BY is_primary DESC, valid_from DESC, member_vehicle_role_id DESC
                LIMIT 1
                """
            ),
            {"vid": veh["vehicle_id"], "dt": due_date},
        )
        .mappings()
        .first()
    )
    if not owner_link:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Vehicle '{veh['registration_number']}' does not have an active linked owner. Ask the Administrator to link the owner first.",
        )

    owner_member_id = int(owner_link["member_id"])
    ma = _get_or_create_member_account(db, owner_member_id, "savings")
    tx_number = _generate_tx_number(db, "SAV")
    bca_id, cash_gl_id = _resolve_cash_account(db, channel_enum)
    credit_gl_id = _resolve_gl_by_type_and_hint(
        db, "LIABILITY", ["SAVINGS", "DEPOSIT", "MEMBER"]
    )
    rate_id, active_rate = _resolve_active_vehicle_rate(
        db, veh["route_id"], int(veh["seating_capacity"] or 0), due_date
    )

    desc = (
        payload.description.strip()
        if payload.description and payload.description.strip()
        else f"Daily Vehicle Contribution — {veh['registration_number']} ({due_date.isoformat()})"
    )[:500]

    try:
        res = db.execute(
            text(
                """
                INSERT INTO financial_transactions (
                    transaction_number, transaction_type, member_id, vehicle_id, transaction_date,
                    amount, currency, channel, external_reference, status, description,
                    created_by_user_id, posted_by_user_id, posted_at
                ) VALUES (
                    :tnum, 'CONTRIBUTION', :mid, :vid, :tdt,
                    :amt, 'KES', :chan, :eref, 'POSTED', :desc,
                    :uid, :uid, NOW(3)
                )
                """
            ),
            {
                "tnum": tx_number,
                "mid": owner_member_id,
                "vid": int(veh["vehicle_id"]),
                "tdt": tx_dt,
                "amt": amt,
                "chan": channel_enum,
                "eref": ext_ref,
                "desc": desc,
                "uid": current_user.user_id,
            },
        )
        tx_id = int(res.lastrowid)

        db.execute(
            text(
                """
                INSERT INTO member_account_entries (
                    financial_transaction_id, member_account_id, entry_type, direction, amount
                ) VALUES (
                    :tx_id, :ma_id, 'CONTRIBUTION', 'CREDIT', :amt
                )
                """
            ),
            {
                "tx_id": tx_id,
                "ma_id": ma["member_account_id"],
                "amt": amt,
            },
        )

        # Balanced double-entry journal (no owner name in Finance-visible narration)
        _create_balanced_journal(
            db,
            tx_id=tx_id,
            entry_date=due_date,
            description=f"Daily Vehicle Contribution {tx_number} ({veh['registration_number']})",
            user_id=current_user.user_id,
            lines=[
                {
                    "gl_account_id": cash_gl_id,
                    "bank_cash_account_id": bca_id,
                    "debit": amt,
                    "credit": 0,
                    "description": f"Vehicle contribution via {CHANNEL_LABEL[channel_enum]} ({veh['registration_number']})",
                },
                {
                    "gl_account_id": credit_gl_id,
                    "member_account_id": ma["member_account_id"],
                    "debit": 0,
                    "credit": amt,
                    "description": f"Credit savings for vehicle {veh['registration_number']}",
                },
            ],
        )

        # Upsert vehicle_daily_dues for (vehicle_id, due_date)
        due_row = (
            db.execute(
                text(
                    """
                    SELECT vehicle_daily_due_id, amount_due, status
                    FROM vehicle_daily_dues
                    WHERE vehicle_id = :vid AND due_date = :dt
                    LIMIT 1
                    """
                ),
                {"vid": int(veh["vehicle_id"]), "dt": due_date},
            )
            .mappings()
            .first()
        )
        if due_row:
            due_id = int(due_row["vehicle_daily_due_id"])
            expected_due = _to_dec(due_row["amount_due"])
        else:
            expected_due = active_rate
            due_res = db.execute(
                text(
                    """
                    INSERT INTO vehicle_daily_dues (
                        vehicle_id, due_date, contribution_rate_id, amount_due, status
                    ) VALUES (
                        :vid, :dt, :rid, :amt_due, 'DUE'
                    )
                    """
                ),
                {
                    "vid": int(veh["vehicle_id"]),
                    "dt": due_date,
                    "rid": rate_id,
                    "amt_due": expected_due,
                },
            )
            due_id = int(due_res.lastrowid)

        # Link payment to the daily due
        db.execute(
            text(
                """
                INSERT INTO vehicle_due_payments (
                    vehicle_daily_due_id, financial_transaction_id, amount_applied
                ) VALUES (
                    :due_id, :tx_id, :amt
                )
                """
            ),
            {"due_id": due_id, "tx_id": tx_id, "amt": amt},
        )

        total_paid_row = db.execute(
            text(
                """
                SELECT COALESCE(SUM(p.amount_applied), 0) AS total_paid
                FROM vehicle_due_payments p
                JOIN financial_transactions ft
                  ON ft.financial_transaction_id = p.financial_transaction_id
                 AND ft.status = 'POSTED'
                WHERE p.vehicle_daily_due_id = :due_id
                """
            ),
            {"due_id": due_id},
        ).scalar()
        total_paid = _to_dec(total_paid_row)

        if expected_due > 0:
            new_due_status = "PAID" if total_paid >= expected_due else "PARTIALLY_PAID"
        else:
            new_due_status = "PAID"

        if not due_row or due_row["status"] not in {"WAIVED", "EXEMPT"}:
            db.execute(
                text(
                    """
                    UPDATE vehicle_daily_dues
                    SET status = :st
                    WHERE vehicle_daily_due_id = :due_id
                    """
                ),
                {"st": new_due_status, "due_id": due_id},
            )
        else:
            new_due_status = due_row["status"]

        _log_audit(
            db,
            current_user.user_id,
            "FINANCE_VEHICLE_CONTRIBUTION_POSTED",
            "financial_transactions",
            tx_id,
            {
                "transaction_number": tx_number,
                "vehicle_id": int(veh["vehicle_id"]),
                "registration_number": veh["registration_number"],
                "due_date": due_date.isoformat(),
                "amount": float(amt),
                "channel": channel_enum,
                "due_status": new_due_status,
            },
            desc,
        )

        _notify_member(
            db,
            owner_member_id,
            "VEHICLE_CONTRIBUTION_POSTED",
            f"Daily Contribution Posted: {veh['registration_number']}",
            f"KSh {float(amt):,.2f} from {veh['registration_number']} for {due_date.isoformat()} has been credited to your savings account ({tx_number}).",
            "/member/savings",
            "financial_transactions",
            tx_id,
        )

        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Duplicate payment reference '{ext_ref}' for channel {CHANNEL_LABEL[channel_enum]}.",
        )

    return {
        "transaction_id": tx_id,
        "transaction_number": tx_number,
        "registration_number": veh["registration_number"],
        "vehicle_label": " ".join(p for p in [veh["make"], veh["model"]] if p) or "Matatu",
        "route_code": veh["route_code"],
        "route_name": veh["route_name"],
        "due_date": due_date.isoformat(),
        "amount": float(amt),
        "amount_due": float(expected_due),
        "amount_paid_today": float(total_paid),
        "due_status": new_due_status,
        "channel": channel_enum,
        "channel_label": CHANNEL_LABEL[channel_enum],
        "external_reference": ext_ref,
        "status": "POSTED",
        "posted_at": datetime.utcnow().isoformat() + "Z",
    }
