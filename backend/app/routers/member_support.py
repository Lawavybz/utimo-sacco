from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routers.auth import get_current_user, get_user_roles
from models import User
from app.core.notifications import notify_role

router = APIRouter(prefix="/api/members/me", tags=["Member Notices & Support"])

VALID_SUPPORT_CATEGORIES = {
    "MISSING_CONTRIBUTION",
    "BALANCE_QUESTION",
    "LOAN_APPLICATION",
    "REPAYMENT",
    "PROFILE_UPDATE",
    "OTHER",
}


# ---------- Schemas ----------
class SupportRequestCreate(BaseModel):
    category: str = Field(..., min_length=3, max_length=40)
    subject: str = Field(..., min_length=3, max_length=180)
    message: str = Field(..., min_length=5, max_length=4000)


class SupportReplyCreate(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)


# ---------- Helpers ----------
def _require_member(current_user: User, db: Session) -> None:
    roles = set(get_user_roles(db, current_user.user_id))
    if "MEMBER" not in roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only members can access this resource.",
        )


def _iso(value) -> Optional[str]:
    if value is None:
        return None
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return str(value)


def _next_request_number(db: Session) -> str:
    year = datetime.utcnow().year
    prefix = f"SUP-{year}-"
    row = db.execute(
        text(
            """
            SELECT request_number
            FROM support_requests
            WHERE request_number LIKE :prefix
            ORDER BY support_request_id DESC
            LIMIT 1
            """
        ),
        {"prefix": f"{prefix}%"},
    ).fetchone()

    seq = 1
    if row and row[0]:
        try:
            seq = int(str(row[0]).split("-")[-1]) + 1
        except ValueError:
            seq = 1
    return f"{prefix}{seq:04d}"


# ---------- Notices ----------
@router.get("/notices")
def list_member_notices(
    unread_only: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_member(current_user, db)

    rows = (
        db.execute(
            text(
                """
            SELECT
                n.notice_id,
                n.title,
                n.body,
                n.audience,
                n.publish_at,
                n.expires_at,
                n.created_at,
                nr.read_at
            FROM notices n
            LEFT JOIN roles r
                ON r.role_id = n.target_role_id
            LEFT JOIN notice_reads nr
                ON nr.notice_id = n.notice_id
               AND nr.user_id = :user_id
            WHERE (
                    n.audience IN ('ALL_MEMBERS', 'MEMBERS')
                    OR (n.audience = 'ROLE' AND r.role_code = 'MEMBER')
                  )
              AND (n.publish_at IS NULL OR n.publish_at <= NOW())
              AND (n.expires_at IS NULL OR n.expires_at >= NOW())
            ORDER BY COALESCE(n.publish_at, n.created_at) DESC, n.notice_id DESC
            """
            ),
            {"user_id": current_user.user_id},
        )
        .mappings()
        .all()
    )

    items = []
    unread_count = 0
    for r in rows:
        is_unread = r["read_at"] is None
        if is_unread:
            unread_count += 1
        if unread_only and not is_unread:
            continue

        items.append(
            {
                "notice_id": r["notice_id"],
                "title": r["title"],
                "body": r["body"],
                "audience": r["audience"],
                "publish_at": _iso(r["publish_at"]),
                "expires_at": _iso(r["expires_at"]),
                "created_at": _iso(r["created_at"]),
                "read_at": _iso(r["read_at"]),
                "unread": is_unread,
            }
        )

    return {
        "unread_count": unread_count,
        "items": items,
    }


@router.post("/notices/{notice_id}/read")
def mark_notice_read(
    notice_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_member(current_user, db)

    exists = db.execute(
        text(
            """
            SELECT n.notice_id
            FROM notices n
            LEFT JOIN roles r ON r.role_id = n.target_role_id
            WHERE n.notice_id = :notice_id
              AND (
                    n.audience IN ('ALL_MEMBERS', 'MEMBERS')
                    OR (n.audience = 'ROLE' AND r.role_code = 'MEMBER')
                  )
              AND (n.publish_at IS NULL OR n.publish_at <= NOW())
              AND (n.expires_at IS NULL OR n.expires_at >= NOW())
            LIMIT 1
            """
        ),
        {"notice_id": notice_id},
    ).fetchone()

    if not exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notice not found.",
        )

    db.execute(
        text(
            """
            INSERT INTO notice_reads (notice_id, user_id, read_at)
            VALUES (:notice_id, :user_id, NOW(3))
            ON DUPLICATE KEY UPDATE read_at = COALESCE(read_at, NOW(3))
            """
        ),
        {"notice_id": notice_id, "user_id": current_user.user_id},
    )
    db.commit()

    return {"notice_id": notice_id, "unread": False}


@router.post("/notices/read-all")
def mark_all_notices_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_member(current_user, db)

    db.execute(
        text(
            """
            INSERT IGNORE INTO notice_reads (notice_id, user_id, read_at)
            SELECT n.notice_id, :user_id, NOW(3)
            FROM notices n
            LEFT JOIN roles r ON r.role_id = n.target_role_id
            WHERE (
                    n.audience IN ('ALL_MEMBERS', 'MEMBERS')
                    OR (n.audience = 'ROLE' AND r.role_code = 'MEMBER')
                  )
              AND (n.publish_at IS NULL OR n.publish_at <= NOW())
              AND (n.expires_at IS NULL OR n.expires_at >= NOW())
            """
        ),
        {"user_id": current_user.user_id},
    )
    db.commit()

    return {"status": "ok"}


# ---------- Support Requests ----------
@router.get("/support-requests")
def list_support_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_member(current_user, db)

    req_rows = (
        db.execute(
            text(
                """
            SELECT
                sr.support_request_id,
                sr.request_number,
                sr.category,
                sr.subject,
                sr.status,
                sr.created_at,
                sr.updated_at
            FROM support_requests sr
            WHERE sr.requester_user_id = :user_id
            ORDER BY sr.updated_at DESC, sr.support_request_id DESC
            """
            ),
            {"user_id": current_user.user_id},
        )
        .mappings()
        .all()
    )

    items = []
    for req in req_rows:
        # Strict privacy: NEVER expose staff-only internal notes (is_internal = TRUE)
        msg_rows = (
            db.execute(
                text(
                    """
                SELECT
                    m.support_request_message_id,
                    m.sender_user_id,
                    m.message,
                    m.created_at
                FROM support_request_messages m
                WHERE m.support_request_id = :request_id
                  AND m.is_internal = FALSE
                ORDER BY m.created_at ASC, m.support_request_message_id ASC
                """
                ),
                {"request_id": req["support_request_id"]},
            )
            .mappings()
            .all()
        )

        messages = [
            {
                "support_request_message_id": m["support_request_message_id"],
                "from_member": int(m["sender_user_id"]) == int(current_user.user_id),
                "message": m["message"],
                "created_at": _iso(m["created_at"]),
            }
            for m in msg_rows
        ]

        items.append(
            {
                "support_request_id": req["support_request_id"],
                "request_number": req["request_number"],
                "category": req["category"],
                "subject": req["subject"],
                "status": req["status"],
                "created_at": _iso(req["created_at"]),
                "updated_at": _iso(req["updated_at"]),
                "messages": messages,
            }
        )

    return {"items": items}


@router.post("/support-requests", status_code=status.HTTP_201_CREATED)
def create_support_request(
    payload: SupportRequestCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_member(current_user, db)

    category = payload.category.strip().upper()
    if category not in VALID_SUPPORT_CATEGORIES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid category. Choose one of: {', '.join(sorted(VALID_SUPPORT_CATEGORIES))}",
        )

    subject = payload.subject.strip()
    message_text = payload.message.strip()
    if not subject or not message_text:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Subject and message are required.",
        )

    request_number = _next_request_number(db)

    result = db.execute(
        text(
            """
            INSERT INTO support_requests
                (request_number, requester_user_id, category, subject, status, created_at, updated_at)
            VALUES
                (:request_number, :requester_user_id, :category, :subject, 'OPEN', NOW(3), NOW(3))
            """
        ),
        {
            "request_number": request_number,
            "requester_user_id": current_user.user_id,
            "category": category,
            "subject": subject,
        },
    )
    support_request_id = result.lastrowid

    db.execute(
        text(
            """
            INSERT INTO support_request_messages
                (support_request_id, sender_user_id, message, is_internal, created_at)
            VALUES
                (:support_request_id, :sender_user_id, :message, FALSE, NOW(3))
            """
        ),
        {
            "support_request_id": support_request_id,
            "sender_user_id": current_user.user_id,
            "message": message_text,
        },
    )

    notify_role(
        db,
        "ADMINISTRATOR",
        event_code="SUPPORT_REQUEST_OPENED",
        title=f"New Support Request ({request_number})",
        message=f"{category.replace('_', ' ').title()}: {subject}",
        target_path=f"/admin/support?ticket={support_request_id}",
        entity_type="SUPPORT_REQUEST",
        entity_id=support_request_id,
        notification_type="INFO",
    )

    db.commit()

    return {
        "message": "Support request logged successfully.",
        "support_request_id": support_request_id,
        "request_number": request_number,
        "category": category,
        "subject": subject,
        "status": "OPEN",
    }


