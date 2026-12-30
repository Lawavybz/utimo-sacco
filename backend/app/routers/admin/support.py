import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User

from .common import _iso, _require_admin

router = APIRouter()

VALID_STATUSES = {
    "OPEN",
    "IN_PROGRESS",
    "WAITING_FOR_MEMBER",
    "RESOLVED",
    "CLOSED",
}


class AdminSupportReplyRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    is_internal: bool = False
    new_status: Optional[str] = None


class AdminSupportStatusRequest(BaseModel):
    status: str = Field(..., min_length=2, max_length=40)
    assign_to_me: bool = True


def _full_name(first: Optional[str], middle: Optional[str], last: Optional[str]) -> str:
    return " ".join(p for p in [first, middle, last] if p and str(p).strip()).strip()


def _notify_user(
    db: Session,
    user_id: int,
    event_code: str,
    title: str,
    message: str,
    target_path: str,
    entity_type: str,
    entity_id: int,
    notification_type: str = "INFO",
) -> None:
    db.execute(
        text(
            """
            INSERT INTO notifications (
                user_id, event_code, notification_type, title, message,
                target_path, entity_type, entity_id, created_at
            ) VALUES (
                :uid, :ecode, :ntype, :title, :msg,
                :tpath, :etype, :eid, NOW(3)
            )
            """
        ),
        {
            "uid": user_id,
            "ecode": event_code,
            "ntype": notification_type,
            "title": title[:180],
            "msg": message[:1000],
            "tpath": target_path,
            "etype": entity_type,
            "eid": entity_id,
        },
    )


def _log_audit(
    db: Session,
    actor_user_id: int,
    action_code: str,
    entity_type: str,
    entity_id: int,
    after_data: dict,
    reason: Optional[str] = None,
) -> None:
    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id,
                after_data, reason, created_at
            ) VALUES (
                :uid, :acode, :etype, :eid, :adata, :reason, NOW(3)
            )
            """
        ),
        {
            "uid": actor_user_id,
            "acode": action_code,
            "etype": entity_type,
            "eid": entity_id,
            "adata": json.dumps(after_data),
            "reason": (reason or "")[:1000] or None,
        },
    )


@router.get("/support-requests")
def list_admin_support_requests(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    counts_rows = (
        db.execute(
            text("SELECT status, COUNT(*) AS cnt FROM support_requests GROUP BY status")
        )
        .mappings()
        .all()
    )
    counts_map = {r["status"]: int(r["cnt"]) for r in counts_rows}
    summary = {
        "total": sum(counts_map.values()),
        "open": counts_map.get("OPEN", 0),
        "in_progress": counts_map.get("IN_PROGRESS", 0),
        "waiting_for_member": counts_map.get("WAITING_FOR_MEMBER", 0),
        "resolved": counts_map.get("RESOLVED", 0),
        "closed": counts_map.get("CLOSED", 0),
    }

    where_clauses = ["1=1"]
    params: dict = {}

    if status_filter and status_filter.strip().upper() in VALID_STATUSES:
        where_clauses.append("sr.status = :st")
        params["st"] = status_filter.strip().upper()

    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        where_clauses.append(
            """
            (
                sr.request_number LIKE :s
                OR sr.subject LIKE :s
                OR u.display_name LIKE :s
                OR COALESCE(m.member_number, '') LIKE :s
                OR COALESCE(m.phone_e164, '') LIKE :s
            )
            """
        )

    where_sql = " AND ".join(where_clauses)

    rows = (
        db.execute(
            text(
                f"""
                SELECT sr.support_request_id,
                       sr.request_number,
                       sr.requester_user_id,
                       sr.category,
                       sr.subject,
                       sr.status,
                       sr.assigned_to_user_id,
                       sr.created_at,
                       sr.updated_at,
                       u.display_name AS requester_name,
                       m.member_number,
                       m.phone_e164 AS member_phone,
                       m.email AS member_email,
                       a.display_name AS assignee_name,
                       (
                           SELECT COUNT(*)
                           FROM support_request_messages srm
                           WHERE srm.support_request_id = sr.support_request_id
                       ) AS message_count,
                       (
                           SELECT srm2.message
                           FROM support_request_messages srm2
                           WHERE srm2.support_request_id = sr.support_request_id
                           ORDER BY srm2.created_at DESC, srm2.support_request_message_id DESC
                           LIMIT 1
                       ) AS last_message
                FROM support_requests sr
                JOIN users u ON u.user_id = sr.requester_user_id
                LEFT JOIN members m ON m.member_id = u.member_id
                LEFT JOIN users a ON a.user_id = sr.assigned_to_user_id
                WHERE {where_sql}
                ORDER BY
                    FIELD(sr.status, 'OPEN', 'IN_PROGRESS', 'WAITING_FOR_MEMBER', 'RESOLVED', 'CLOSED'),
                    sr.updated_at DESC,
                    sr.support_request_id DESC
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    items = [
        {
            "support_request_id": int(r["support_request_id"]),
            "request_number": r["request_number"],
            "category": r["category"],
            "subject": r["subject"],
            "status": r["status"],
            "requester_user_id": int(r["requester_user_id"]),
            "requester_name": r["requester_name"],
            "member_number": r["member_number"],
            "member_phone": r["member_phone"],
            "member_email": r["member_email"],
            "assigned_to_user_id": int(r["assigned_to_user_id"])
            if r["assigned_to_user_id"]
            else None,
            "assignee_name": r["assignee_name"],
            "message_count": int(r["message_count"] or 0),
            "last_message": (r["last_message"] or "")[:140],
            "created_at": _iso(r["created_at"]),
            "updated_at": _iso(r["updated_at"]),
        }
        for r in rows
    ]

    return {"summary": summary, "items": items}


