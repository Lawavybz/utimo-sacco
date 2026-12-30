from datetime import date
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.notifications import notify_role
from app.db.session import get_db
from app.routers.auth import get_current_user, get_user_roles
from models import User

from .common import (
    STAFF_VIEW_ROLES,
    ContactUpdateRequest,
    _fetch_member_accounts,
    _fetch_member_core,
    _fetch_member_loan_summary,
    _fetch_member_vehicles,
    _require_member,
    _require_staff,
    _to_float,
)

router = APIRouter()

@router.get("/me/savings")
def get_my_savings(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)
    today = date.today()
    accounts = _fetch_member_accounts(db, member_id)
    vehicles = _fetch_member_vehicles(db, member_id, today)

    recent_dues = (
        db.execute(
            text(
                """
            SELECT
                d.vehicle_daily_due_id,
                v.registration_number,
                d.due_date,
                d.amount_due,
                COALESCE(cs.amount_paid, 0) AS amount_paid,
                d.status,
                d.waiver_reason,
                d.waiver_note
            FROM member_vehicle_roles mvr
            JOIN vehicles v ON v.vehicle_id = mvr.vehicle_id
            JOIN vehicle_daily_dues d ON d.vehicle_id = v.vehicle_id
            LEFT JOIN v_vehicle_daily_collection_status cs
              ON cs.vehicle_daily_due_id = d.vehicle_daily_due_id
            WHERE mvr.member_id = :member_id
            ORDER BY d.due_date DESC, v.registration_number ASC
            LIMIT :limit
            """
            ),
            {"member_id": member_id, "limit": limit},
        )
        .mappings()
        .all()
    )

    return {
        "read_only": True,
        "accounts": accounts,
        "vehicles": vehicles,
        "recent_daily_dues": [
            {
                "vehicle_daily_due_id": r["vehicle_daily_due_id"],
                "registration_number": r["registration_number"],
                "due_date": r["due_date"].isoformat(),
                "amount_due": _to_float(r["amount_due"]),
                "amount_paid": _to_float(r["amount_paid"]),
                "status": r["status"],
                "waiver_reason": r["waiver_reason"],
                "waiver_note": r["waiver_note"],
            }
            for r in recent_dues
        ],
    }


@router.get("/me/statements")
def get_my_statements(
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    transaction_type: Optional[str] = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)
    filters = ["ft.member_id = :member_id", "ft.status = 'POSTED'"]
    params: dict = {"member_id": member_id, "limit": limit, "offset": offset}

    if from_date:
        filters.append("DATE(ft.transaction_date) >= :from_date")
        params["from_date"] = from_date
    if to_date:
        filters.append("DATE(ft.transaction_date) <= :to_date")
        params["to_date"] = to_date
    if transaction_type:
        filters.append("ft.transaction_type = :transaction_type")
        params["transaction_type"] = transaction_type.upper()

    where_sql = " AND ".join(filters)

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
                ft.currency,
                ft.channel,
                ft.external_reference,
                ft.status,
                ft.description,
                v.registration_number AS vehicle_registration
            FROM financial_transactions ft
            LEFT JOIN vehicles v ON v.vehicle_id = ft.vehicle_id
            WHERE {where_sql}
            ORDER BY ft.transaction_date DESC, ft.financial_transaction_id DESC
            LIMIT :limit OFFSET :offset
            """
            ),
            params,
        )
        .mappings()
        .all()
    )

    total = (
        db.execute(
            text(f"SELECT COUNT(*) FROM financial_transactions ft WHERE {where_sql}"),
            params,
        ).scalar()
        or 0
    )

    return {
        "read_only": True,
        "status_scope": "POSTED_ONLY",
        "total": int(total),
        "items": [
            {
                "financial_transaction_id": r["financial_transaction_id"],
                "transaction_number": r["transaction_number"],
                "transaction_type": r["transaction_type"],
                "transaction_date": r["transaction_date"].isoformat(),
                "amount": _to_float(r["amount"]),
                "currency": r["currency"],
                "channel": r["channel"],
                "external_reference": r["external_reference"],
                "status": r["status"],
                "description": r["description"],
                "vehicle_registration": r["vehicle_registration"],
            }
            for r in rows
        ],
    }


