import json
from datetime import date, datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.security import hash_secret, verify_secret
from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User

from .common import (
    EAT,
    _iso,
    _month_shift,
    _notification_category,
    _require_admin,
    _sidebar_counts,
    _to_float,
)

router = APIRouter()


# ---------- Schemas ----------
class AdminProfileUpdateRequest(BaseModel):
    display_name: str = Field(..., min_length=2, max_length=160)
    phone_e164: Optional[str] = Field(None, max_length=20)


class AdminPasswordChangeRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)




# ---------- Dashboard ----------
@router.get("/dashboard")
def get_admin_dashboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user, db)
    now_eat = datetime.now(EAT).replace(tzinfo=None)
    month_start = date(now_eat.year, now_eat.month, 1)

    counts = _sidebar_counts(db, current_user.user_id)

    new_members_this_month = int(
        db.execute(
            text(
                """
                SELECT COUNT(*)
                FROM members
                WHERE joined_on >= :month_start
                """
            ),
            {"month_start": month_start},
        ).scalar()
        or 0
    )

    total_savings_and_shares = _to_float(
        db.execute(
            text(
                """
                SELECT COALESCE(SUM(v.current_balance), 0)
                FROM v_member_account_balances v
                JOIN member_accounts ma ON ma.member_account_id = v.member_account_id
                WHERE ma.status IN ('ACTIVE', 'FROZEN')
                """
            )
        ).scalar()
    )

    outstanding_loans = _to_float(
        db.execute(
            text(
                """
                SELECT COALESCE(SUM(GREATEST(l.principal_approved - COALESCE(r.principal_repaid, 0), 0)), 0)
                FROM loans l
                LEFT JOIN v_loan_repayment_totals r ON r.loan_id = l.loan_id
                WHERE l.status IN ('ACTIVE', 'IN_ARREARS', 'DEFAULTED')
                """
            )
        ).scalar()
    )

    overdue_amount = _to_float(
        db.execute(
            text(
                """
                SELECT COALESCE(SUM(GREATEST(l.principal_approved - COALESCE(r.principal_repaid, 0), 0)), 0)
                FROM loans l
                LEFT JOIN v_loan_repayment_totals r ON r.loan_id = l.loan_id
                WHERE l.status IN ('IN_ARREARS', 'DEFAULTED')
                """
            )
        ).scalar()
    )

    par_percent = (
        round((overdue_amount / outstanding_loans) * 100, 2)
        if outstanding_loans > 0
        else 0.0
    )

    # Loan application pipeline counts
    status_rows = (
        db.execute(
            text(
                """
            SELECT status, COUNT(*) AS cnt
            FROM loan_applications
            WHERE status <> 'DRAFT'
            GROUP BY status
            """
            )
        )
        .mappings()
        .all()
    )
    by_status = {r["status"]: int(r["cnt"]) for r in status_rows}

    pending_review = (
        by_status.get("SUBMITTED", 0)
        + by_status.get("PENDING_REVIEW", 0)
        + by_status.get("MORE_INFO_NEEDED", 0)
    )
    under_appraisal = (
        by_status.get("UNDER_REVIEW", 0)
        + by_status.get("APPRAISAL_DRAFT", 0)
        + by_status.get("RETURNED_FOR_APPRAISAL", 0)
    )
    awaiting_committee = by_status.get("AWAITING_COMMITTEE", 0)
    approved = by_status.get("APPROVED", 0) + by_status.get("ADJUSTED", 0)
    declined = by_status.get("DECLINED", 0)
    pipeline_total = (
        pending_review + under_appraisal + awaiting_committee + approved + declined
    )

    def _pct(c: int) -> int:
        return round((c / pipeline_total) * 100) if pipeline_total > 0 else 0

    pipeline = [
        {
            "label": "Pending Review",
            "count": pending_review,
            "percent": _pct(pending_review),
            "bar_color": "bg-[#9B4500]",
        },
        {
            "label": "Under Appraisal",
            "count": under_appraisal,
            "percent": _pct(under_appraisal),
            "bar_color": "bg-[#006399]",
        },
        {
            "label": "Awaiting Committee",
            "count": awaiting_committee,
            "percent": _pct(awaiting_committee),
            "bar_color": "bg-[#1D5BB8]",
        },
        {
            "label": "Approved",
            "count": approved,
            "percent": _pct(approved),
            "bar_color": "bg-[#006D30]",
        },
        {
            "label": "Declined",
            "count": declined,
            "percent": _pct(declined),
            "bar_color": "bg-[#BF0715]",
        },
    ]

    # Monthly trend (last 6 months, in KSh millions)
    start_y, start_m = _month_shift(now_eat.year, now_eat.month, -5)
    trend_start = date(start_y, start_m, 1)
    trend_rows = (
        db.execute(
            text(
                """
            SELECT
                DATE_FORMAT(transaction_date, '%Y-%m') AS ym,
                SUM(CASE WHEN transaction_type IN ('CONTRIBUTION', 'SHARE_PURCHASE') THEN amount ELSE 0 END) AS savings_total,
                SUM(CASE WHEN transaction_type = 'LOAN_REPAYMENT' THEN amount ELSE 0 END) AS repayment_total
            FROM financial_transactions
            WHERE status = 'POSTED'
              AND transaction_date >= :trend_start
            GROUP BY DATE_FORMAT(transaction_date, '%Y-%m')
            """
            ),
            {"trend_start": trend_start},
        )
        .mappings()
        .all()
    )
    trend_map = {r["ym"]: r for r in trend_rows}

    monthly_trend = []
    for offset in range(-5, 1):
        y, m = _month_shift(now_eat.year, now_eat.month, offset)
        ym = f"{y:04d}-{m:02d}"
        month_label = date(y, m, 1).strftime("%b")
        row = trend_map.get(ym)
        monthly_trend.append(
            {
                "month": month_label,
                "year": y,
                "savings": round(_to_float(row["savings_total"]) / 1_000_000, 3)
                if row
                else 0.0,
                "repayments": round(_to_float(row["repayment_total"]) / 1_000_000, 3)
                if row
                else 0.0,
            }
        )

    # Recent activity from audit_logs
    audit_rows = (
        db.execute(
            text(
                """
            SELECT
                al.audit_log_id,
                al.action_code,
                al.entity_type,
                al.entity_id,
                al.reason,
                al.created_at,
                u.display_name AS actor_name
            FROM audit_logs al
            LEFT JOIN users u ON u.user_id = al.actor_user_id
            ORDER BY al.created_at DESC
            LIMIT 8
            """
            )
        )
        .mappings()
        .all()
    )

    recent_activity = [
        {
            "id": int(r["audit_log_id"]),
            "date": _iso(r["created_at"]),
            "activity": (r["action_code"] or "").replace("_", " ").title(),
            "reference": f"{r['entity_type']} #{r['entity_id']}"
            if r["entity_id"]
            else (r["entity_type"] or "System"),
            "detail": r["reason"] or "",
            "staff": r["actor_name"] or "System",
            "status": "Logged",
        }
        for r in audit_rows
    ]

    return {
        "kpis": {
            "active_members": counts["active_members"],
            "new_members_this_month": new_members_this_month,
            "total_savings_and_shares": round(total_savings_and_shares, 2),
            "outstanding_loans": round(outstanding_loans, 2),
            "active_loan_count": counts["active_loans"],
            "overdue_amount": round(overdue_amount, 2),
            "overdue_loan_count": counts["overdue_loans"],
            "par_percent": par_percent,
        },
        "pipeline_total": pipeline_total,
        "pipeline": pipeline,
        "monthly_trend": monthly_trend,
        "attention": {
            "pending_loan_apps": counts["loan_applications_queue"],
            "overdue_loans": counts["overdue_loans"],
            "overdue_amount": round(overdue_amount, 2),
            "pending_membership_apps": counts["pending_membership_apps"],
            "pending_reversals": counts["pending_reversals"],
            "pending_withdrawals": counts["pending_withdrawals"],
        },
        "recent_activity": recent_activity,
        "sidebar_counts": counts,
    }


