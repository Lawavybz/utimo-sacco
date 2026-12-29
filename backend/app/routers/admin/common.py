from datetime import timedelta, timezone
from decimal import Decimal
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.routers.auth import get_user_roles
from models import User

ADMIN_ROLES = {"ADMINISTRATOR"}
EAT = timezone(timedelta(hours=3), name="EAT")


# ---------- Helpers ----------
def _require_admin(current_user: User, db: Session) -> set[str]:
    roles = set(get_user_roles(db, current_user.user_id))
    if not (roles & ADMIN_ROLES):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access required.",
        )
    return roles


def _to_float(val) -> float:
    if val is None:
        return 0.0
    if isinstance(val, Decimal):
        return float(val)
    return float(val)


def _iso(val) -> Optional[str]:
    if val is None:
        return None
    return val.isoformat() if hasattr(val, "isoformat") else str(val)


def _month_shift(year: int, month: int, delta: int) -> tuple[int, int]:
    total = year * 12 + (month - 1) + delta
    return total // 12, (total % 12) + 1


def _sidebar_counts(db: Session, user_id: int) -> dict:
    pending_dividends = int(
        db.execute(
            text("SELECT COUNT(*) FROM dividend_runs WHERE status = 'REVIEW'")
        ).scalar()
        or 0
    )
    pending_membership_apps = int(
        db.execute(
            text(
                """
                SELECT COUNT(*)
                FROM membership_applications
                WHERE status IN ('SUBMITTED', 'UNDER_REVIEW', 'MORE_INFO_NEEDED')
                """
            )
        ).scalar()
        or 0
    )

    active_members = int(
        db.execute(
            text("SELECT COUNT(*) FROM members WHERE status = 'ACTIVE'")
        ).scalar()
        or 0
    )

    loan_applications_queue = int(
        db.execute(
            text(
                """
                SELECT COUNT(*)
                FROM loan_applications
                WHERE status IN (
                    'SUBMITTED',
                    'PENDING_REVIEW',
                    'UNDER_REVIEW',
                    'MORE_INFO_NEEDED',
                    'APPRAISAL_DRAFT',
                    'AWAITING_COMMITTEE',
                    'RETURNED_FOR_APPRAISAL'
                )
                """
            )
        ).scalar()
        or 0
    )

    active_loans = int(
        db.execute(
            text(
                """
                SELECT COUNT(*)
                FROM loans
                WHERE status IN ('ACTIVE', 'IN_ARREARS', 'DEFAULTED')
                """
            )
        ).scalar()
        or 0
    )

    overdue_loans = int(
        db.execute(
            text(
                """
                SELECT COUNT(*)
                FROM loans
                WHERE status IN ('IN_ARREARS', 'DEFAULTED')
                """
            )
        ).scalar()
        or 0
    )

    pending_reversals = int(
        db.execute(
            text(
                """
                SELECT COUNT(*)
                FROM financial_transactions
                WHERE status = 'PENDING'
                  AND transaction_type IN ('REVERSAL', 'ADJUSTMENT')
                """
            )
        ).scalar()
        or 0
    )

    pending_withdrawals = int(
        db.execute(
            text(
                """
                SELECT COUNT(*)
                FROM withdrawal_requests
                WHERE status IN ('SUBMITTED', 'UNDER_REVIEW')
                """
            )
        ).scalar()
        or 0
    )

    unread_notifications = int(
        db.execute(
            text(
                """
                SELECT COUNT(*)
                FROM notifications
                WHERE user_id = :uid AND read_at IS NULL
                """
            ),
            {"uid": user_id},
        ).scalar()
        or 0
    )

    return {
        "pending_dividends": pending_dividends,
        "pending_membership_apps": pending_membership_apps,
        "active_members": active_members,
        "loan_applications_queue": loan_applications_queue,
        "active_loans": active_loans,
        "overdue_loans": overdue_loans,
        "pending_reversals": pending_reversals,
        "pending_withdrawals": pending_withdrawals,
        "unread_notifications": unread_notifications,
    }


def _notification_category(event_code: str, entity_type: Optional[str]) -> str:
    code = f"{event_code or ''} {entity_type or ''}".upper()
    if any(
        k in code
        for k in ("LOAN", "APPRAISAL", "COMMITTEE", "ARREARS", "DEFAULT", "REVERSAL")
    ):
        return "Loans"
    if any(k in code for k in ("MEMBER", "KYC", "MEMBERSHIP")):
        return "Members"
    return "System"


