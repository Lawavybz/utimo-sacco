from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User

from .common import _iso, _require_committee

router = APIRouter()

# ---------- Notifications ----------
@router.get("/notifications")
def list_committee_notifications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_committee(current_user, db)

    rows = (
        db.execute(
            text(
                """
                SELECT notification_id, event_code, notification_type, title, message, target_path, read_at, created_at
                FROM notifications
                WHERE user_id = :uid
                ORDER BY created_at DESC
                LIMIT 50
                """
            ),
            {"uid": current_user.user_id},
        )
        .mappings()
        .all()
    )

    unread_count = sum(1 for r in rows if r["read_at"] is None)
    return {
        "unread_count": unread_count,
        "items": [
            {
                "notification_id": r["notification_id"],
                "event_code": r["event_code"],
                "notification_type": r["notification_type"],
                "title": r["title"],
                "message": r["message"],
                "target_path": r["target_path"],
                "read_at": _iso(r["read_at"]),
                "unread": r["read_at"] is None,
                "created_at": _iso(r["created_at"]),
            }
            for r in rows
        ],
    }


@router.post("/notifications/{notification_id}/read")
def mark_committee_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_committee(current_user, db)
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
    return {"notification_id": notification_id, "unread": False}


@router.post("/notifications/read-all")
def mark_all_committee_notifications_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_committee(current_user, db)
    db.execute(
        text(
            """
            UPDATE notifications
            SET read_at = NOW(3)
            WHERE user_id = :uid AND read_at IS NULL
            """
        ),
        {"uid": current_user.user_id},
    )
    db.commit()
    return {"status": "ok"}