# ---------- Notifications ----------
@router.get("/notifications")
def list_admin_notifications(
    unread_only: bool = Query(False),
    limit: int = Query(50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user, db)

    where_sql = "WHERE user_id = :uid"
    if unread_only:
        where_sql += " AND read_at IS NULL"

    rows = (
        db.execute(
            text(
                f"""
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
            {where_sql}
            ORDER BY created_at DESC
            LIMIT :limit
            """
            ),
            {"uid": current_user.user_id, "limit": limit},
        )
        .mappings()
        .all()
    )

    items = [
        {
            "id": int(r["notification_id"]),
            "event_code": r["event_code"],
            "type": r["notification_type"],
            "category": _notification_category(r["event_code"], r["entity_type"]),
            "title": r["title"],
            "message": r["message"],
            "target_path": r["target_path"] or "/admin/dashboard",
            "entity_type": r["entity_type"],
            "entity_id": int(r["entity_id"]) if r["entity_id"] is not None else None,
            "unread": r["read_at"] is None,
            "read_at": _iso(r["read_at"]),
            "created_at": _iso(r["created_at"]),
        }
        for r in rows
    ]

    unread_count = int(
        db.execute(
            text(
                """
                SELECT COUNT(*)
                FROM notifications
                WHERE user_id = :uid AND read_at IS NULL
                """
            ),
            {"uid": current_user.user_id},
        ).scalar()
        or 0
    )

    return {"items": items, "unread_count": unread_count}


@router.post("/notifications/{notification_id}/read")
def mark_admin_notification_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user, db)
    now_eat = datetime.now(EAT).replace(tzinfo=None)

    result = db.execute(
        text(
            """
            UPDATE notifications
            SET read_at = :now_eat
            WHERE notification_id = :nid AND user_id = :uid AND read_at IS NULL
            """
        ),
        {"now_eat": now_eat, "nid": notification_id, "uid": current_user.user_id},
    )
    if result.rowcount == 0:
        exists = db.execute(
            text(
                "SELECT notification_id FROM notifications WHERE notification_id = :nid AND user_id = :uid"
            ),
            {"nid": notification_id, "uid": current_user.user_id},
        ).scalar()
        if not exists:
            raise HTTPException(status_code=404, detail="Notification not found.")

    db.commit()
    return {"ok": True, "sidebar_counts": _sidebar_counts(db, current_user.user_id)}


