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

# ---------- Unified Member Inbox (Notices + Personal Notifications) ----------
@router.get("/me/inbox")
def get_my_unified_inbox(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return both broadcast SACCO announcements (notices) and personal alerts
    (notifications) merged newest-first for the Member Portal Notices page.
    """
    _require_member(current_user)
    uid = current_user.user_id

    notice_rows = (
        db.execute(
            text(
                """
                SELECT
                    n.notice_id,
                    n.title,
                    n.body,
                    n.audience,
                    n.publish_at,
                    n.created_at,
                    nr.read_at
                FROM notices n
                LEFT JOIN notice_reads nr
                  ON nr.notice_id = n.notice_id AND nr.user_id = :uid
                WHERE n.audience IN ('ALL_MEMBERS', 'MEMBERS')
                  AND (n.publish_at IS NULL OR n.publish_at <= NOW())
                  AND (n.expires_at IS NULL OR n.expires_at >= NOW())
                ORDER BY COALESCE(n.publish_at, n.created_at) DESC, n.notice_id DESC
                LIMIT 100
                """
            ),
            {"uid": uid},
        )
        .mappings()
        .all()
    )

    notif_rows = (
        db.execute(
            text(
                """
                SELECT
                    notification_id,
                    event_code,
                    notification_type,
                    title,
                    message,
                    target_path,
                    entity_type,
                    entity_id,
                    read_at,
                    created_at
                FROM notifications
                WHERE user_id = :uid
                ORDER BY created_at DESC, notification_id DESC
                LIMIT 150
                """
            ),
            {"uid": uid},
        )
        .mappings()
        .all()
    )

    items: list[dict] = []
    notices_unread = 0
    notifications_unread = 0

    for n in notice_rows:
        is_unread = n["read_at"] is None
        if is_unread:
            notices_unread += 1
        ts = n["publish_at"] or n["created_at"]
        items.append(
            {
                "id": f"notice-{n['notice_id']}",
                "source": "NOTICE",
                "notice_id": int(n["notice_id"]),
                "notification_id": None,
                "title": n["title"],
                "body": n["body"],
                "audience": n["audience"],
                "event_code": "SACCO_NOTICE",
                "notification_type": "INFO",
                "target_path": None,
                "unread": is_unread,
                "created_at": ts.isoformat() if ts else None,
            }
        )

    for nf in notif_rows:
        is_unread = nf["read_at"] is None
        if is_unread:
            notifications_unread += 1
        ts = nf["created_at"]
        items.append(
            {
                "id": f"notification-{nf['notification_id']}",
                "source": "NOTIFICATION",
                "notice_id": None,
                "notification_id": int(nf["notification_id"]),
                "title": nf["title"],
                "body": nf["message"],
                "audience": "PERSONAL",
                "event_code": nf["event_code"],
                "notification_type": nf["notification_type"],
                "target_path": nf["target_path"],
                "unread": is_unread,
                "created_at": ts.isoformat() if ts else None,
            }
        )

    items.sort(key=lambda x: x["created_at"] or "", reverse=True)

    return {
        "items": items,
        "unread_count": notices_unread + notifications_unread,
        "notices_unread_count": notices_unread,
        "notifications_unread_count": notifications_unread,
        "notices_total": len(notice_rows),
        "notifications_total": len(notif_rows),
    }


@router.post("/me/notifications/{notification_id}/read")
def mark_my_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_member(current_user)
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


@router.post("/me/inbox/read-all")
def mark_my_inbox_read_all(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_member(current_user)
    uid = current_user.user_id

    db.execute(
        text(
            """
            UPDATE notifications
            SET read_at = COALESCE(read_at, NOW(3))
            WHERE user_id = :uid AND read_at IS NULL
            """
        ),
        {"uid": uid},
    )

    notice_ids = (
        db.execute(
            text(
                """
                SELECT n.notice_id
                FROM notices n
                LEFT JOIN notice_reads nr
                  ON nr.notice_id = n.notice_id AND nr.user_id = :uid
                WHERE n.audience IN ('ALL_MEMBERS', 'MEMBERS')
                  AND (n.publish_at IS NULL OR n.publish_at <= NOW())
                  AND (n.expires_at IS NULL OR n.expires_at >= NOW())
                  AND nr.notice_id IS NULL
                """
            ),
            {"uid": uid},
        )
        .scalars()
        .all()
    )
    for nid in notice_ids:
        db.execute(
            text(
                """
                INSERT IGNORE INTO notice_reads (notice_id, user_id, read_at)
                VALUES (:nid, :uid, NOW(3))
                """
            ),
            {"nid": int(nid), "uid": uid},
        )

    db.commit()
    return {"ok": True}
