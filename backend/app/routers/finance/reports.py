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