@router.post("/notifications/read-all")
def mark_all_admin_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user, db)
    now_eat = datetime.now(EAT).replace(tzinfo=None)

    db.execute(
        text(
            """
            UPDATE notifications
            SET read_at = :now_eat
            WHERE user_id = :uid AND read_at IS NULL
            """
        ),
        {"now_eat": now_eat, "uid": current_user.user_id},
    )
    db.commit()
    return {"ok": True, "sidebar_counts": _sidebar_counts(db, current_user.user_id)}




# ---------- Admin Profile ----------
@router.get("/profile")
def get_admin_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user, db)

    row = (
        db.execute(
            text(
                """
                SELECT
                    u.user_id,
                    u.staff_number,
                    u.display_name,
                    u.email,
                    u.phone_e164,
                    u.staff_title,
                    u.mfa_required,
                    u.account_status,
                    u.last_login_at,
                    u.created_at,
                    b.branch_name
                FROM users u
                LEFT JOIN branches b ON b.branch_id = u.branch_id
                WHERE u.user_id = :uid
                """
            ),
            {"uid": current_user.user_id},
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="User profile not found.")

    role_rows = (
        db.execute(
            text(
                """
                SELECT r.role_name
                FROM user_roles ur
                JOIN roles r ON r.role_id = ur.role_id
                WHERE ur.user_id = :uid AND r.is_active = TRUE
                ORDER BY r.role_id ASC
                """
            ),
            {"uid": current_user.user_id},
        )
        .mappings()
        .all()
    )
    roles = [r["role_name"] for r in role_rows]

    activity_rows = (
        db.execute(
            text(
                """
                SELECT
                    audit_log_id,
                    action_code,
                    entity_type,
                    entity_id,
                    reason,
                    user_agent,
                    created_at
                FROM audit_logs
                WHERE actor_user_id = :uid
                ORDER BY created_at DESC
                LIMIT 6
                """
            ),
            {"uid": current_user.user_id},
        )
        .mappings()
        .all()
    )

    recent_activity = [
        {
            "id": int(a["audit_log_id"]),
            "action": a["reason"]
            or (a["action_code"] or "Action").replace("_", " ").title(),
            "entity": f"{a['entity_type']} #{a['entity_id']}"
            if a["entity_id"]
            else (a["entity_type"] or "System"),
            "device": a["user_agent"] or "Web Portal",
            "created_at": _iso(a["created_at"]),
        }
        for a in activity_rows
    ]

    return {
        "user_id": int(row["user_id"]),
        "staff_number": row["staff_number"] or "—",
        "display_name": row["display_name"],
        "email": row["email"] or "",
        "phone_e164": row["phone_e164"] or "",
        "staff_title": row["staff_title"] or (roles[0] if roles else "Administrator"),
        "branch_name": row["branch_name"] or "Head Office",
        "roles": roles,
        "mfa_required": bool(row["mfa_required"]),
        "account_status": row["account_status"],
        "last_login_at": _iso(row["last_login_at"]),
        "created_at": _iso(row["created_at"]),
        "recent_activity": recent_activity,
    }


@router.put("/profile")
def update_admin_profile(
    payload: AdminProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user, db)

    new_name = payload.display_name.strip()
    new_phone = (payload.phone_e164 or "").strip() or None

    existing = (
        db.execute(
            text("SELECT display_name, phone_e164 FROM users WHERE user_id = :uid"),
            {"uid": current_user.user_id},
        )
        .mappings()
        .first()
    )
    if not existing:
        raise HTTPException(status_code=404, detail="User profile not found.")

    db.execute(
        text(
            """
            UPDATE users
            SET display_name = :display_name,
                phone_e164 = :phone_e164
            WHERE user_id = :uid
            """
        ),
        {
            "display_name": new_name,
            "phone_e164": new_phone,
            "uid": current_user.user_id,
        },
    )

    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id, before_data, after_data, reason
            ) VALUES (
                :uid, 'PROFILE_UPDATED', 'users', :uid, :before_data, :after_data, 'Administrator updated own profile details.'
            )
            """
        ),
        {
            "uid": current_user.user_id,
            "before_data": json.dumps(
                {
                    "display_name": existing["display_name"],
                    "phone_e164": existing["phone_e164"],
                }
            ),
            "after_data": json.dumps(
                {
                    "display_name": new_name,
                    "phone_e164": new_phone,
                }
            ),
        },
    )

    db.commit()
    return {
        "ok": True,
        "display_name": new_name,
        "phone_e164": new_phone or "",
    }


@router.post("/profile/password")
def change_admin_password(
    payload: AdminPasswordChangeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user, db)

    if payload.new_password != payload.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="New passwords do not match.",
        )

    if payload.new_password == payload.current_password:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="New password must be different from your current password.",
        )

    row = (
        db.execute(
            text(
                """
                SELECT user_id, password_hash
                FROM users
                WHERE user_id = :uid AND user_type = 'STAFF'
                """
            ),
            {"uid": current_user.user_id},
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Staff account not found.")

    if not verify_secret(payload.current_password, row["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )

    new_hash = hash_secret(payload.new_password)

    db.execute(
        text(
            """
            UPDATE users
            SET password_hash = :new_hash
            WHERE user_id = :uid
            """
        ),
        {"new_hash": new_hash, "uid": current_user.user_id},
    )

    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id, reason
            ) VALUES (
                :uid, 'PASSWORD_CHANGED', 'users', :uid, 'Administrator changed account password.'
            )
            """
        ),
        {"uid": current_user.user_id},
    )

    db.commit()
    return {"ok": True, "message": "Password updated successfully."}