@router.post(
    "/support-requests/{support_request_id}/messages",
    status_code=status.HTTP_201_CREATED,
)
def add_support_reply(
    support_request_id: int,
    payload: SupportReplyCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_member(current_user, db)

    req_row = (
        db.execute(
            text(
                """
            SELECT support_request_id, status
            FROM support_requests
            WHERE support_request_id = :request_id
              AND requester_user_id = :user_id
            LIMIT 1
            """
            ),
            {"request_id": support_request_id, "user_id": current_user.user_id},
        )
        .mappings()
        .first()
    )

    if not req_row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Support request not found.",
        )

    if req_row["status"] == "CLOSED":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This support request is closed. Please open a new request.",
        )

    reply_text = payload.message.strip()
    if not reply_text:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reply message cannot be empty.",
        )

    res = db.execute(
        text(
            """
            INSERT INTO support_request_messages
                (support_request_id, sender_user_id, message, is_internal, created_at)
            VALUES
                (:request_id, :sender_user_id, :message, FALSE, NOW(3))
            """
        ),
        {
            "request_id": support_request_id,
            "sender_user_id": current_user.user_id,
            "message": reply_text,
        },
    )

    if req_row["status"] == "WAITING_FOR_MEMBER":
        db.execute(
            text(
                """
                UPDATE support_requests
                SET status = 'IN_PROGRESS', updated_at = NOW(3)
                WHERE support_request_id = :request_id
                """
            ),
            {"request_id": support_request_id},
        )
    else:
        db.execute(
            text(
                """
                UPDATE support_requests
                SET updated_at = NOW(3)
                WHERE support_request_id = :request_id
                """
            ),
            {"request_id": support_request_id},
        )

    notify_role(
        db,
        "ADMINISTRATOR",
        event_code="SUPPORT_REQUEST_REPLIED",
        title=f"Member Replied to Support Ticket (#{support_request_id})",
        message=reply_text[:200],
        target_path=f"/admin/support?ticket={support_request_id}",
        entity_type="SUPPORT_REQUEST",
        entity_id=support_request_id,
        notification_type="INFO",
    )

    db.commit()

    return {
        "support_request_message_id": res.lastrowid,
        "from_member": True,
        "message": reply_text,
    }
