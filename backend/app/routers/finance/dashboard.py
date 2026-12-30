import calendar
import csv
import io
import json
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.notifications import notify_role
from app.db.session import get_db
from app.routers.auth import get_current_user, get_user_roles
from models import User

from .common import (
    CHANNEL_LABEL,
    CHANNEL_MAP,
    EAT,
    FINANCE_READ_ROLES,
    FINANCE_WRITE_ROLES,
    TX_TYPE_LABEL,
    ContributionRequest,
    DividendRunCreateRequest,
    LoanDisbursementRequest,
    ReconciliationPeriodCreateRequest,
    ReconciliationSubmitRequest,
    RepaymentRequest,
    ReversalCreateRequest,
    ReversalDecisionRequest,
    WithdrawalRequest,
    _create_balanced_journal,
    _full_name,
    _generate_je_number,
    _generate_tx_number,
    _generate_withdrawal_req_number,
    _get_or_create_member_account,
    _iso,
    _log_audit,
    _normalize_channel,
    _notify_member,
    _parse_tx_datetime,
    _require_finance,
    _resolve_cash_account,
    _resolve_gl_by_type_and_hint,
    _short_staff_name,
    _sidebar_counts,
    _to_dec,
    _to_float,
)

router = APIRouter()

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


