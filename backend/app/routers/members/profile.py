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

# ---------- Member Self-Service Endpoints ----------
@router.get("/me/summary")
def get_my_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)
    today = date.today()

    member = _fetch_member_core(db, member_id)
    accounts = _fetch_member_accounts(db, member_id)
    vehicles = _fetch_member_vehicles(db, member_id, today)
    loan_summary = _fetch_member_loan_summary(db, member_id)

    normal_savings = sum(
        a["current_balance"] for a in accounts if a["account_type"] == "NORMAL_SAVINGS"
    )
    share_capital = sum(
        a["current_balance"] for a in accounts if a["account_type"] == "SHARE_CAPITAL"
    )

    expected_today = sum(
        v["today_contribution"]["expected_amount"]
        for v in vehicles
        if v["today_contribution"]["status"] not in ("WAIVED", "EXEMPT")
    )
    paid_today = sum(v["today_contribution"]["amount_paid"] for v in vehicles)
    waived_count = sum(
        1 for v in vehicles if v["today_contribution"]["status"] in ("WAIVED", "EXEMPT")
    )

    unread_notices = (
        db.execute(
            text(
                """
            SELECT COUNT(*)
            FROM notices n
            LEFT JOIN notice_reads nr
              ON nr.notice_id = n.notice_id AND nr.user_id = :user_id
            WHERE n.audience IN ('ALL_MEMBERS', 'MEMBERS')
              AND (n.publish_at IS NULL OR n.publish_at <= NOW())
              AND (n.expires_at IS NULL OR n.expires_at >= NOW())
              AND nr.notice_id IS NULL
            """
            ),
            {"user_id": current_user.user_id},
        ).scalar()
        or 0
    )

    unread_notifications = (
        db.execute(
            text(
                """
                SELECT COUNT(*)
                FROM notifications
                WHERE user_id = :user_id AND read_at IS NULL
                """
            ),
            {"user_id": current_user.user_id},
        ).scalar()
        or 0
    )

    return {
        "as_of_date": today.isoformat(),
        "read_only": True,
        "member": member,
        "balances": {
            "normal_savings": round(normal_savings, 2),
            "share_capital": round(share_capital, 2),
            "total_deposits": round(sum(a["current_balance"] for a in accounts), 2),
            "currency": "KES",
        },
        "loans": loan_summary,
        "today_contributions": {
            "vehicle_count": len(vehicles),
            "expected_total": round(expected_today, 2),
            "paid_total": round(paid_today, 2),
            "waived_vehicle_count": waived_count,
            "has_contribution_today": paid_today > 0,
            "message": (
                "Today's contributions have been recorded."
                if paid_today > 0
                else (
                    "All linked vehicles are waived/exempt today."
                    if vehicles and waived_count == len(vehicles)
                    else "No contribution recorded today."
                )
            ),
        },
        "vehicles": vehicles,
        "unread_notices_count": int(unread_notices) + int(unread_notifications),
        "unread_announcements_count": int(unread_notices),
        "unread_notifications_count": int(unread_notifications),
    }


@router.get("/me/profile")
def get_my_profile(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)
    member = _fetch_member_core(db, member_id)
    vehicles = _fetch_member_vehicles(db, member_id, date.today())

    docs = (
        db.execute(
            text(
                """
            SELECT
                member_document_id,
                document_type,
                original_filename,
                verification_status,
                expires_on,
                uploaded_at
            FROM member_documents
            WHERE member_id = :member_id
            ORDER BY uploaded_at DESC
            """
            ),
            {"member_id": member_id},
        )
        .mappings()
        .all()
    )

    return {
        "member": member,
        "vehicles": vehicles,
        "documents": [
            {
                "member_document_id": d["member_document_id"],
                "document_type": d["document_type"],
                "original_filename": d["original_filename"],
                "verification_status": d["verification_status"],
                "expires_on": d["expires_on"].isoformat() if d["expires_on"] else None,
                "uploaded_at": d["uploaded_at"].isoformat()
                if d["uploaded_at"]
                else None,
            }
            for d in docs
        ],
    }


@router.patch("/me/contact")
def update_my_contact(
    body: ContactUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)
    updates = {}
    if body.phone_e164 is not None:
        updates["phone_e164"] = body.phone_e164.strip()
    if body.email is not None:
        updates["email"] = body.email.strip().lower()

    if not updates:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide a phone number or email address to update.",
        )

    set_clause = ", ".join(f"{k} = :{k}" for k in updates)
    updates["member_id"] = member_id
    db.execute(
        text(f"UPDATE members SET {set_clause} WHERE member_id = :member_id"),
        updates,
    )
    db.commit()

    return {
        "message": "Contact details updated successfully.",
        "member": _fetch_member_core(db, member_id),
    }


