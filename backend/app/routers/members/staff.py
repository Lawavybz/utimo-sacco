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

# ---------- Staff Read Endpoints ----------
@router.get("/")
def list_members(
    search: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_staff(db, current_user)
    filters = ["1 = 1"]
    params: dict = {"limit": limit, "offset": offset}

    if search and search.strip():
        filters.append(
            "(m.member_number LIKE :q OR m.first_name LIKE :q OR m.last_name LIKE :q OR m.phone_e164 LIKE :q)"
        )
        params["q"] = f"%{search.strip()}%"
    if status_filter:
        filters.append("m.status = :status_filter")
        params["status_filter"] = status_filter.upper()

    where_sql = " AND ".join(filters)

    rows = (
        db.execute(
            text(
                f"""
            SELECT
                m.member_id,
                m.member_number,
                m.first_name,
                m.middle_name,
                m.last_name,
                m.phone_e164,
                m.email,
                m.status,
                m.joined_on,
                (
                    SELECT COUNT(*)
                    FROM member_vehicle_roles mvr
                    WHERE mvr.member_id = m.member_id AND mvr.valid_to IS NULL
                ) AS vehicle_count,
                COALESCE((
                    SELECT SUM(bal.current_balance)
                    FROM v_member_account_balances bal
                    WHERE bal.member_id = m.member_id
                ), 0) AS total_balance
            FROM members m
            WHERE {where_sql}
            ORDER BY m.member_id DESC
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
            text(f"SELECT COUNT(*) FROM members m WHERE {where_sql}"),
            params,
        ).scalar()
        or 0
    )

    return {
        "total": int(total),
        "items": [
            {
                "member_id": r["member_id"],
                "member_number": r["member_number"],
                "full_name": " ".join(
                    p for p in [r["first_name"], r["middle_name"], r["last_name"]] if p
                ),
                "phone_e164": r["phone_e164"],
                "email": r["email"],
                "status": r["status"],
                "joined_on": r["joined_on"].isoformat() if r["joined_on"] else None,
                "vehicle_count": int(r["vehicle_count"]),
                "total_balance": _to_float(r["total_balance"]),
            }
            for r in rows
        ],
    }


@router.get("/{member_id}")
def get_member_detail(
    member_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_staff(db, current_user)
    return {
        "member": _fetch_member_core(db, member_id),
        "accounts": _fetch_member_accounts(db, member_id),
        "vehicles": _fetch_member_vehicles(db, member_id, date.today()),
        "loans": _fetch_member_loan_summary(db, member_id),
    }