@router.get("/support-requests/{support_request_id}")
def get_admin_support_request_detail(
    support_request_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    req = (
        db.execute(
            text(
                """
                SELECT sr.support_request_id,
                       sr.request_number,
                       sr.requester_user_id,
                       sr.category,
                       sr.subject,
                       sr.status,
                       sr.assigned_to_user_id,
                       sr.created_at,
                       sr.updated_at,
                       u.display_name AS requester_name,
                       m.member_number,
                       m.phone_e164 AS member_phone,
                       m.email AS member_email,
                       a.display_name AS assignee_name
                FROM support_requests sr
                JOIN users u ON u.user_id = sr.requester_user_id
                LEFT JOIN members m ON m.member_id = u.member_id
                LEFT JOIN users a ON a.user_id = sr.assigned_to_user_id
                WHERE sr.support_request_id = :rid
                LIMIT 1
                """
            ),
            {"rid": support_request_id},
        )
        .mappings()
        .first()
    )
    if not req:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Support request not found.",
        )

    msgs = (
        db.execute(
            text(
                """
                SELECT srm.support_request_message_id,
                       srm.sender_user_id,
                       srm.message,
                       srm.is_internal,
                       srm.created_at,
                       u.display_name AS sender_name,
                       u.user_type AS sender_type
                FROM support_request_messages srm
                JOIN users u ON u.user_id = srm.sender_user_id
                WHERE srm.support_request_id = :rid
                ORDER BY srm.created_at ASC, srm.support_request_message_id ASC
                """
            ),
            {"rid": support_request_id},
        )
        .mappings()
        .all()
    )

    return {
        "support_request_id": int(req["support_request_id"]),
        "request_number": req["request_number"],
        "category": req["category"],
        "subject": req["subject"],
        "status": req["status"],
        "requester_user_id": int(req["requester_user_id"]),
        "requester_name": req["requester_name"],
        "member_number": req["member_number"],
        "member_phone": req["member_phone"],
        "member_email": req["member_email"],
        "assigned_to_user_id": int(req["assigned_to_user_id"])
        if req["assigned_to_user_id"]
        else None,
        "assignee_name": req["assignee_name"],
        "created_at": _iso(req["created_at"]),
        "updated_at": _iso(req["updated_at"]),
        "messages": [
            {
                "support_request_message_id": int(m["support_request_message_id"]),
                "sender_user_id": int(m["sender_user_id"]),
                "sender_name": m["sender_name"],
                "sender_type": m["sender_type"],
                "message": m["message"],
                "is_internal": bool(m["is_internal"]),
                "created_at": _iso(m["created_at"]),
            }
            for m in msgs
        ],
    }


