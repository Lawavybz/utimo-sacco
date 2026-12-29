from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import text
from sqlalchemy.orm import Session

EAT = timezone(timedelta(hours=3), name="EAT")

VALID_NOTIFICATION_TYPES = {
    "SUCCESS",
    "ERROR",
    "WARNING",
    "INFO",
    "PENDING",
    "CRITICAL",
    "UNCERTAIN",
}


def notify_role(
    db: Session,
    role_code: str,
    event_code: str,
    title: str,
    message: str,
    target_path: Optional[str] = None,
    entity_type: Optional[str] = None,
    entity_id: Optional[int] = None,
    notification_type: str = "INFO",
    exclude_user_id: Optional[int] = None,
) -> int:
    """Insert an in-app notification for every ACTIVE user holding role_code."""
    ntype = notification_type.upper()
    if ntype not in VALID_NOTIFICATION_TYPES:
        ntype = "INFO"

    params = {"role_code": role_code.upper()}
    exclude_sql = ""
    if exclude_user_id is not None:
        exclude_sql = " AND u.user_id <> :exclude_uid"
        params["exclude_uid"] = int(exclude_user_id)

    user_ids = (
        db.execute(
            text(
                f"""
                SELECT DISTINCT u.user_id
                FROM users u
                JOIN user_roles ur ON ur.user_id = u.user_id
                JOIN roles r ON r.role_id = ur.role_id
                WHERE r.role_code = :role_code
                  AND r.is_active = TRUE
                  AND u.account_status = 'ACTIVE'
                  {exclude_sql}
                """
            ),
            params,
        )
        .scalars()
        .all()
    )

    if not user_ids:
        return 0

    now_eat = datetime.now(EAT).replace(tzinfo=None)
    for uid in user_ids:
        db.execute(
            text(
                """
                INSERT INTO notifications (
                    user_id, event_code, notification_type, title, message,
                    target_path, entity_type, entity_id, created_at
                ) VALUES (
                    :uid, :event_code, :ntype, :title, :message,
                    :target_path, :entity_type, :entity_id, :created_at
                )
                """
            ),
            {
                "uid": int(uid),
                "event_code": event_code[:80],
                "ntype": ntype,
                "title": title[:180],
                "message": message[:1000],
                "target_path": target_path[:500] if target_path else None,
                "entity_type": entity_type[:60] if entity_type else None,
                "entity_id": int(entity_id) if entity_id is not None else None,
                "created_at": now_eat,
            },
        )
    return len(user_ids)