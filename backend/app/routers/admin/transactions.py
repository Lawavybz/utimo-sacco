from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routers.auth import get_current_user
from app.routers.finance import CHANNEL_LABEL, TX_TYPE_LABEL, _normalize_channel
from models import User

from .common import _iso, _require_admin, _to_float

router = APIRouter(prefix="/transactions", tags=["Admin Transactions"])

INFLOW_TYPES = ("CONTRIBUTION", "SHARE_PURCHASE", "LOAN_REPAYMENT", "FEE", "INCOME")
OUTFLOW_TYPES = ("WITHDRAWAL", "LOAN_DISBURSEMENT", "EXPENSE", "DIVIDEND")


def _full_name(first, middle, last) -> str:
    return " ".join(p for p in [first, middle, last] if p)


@router.get("/history")
def get_admin_transaction_history(
    search: Optional[str] = Query(None),
    transaction_type: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    channel: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    limit: int = Query(250, ge=1, le=1000),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    clauses = []
    params: dict = {"lim": limit}

    if search and search.strip():
        params["q"] = f"%{search.strip()}%"
        clauses.append(
            "(ft.transaction_number LIKE :q "
            "OR COALESCE(ft.external_reference, '') LIKE :q "
            "OR COALESCE(m.member_number, '') LIKE :q "
            "OR COALESCE(m.first_name, '') LIKE :q "
            "OR COALESCE(m.last_name, '') LIKE :q "
            "OR COALESCE(u.display_name, '') LIKE :q)"
        )

    if transaction_type and transaction_type not in ("All", "All Types"):
        params["ttype"] = transaction_type.strip().upper()
        clauses.append("ft.transaction_type = :ttype")

    if status_filter and status_filter not in ("All", "All Statuses"):
        params["st"] = status_filter.strip().upper()
        clauses.append("ft.status = :st")

    if channel and channel not in ("All", "All Channels"):
        params["chan"] = _normalize_channel(channel)
        clauses.append("ft.channel = :chan")

    if date_from and date_from.strip():
        params["dfrom"] = date_from.strip()
        clauses.append("DATE(ft.transaction_date) >= :dfrom")

    if date_to and date_to.strip():
        params["dto"] = date_to.strip()
        clauses.append("DATE(ft.transaction_date) <= :dto")

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""

    inflow_sql = ", ".join(f"'{t}'" for t in INFLOW_TYPES)
    outflow_sql = ", ".join(f"'{t}'" for t in OUTFLOW_TYPES)

    summary_row = (
        db.execute(
            text(
                f"""
                SELECT
                    COUNT(*) AS total_count,
                    COALESCE(SUM(CASE WHEN ft.status = 'POSTED' AND ft.transaction_type IN ({inflow_sql}) THEN ft.amount ELSE 0 END), 0) AS total_inflows,
                    COALESCE(SUM(CASE WHEN ft.status = 'POSTED' AND ft.transaction_type IN ({outflow_sql}) THEN ft.amount ELSE 0 END), 0) AS total_outflows,
                    SUM(CASE WHEN ft.status = 'POSTED' THEN 1 ELSE 0 END) AS posted_count,
                    SUM(CASE WHEN ft.status = 'PENDING' THEN 1 ELSE 0 END) AS pending_count,
                    SUM(CASE WHEN ft.status = 'REVERSED' THEN 1 ELSE 0 END) AS reversed_count,
                    SUM(CASE WHEN ft.status = 'REJECTED' THEN 1 ELSE 0 END) AS rejected_count
                FROM financial_transactions ft
                LEFT JOIN members m ON m.member_id = ft.member_id
                LEFT JOIN users u ON u.user_id = ft.created_by_user_id
                {where_sql}
                """
            ),
            params,
        )
        .mappings()
        .first()
    )

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    ft.financial_transaction_id,
                    ft.transaction_number,
                    ft.transaction_type,
                    ft.transaction_date,
                    ft.amount,
                    ft.channel,
                    ft.external_reference,
                    ft.status,
                    ft.description,
                    m.member_number,
                    m.first_name,
                    m.middle_name,
                    m.last_name,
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

    inflows = _to_float(summary_row["total_inflows"]) if summary_row else 0.0
    outflows = _to_float(summary_row["total_outflows"]) if summary_row else 0.0

    items = []
    for r in rows:
        raw_type = r["transaction_type"]
        direction = "out" if raw_type in OUTFLOW_TYPES else "in"
        member_label = (
            f"{_full_name(r['first_name'], r['middle_name'], r['last_name'])} ({r['member_number']})"
            if r["member_number"]
            else "SACCO Internal"
        )
        items.append(
            {
                "id": int(r["financial_transaction_id"]),
                "ref": r["transaction_number"],
                "date": _iso(r["transaction_date"]),
                "raw_type": raw_type,
                "type": TX_TYPE_LABEL.get(raw_type, raw_type),
                "direction": direction,
                "member": member_label,
                "loan_number": r["loan_number"],
                "channel": CHANNEL_LABEL.get(r["channel"], r["channel"]),
                "raw_channel": r["channel"],
                "external_reference": r["external_reference"] or "—",
                "amount": _to_float(r["amount"]),
                "status": r["status"],
                "staff": r["staff_name"] or "System",
                "description": r["description"] or "",
            }
        )

    return {
        "summary": {
            "total_count": int(summary_row["total_count"] or 0) if summary_row else 0,
            "total_inflows": round(inflows, 2),
            "total_outflows": round(outflows, 2),
            "net_flow": round(inflows - outflows, 2),
            "posted_count": int(summary_row["posted_count"] or 0) if summary_row else 0,
            "pending_count": int(summary_row["pending_count"] or 0)
            if summary_row
            else 0,
            "reversed_count": int(summary_row["reversed_count"] or 0)
            if summary_row
            else 0,
            "rejected_count": int(summary_row["rejected_count"] or 0)
            if summary_row
            else 0,
        },
        "items": items,
    }