@router.post(
    "/support-requests/{support_request_id}/messages",
    status_code=status.HTTP_201_CREATED,
)
def admin_reply_support_request(
    support_request_id: int,
    payload: AdminSupportReplyRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    req = (
        db.execute(
            text(
                """
                SELECT support_request_id, request_number, requester_user_id, subject, status
                FROM support_requests
                WHERE support_request_id = :rid
                LIMIT 1
                """
            ),
            {"rid": support_request_id},
        )
        .mappings()
        .first()
    )
    if not req:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Support request not found.",
        )

    msg_text = payload.message.strip()
    if not msg_text:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Message cannot be empty.",
        )

    next_status = req["status"]
    if payload.new_status:
        candidate = payload.new_status.strip().upper()
        if candidate not in VALID_STATUSES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid status '{payload.new_status}'.",
            )
        next_status = candidate
    elif not payload.is_internal and req["status"] in ("OPEN", "IN_PROGRESS"):
        next_status = "WAITING_FOR_MEMBER"

    res = db.execute(
        text(
            """
            INSERT INTO support_request_messages (
                support_request_id, sender_user_id, message, is_internal, created_at
            ) VALUES (
                :rid, :uid, :msg, :internal, NOW(3)
            )
            """
        ),
        {
            "rid": support_request_id,
            "uid": current_user.user_id,
            "msg": msg_text,
            "internal": bool(payload.is_internal),
        },
    )
    msg_id = int(res.lastrowid)

    db.execute(
        text(
            """
            UPDATE support_requests
            SET status = :st,
                assigned_to_user_id = COALESCE(assigned_to_user_id, :uid),
                updated_at = NOW(3)
            WHERE support_request_id = :rid
            """
        ),
        {"st": next_status, "uid": current_user.user_id, "rid": support_request_id},
    )

    if not payload.is_internal:
        _notify_user(
            db=db,
            user_id=int(req["requester_user_id"]),
            event_code="SUPPORT_REQUEST_REPLIED",
            title=f"Reply on {req['request_number']}",
            message=f"{current_user.display_name} replied to '{req['subject']}': {msg_text[:180]}",
            target_path="/member/help",
            entity_type="SUPPORT_REQUEST",
            entity_id=support_request_id,
            notification_type="INFO",
        )

    _log_audit(
        db=db,
        actor_user_id=current_user.user_id,
        action_code="ADMIN_SUPPORT_NOTE"
        if payload.is_internal
        else "ADMIN_SUPPORT_REPLY",
        entity_type="support_requests",
        entity_id=support_request_id,
        after_data={
            "request_number": req["request_number"],
            "message_id": msg_id,
            "is_internal": bool(payload.is_internal),
            "status": next_status,
        },
        reason=msg_text[:200],
    )

    db.commit()

    return {
        "support_request_message_id": msg_id,
        "support_request_id": support_request_id,
        "status": next_status,
        "is_internal": bool(payload.is_internal),
    }


@router.patch("/support-requests/{support_request_id}/status")
def admin_update_support_status(
    support_request_id: int,
    payload: AdminSupportStatusRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    new_status = payload.status.strip().upper()
    if new_status not in VALID_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid status '{payload.status}'.",
        )

    req = (
        db.execute(
            text(
                """
                SELECT support_request_id, request_number, requester_user_id, subject, status
                FROM support_requests
                WHERE support_request_id = :rid
                LIMIT 1
                """
            ),
            {"rid": support_request_id},
        )
        .mappings()
        .first()
    )
    if not req:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Support request not found.",
        )

    if payload.assign_to_me:
        db.execute(
            text(
                """
                UPDATE support_requests
                SET status = :st,
                    assigned_to_user_id = :uid,
                    updated_at = NOW(3)
                WHERE support_request_id = :rid
                """
            ),
            {"st": new_status, "uid": current_user.user_id, "rid": support_request_id},
        )
    else:
        db.execute(
            text(
                """
                UPDATE support_requests
                SET status = :st, updated_at = NOW(3)
                WHERE support_request_id = :rid
                """
            ),
            {"st": new_status, "rid": support_request_id},
        )

    if new_status in ("RESOLVED", "CLOSED") and req["status"] != new_status:
        _notify_user(
            db=db,
            user_id=int(req["requester_user_id"]),
            event_code=f"SUPPORT_REQUEST_{new_status}",
            title=f"Support Request {new_status.title()} ({req['request_number']})",
            message=f"Your request '{req['subject']}' has been marked as {new_status.title()} by {current_user.display_name}.",
            target_path="/member/help",
            entity_type="SUPPORT_REQUEST",
            entity_id=support_request_id,
            notification_type="SUCCESS" if new_status == "RESOLVED" else "INFO",
        )

    _log_audit(
        db=db,
        actor_user_id=current_user.user_id,
        action_code="ADMIN_SUPPORT_STATUS_UPDATED",
        entity_type="support_requests",
        entity_id=support_request_id,
        after_data={
            "request_number": req["request_number"],
            "from_status": req["status"],
            "to_status": new_status,
        },
    )

    db.commit()

    return {
        "support_request_id": support_request_id,
        "status": new_status,
        "assigned_to_user_id": current_user.user_id if payload.assign_to_me else None,
    }
