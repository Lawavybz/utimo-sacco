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


