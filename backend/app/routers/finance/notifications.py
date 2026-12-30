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


