import json
import hashlib
import mimetypes
import secrets
import uuid
from pathlib import Path
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routers.auth import get_current_user, get_user_roles
from models import User
from app.core.security import hash_secret, verify_secret
from app.core.notifications import notify_role
from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from app.core.otp_sender import mask_email, send_member_welcome_email

router = APIRouter(prefix="/api/admin", tags=["Admin Console"])

ADMIN_ROLES = {"ADMINISTRATOR"}
EAT = timezone(timedelta(hours=3), name="EAT")


# ---------- Schemas ----------
class LendingPolicyUpdateRequest(BaseModel):
    annual_interest_rate: float = Field(..., ge=0, le=100)
    maximum_savings_multiplier: Optional[float] = Field(None, ge=0, le=50)
    minimum_amount: Optional[float] = Field(None, ge=0)
    maximum_amount: Optional[float] = Field(None, ge=0)
    minimum_term_months: Optional[int] = Field(None, ge=1, le=240)
    maximum_term_months: Optional[int] = Field(None, ge=1, le=240)
    required_guarantor_count: int = Field(..., ge=0, le=20)
    guarantor_can_have_active_loan: Optional[bool] = None
    processing_fee: Optional[float] = Field(None, ge=0)
    insurance_fee: Optional[float] = Field(None, ge=0)
    eligibility_wait_days: Optional[int] = Field(None, ge=0, le=3650)
    interest_method: Optional[str] = Field(None, max_length=32)
    repayment_frequency: Optional[str] = Field(None, max_length=32)
    reason: Optional[str] = Field(None, max_length=1000)


class AdminProfileUpdateRequest(BaseModel):
    display_name: str = Field(..., min_length=2, max_length=160)
    phone_e164: Optional[str] = Field(None, max_length=20)


class AdminPasswordChangeRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)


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


# ---------- Lending Policies ----------
@router.get("/loans/policies")
def list_lending_policies(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user, db)

    rows = (
        db.execute(
            text(
                """
            SELECT
                lp.loan_product_id,
                lp.product_code,
                lp.product_name,
                lp.description,
                lp.is_active,
                lpv.loan_product_version_id,
                lpv.version_number,
                lpv.minimum_amount,
                lpv.maximum_amount,
                lpv.maximum_savings_multiplier,
                lpv.annual_interest_rate,
                lpv.interest_method,
                lpv.minimum_term_months,
                lpv.maximum_term_months,
                lpv.repayment_frequency,
                lpv.required_guarantor_count,
                lpv.guarantor_can_have_active_loan,
                lpv.processing_fee,
                lpv.insurance_fee,
                lpv.eligibility_wait_days,
                lpv.effective_from,
                lpv.effective_to
            FROM loan_products lp
            LEFT JOIN loan_product_versions lpv
              ON lpv.loan_product_version_id = (
                  SELECT v2.loan_product_version_id
                  FROM loan_product_versions v2
                  WHERE v2.loan_product_id = lp.loan_product_id
                    AND (v2.effective_to IS NULL OR v2.effective_to >= CURDATE())
                  ORDER BY v2.version_number DESC
                  LIMIT 1
              )
            ORDER BY lp.loan_product_id ASC
            """
            )
        )
        .mappings()
        .all()
    )

    return {
        "items": [
            {
                "loan_product_id": int(r["loan_product_id"]),
                "product_code": r["product_code"],
                "product_name": r["product_name"],
                "description": r["description"] or "",
                "is_active": bool(r["is_active"]),
                "loan_product_version_id": int(r["loan_product_version_id"])
                if r["loan_product_version_id"]
                else None,
                "version_number": int(r["version_number"])
                if r["version_number"]
                else 0,
                "minimum_amount": _to_float(r["minimum_amount"]),
                "maximum_amount": _to_float(r["maximum_amount"])
                if r["maximum_amount"] is not None
                else None,
                "maximum_savings_multiplier": _to_float(r["maximum_savings_multiplier"])
                if r["maximum_savings_multiplier"] is not None
                else None,
                "annual_interest_rate": _to_float(r["annual_interest_rate"]),
                "interest_method": r["interest_method"] or "REDUCING_BALANCE",
                "minimum_term_months": int(r["minimum_term_months"] or 1),
                "maximum_term_months": int(r["maximum_term_months"])
                if r["maximum_term_months"] is not None
                else None,
                "repayment_frequency": r["repayment_frequency"] or "MONTHLY",
                "required_guarantor_count": int(r["required_guarantor_count"] or 0),
                "guarantor_can_have_active_loan": bool(
                    r["guarantor_can_have_active_loan"]
                ),
                "processing_fee": _to_float(r["processing_fee"]),
                "insurance_fee": _to_float(r["insurance_fee"]),
                "eligibility_wait_days": int(r["eligibility_wait_days"] or 0),
                "effective_from": _iso(r["effective_from"]),
                "effective_to": _iso(r["effective_to"]),
            }
            for r in rows
        ]
    }


@router.put("/loans/policies/{loan_product_id}")
def update_lending_policy(
    loan_product_id: int,
    payload: LendingPolicyUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user, db)
    today = datetime.now(EAT).date()

    product = (
        db.execute(
            text(
                "SELECT loan_product_id, product_code, product_name FROM loan_products WHERE loan_product_id = :pid"
            ),
            {"pid": loan_product_id},
        )
        .mappings()
        .first()
    )
    if not product:
        raise HTTPException(status_code=404, detail="Loan product not found.")

    latest = (
        db.execute(
            text(
                """
            SELECT *
            FROM loan_product_versions
            WHERE loan_product_id = :pid
            ORDER BY version_number DESC
            LIMIT 1
            """
            ),
            {"pid": loan_product_id},
        )
        .mappings()
        .first()
    )

    next_version = (int(latest["version_number"]) + 1) if latest else 1
    min_amount = (
        payload.minimum_amount
        if payload.minimum_amount is not None
        else (_to_float(latest["minimum_amount"]) if latest else 0.0)
    )
    max_amount = (
        payload.maximum_amount
        if payload.maximum_amount is not None
        else (
            _to_float(latest["maximum_amount"])
            if latest and latest["maximum_amount"] is not None
            else None
        )
    )
    if max_amount is not None and max_amount < min_amount:
        raise HTTPException(
            status_code=422,
            detail="Maximum amount must be greater than or equal to minimum amount.",
        )

    min_term = (
        payload.minimum_term_months
        if payload.minimum_term_months is not None
        else (int(latest["minimum_term_months"]) if latest else 1)
    )
    max_term = (
        payload.maximum_term_months
        if payload.maximum_term_months is not None
        else (
            int(latest["maximum_term_months"])
            if latest and latest["maximum_term_months"] is not None
            else None
        )
    )
    if max_term is not None and max_term < min_term:
        raise HTTPException(
            status_code=422,
            detail="Maximum term must be greater than or equal to minimum term.",
        )

    multiplier = (
        payload.maximum_savings_multiplier
        if payload.maximum_savings_multiplier is not None
        else (
            _to_float(latest["maximum_savings_multiplier"])
            if latest and latest["maximum_savings_multiplier"] is not None
            else None
        )
    )
    interest_method = (
        payload.interest_method
        or (latest["interest_method"] if latest else "REDUCING_BALANCE")
    ).upper()
    if interest_method not in {"FLAT", "REDUCING_BALANCE", "FIXED_FEE", "OTHER"}:
        raise HTTPException(status_code=422, detail="Invalid interest method.")

    repayment_frequency = (
        payload.repayment_frequency
        or (latest["repayment_frequency"] if latest else "DAILY")
    ).upper()
    if repayment_frequency not in {"DAILY", "WEEKLY", "MONTHLY", "OTHER"}:
        raise HTTPException(status_code=422, detail="Invalid repayment frequency.")

    guarantor_active = (
        payload.guarantor_can_have_active_loan
        if payload.guarantor_can_have_active_loan is not None
        else (bool(latest["guarantor_can_have_active_loan"]) if latest else False)
    )
    processing_fee = (
        payload.processing_fee
        if payload.processing_fee is not None
        else (_to_float(latest["processing_fee"]) if latest else 0.0)
    )
    insurance_fee = (
        payload.insurance_fee
        if payload.insurance_fee is not None
        else (_to_float(latest["insurance_fee"]) if latest else 0.0)
    )
    wait_days = (
        payload.eligibility_wait_days
        if payload.eligibility_wait_days is not None
        else (int(latest["eligibility_wait_days"]) if latest else 0)
    )

    # Close previous open version safely (preserve ck_loan_product_dates: effective_to >= effective_from)
    if latest and latest["effective_to"] is None:
        close_date = max(today, latest["effective_from"])
        db.execute(
            text(
                """
                UPDATE loan_product_versions
                SET effective_to = :close_date
                WHERE loan_product_version_id = :vid
                """
            ),
            {"close_date": close_date, "vid": latest["loan_product_version_id"]},
        )

    db.execute(
        text(
            """
            INSERT INTO loan_product_versions (
                loan_product_id,
                version_number,
                minimum_amount,
                maximum_amount,
                maximum_savings_multiplier,
                annual_interest_rate,
                interest_method,
                minimum_term_months,
                maximum_term_months,
                repayment_frequency,
                required_guarantor_count,
                guarantor_can_have_active_loan,
                processing_fee,
                insurance_fee,
                eligibility_wait_days,
                effective_from,
                created_by_user_id
            ) VALUES (
                :pid,
                :version_number,
                :min_amount,
                :max_amount,
                :multiplier,
                :rate,
                :interest_method,
                :min_term,
                :max_term,
                :repayment_frequency,
                :guarantors,
                :guarantor_active,
                :processing_fee,
                :insurance_fee,
                :wait_days,
                :effective_from,
                :uid
            )
            """
        ),
        {
            "pid": loan_product_id,
            "version_number": next_version,
            "min_amount": min_amount,
            "max_amount": max_amount,
            "multiplier": multiplier,
            "rate": payload.annual_interest_rate,
            "interest_method": interest_method,
            "min_term": min_term,
            "max_term": max_term,
            "repayment_frequency": repayment_frequency,
            "guarantors": payload.required_guarantor_count,
            "guarantor_active": guarantor_active,
            "processing_fee": processing_fee,
            "insurance_fee": insurance_fee,
            "wait_days": wait_days,
            "effective_from": today,
            "uid": current_user.user_id,
        },
    )

    before_data = (
        {
            "version_number": int(latest["version_number"]),
            "annual_interest_rate": _to_float(latest["annual_interest_rate"]),
            "maximum_savings_multiplier": _to_float(
                latest["maximum_savings_multiplier"]
            )
            if latest["maximum_savings_multiplier"] is not None
            else None,
            "maximum_amount": _to_float(latest["maximum_amount"])
            if latest["maximum_amount"] is not None
            else None,
            "maximum_term_months": int(latest["maximum_term_months"])
            if latest["maximum_term_months"] is not None
            else None,
            "required_guarantor_count": int(latest["required_guarantor_count"]),
        }
        if latest
        else None
    )

    after_data = {
        "version_number": next_version,
        "annual_interest_rate": payload.annual_interest_rate,
        "maximum_savings_multiplier": multiplier,
        "maximum_amount": max_amount,
        "maximum_term_months": max_term,
        "required_guarantor_count": payload.required_guarantor_count,
    }

    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id, before_data, after_data, reason
            ) VALUES (
                :uid, 'LOAN_POLICY_UPDATED', 'loan_products', :pid, :before_data, :after_data, :reason
            )
            """
        ),
        {
            "uid": current_user.user_id,
            "pid": loan_product_id,
            "before_data": json.dumps(before_data) if before_data else None,
            "after_data": json.dumps(after_data),
            "reason": payload.reason
            or f"Updated lending policy terms for {product['product_name']}.",
        },
    )

    for role_code, target_path in (
        ("CREDIT_OFFICER", "/officer/dashboard"),
        ("CREDIT_COMMITTEE", "/committee/dashboard"),
    ):
        notify_role(
            db,
            role_code,
            event_code="LOAN_POLICY_UPDATED",
            title=f"Lending Policy Updated ({product['product_name']})",
            message=f"{current_user.display_name} published policy version {next_version} for {product['product_name']}.",
            target_path=target_path,
            entity_type="loan_products",
            entity_id=loan_product_id,
            notification_type="INFO",
        )

    db.commit()
    return {"ok": True, "version_number": next_version}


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


# ---------- Operational & Regulatory Reports ----------
def _fmt_ksh(value: float) -> str:
    amount = round(_to_float(value), 2)
    if amount.is_integer():
        return f"KSh {int(amount):,}"
    return f"KSh {amount:,.2f}"


def _fmt_pct(value: Optional[float], decimals: int = 2) -> str:
    if value is None:
        return "—"
    return f"{_to_float(value):.{decimals}f}%"


def _month_range(
    start_date: date, end_date: date, max_months: int = 6
) -> list[tuple[int, int]]:
    months: list[tuple[int, int]] = []
    year, month = start_date.year, start_date.month
    while (year, month) <= (end_date.year, end_date.month):
        months.append((year, month))
        if month == 12:
            year += 1
            month = 1
        else:
            month += 1
    if len(months) > max_months:
        return months[-max_months:]
    return months


def _parse_report_dates(
    date_from: Optional[str], date_to: Optional[str]
) -> tuple[date, date]:
    today = datetime.now(EAT).date()
    default_from = today - timedelta(days=90)
    try:
        start = date.fromisoformat(date_from) if date_from else default_from
        end = date.fromisoformat(date_to) if date_to else today
    except ValueError:
        raise HTTPException(
            status_code=422,
            detail="Invalid date format. Use YYYY-MM-DD.",
        )
    if start > end:
        raise HTTPException(
            status_code=422,
            detail="Date From cannot be after Date To.",
        )
    return start, end


@router.get("/reports")
def get_admin_report(
    tab: str = Query("loans", pattern="^(members|savings|loans|financial|risk)$"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    product_id: Optional[int] = Query(None, ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)
    start_date, end_date = _parse_report_dates(date_from, date_to)
    params = {"date_from": start_date.isoformat(), "date_to": end_date.isoformat()}

    # Loan products for the filter dropdown
    product_rows = (
        db.execute(
            text(
                """
                SELECT loan_product_id, product_name
                FROM loan_products
                WHERE is_active = TRUE
                ORDER BY product_name ASC
                """
            )
        )
        .mappings()
        .all()
    )
    loan_products = [
        {
            "loan_product_id": int(r["loan_product_id"]),
            "product_name": r["product_name"],
        }
        for r in product_rows
    ]
    product_label = "All Loan Products"
    if product_id is not None:
        matched = next(
            (p for p in loan_products if p["loan_product_id"] == product_id), None
        )
        product_label = matched["product_name"] if matched else f"Product #{product_id}"

    # Staff display name for "Prepared by"
    staff_row = (
        db.execute(
            text("SELECT display_name FROM users WHERE user_id = :uid"),
            {"uid": current_user.user_id},
        )
        .mappings()
        .first()
    )
    prepared_by = (
        f"{staff_row['display_name']} (Admin)"
        if staff_row and staff_row["display_name"]
        else "Administrator"
    )
    generated_at = datetime.now(EAT).strftime("%d %b %Y, %H:%M EAT")

    title = ""
    columns: list[str] = []
    rows: list[list[str]] = []
    totals: list[str] = []

    if tab == "members":
        title = "Member Growth & Group Distribution"
        columns = [
            "Branch / Group",
            "Total Members",
            "Active",
            "New (Period)",
            "Total Savings",
        ]
        result = (
            db.execute(
                text(
                    """
                    SELECT
                        COALESCE(b.branch_name, 'Unassigned') AS group_name,
                        COUNT(DISTINCT m.member_id) AS total_members,
                        COUNT(DISTINCT CASE WHEN m.status = 'ACTIVE' THEN m.member_id END) AS active_members,
                        COUNT(DISTINCT CASE WHEN m.joined_on BETWEEN :date_from AND :date_to THEN m.member_id END) AS new_members,
                        COALESCE(SUM(bal.savings_balance), 0) AS total_savings
                    FROM members m
                    LEFT JOIN branches b ON b.branch_id = m.branch_id
                    LEFT JOIN (
                        SELECT
                            ma.member_id,
                            COALESCE(SUM(
                                CASE
                                    WHEN ft.status = 'POSTED' AND DATE(ft.transaction_date) <= :date_to
                                        THEN CASE WHEN e.direction = 'CREDIT' THEN e.amount ELSE -e.amount END
                                    ELSE 0
                                END
                            ), 0) AS savings_balance
                        FROM member_accounts ma
                        LEFT JOIN member_account_entries e ON e.member_account_id = ma.member_account_id
                        LEFT JOIN financial_transactions ft ON ft.financial_transaction_id = e.financial_transaction_id
                        GROUP BY ma.member_id
                    ) bal ON bal.member_id = m.member_id
                    WHERE m.joined_on <= :date_to
                    GROUP BY COALESCE(b.branch_name, 'Unassigned')
                    ORDER BY total_members DESC, group_name ASC
                    """
                ),
                params,
            )
            .mappings()
            .all()
        )
        t_members = t_active = t_new = 0
        t_savings = 0.0
        for r in result:
            tm = int(r["total_members"] or 0)
            am = int(r["active_members"] or 0)
            nm = int(r["new_members"] or 0)
            sv = _to_float(r["total_savings"])
            t_members += tm
            t_active += am
            t_new += nm
            t_savings += sv
            rows.append(
                [r["group_name"], f"{tm:,}", f"{am:,}", f"{nm:,}", _fmt_ksh(sv)]
            )
        totals = [
            "Total",
            f"{t_members:,}",
            f"{t_active:,}",
            f"{t_new:,}",
            _fmt_ksh(t_savings),
        ]

    elif tab == "savings":
        title = "Savings & Share Capital Summary"
        columns = [
            "Product",
            "Accounts",
            "Opening Balance",
            "Period Deposits",
            "Closing Balance",
        ]
        result = (
            db.execute(
                text(
                    """
                    SELECT
                        sp.product_name,
                        COUNT(DISTINCT CASE WHEN ma.opened_on <= :date_to AND ma.status <> 'CLOSED' THEN ma.member_account_id END) AS account_count,
                        COALESCE(SUM(
                            CASE
                                WHEN ft.status = 'POSTED' AND DATE(ft.transaction_date) < :date_from
                                    THEN CASE WHEN e.direction = 'CREDIT' THEN e.amount ELSE -e.amount END
                                ELSE 0
                            END
                        ), 0) AS opening_balance,
                        COALESCE(SUM(
                            CASE
                                WHEN ft.status = 'POSTED'
                                     AND e.direction = 'CREDIT'
                                     AND DATE(ft.transaction_date) BETWEEN :date_from AND :date_to
                                    THEN e.amount
                                ELSE 0
                            END
                        ), 0) AS period_deposits,
                        COALESCE(SUM(
                            CASE
                                WHEN ft.status = 'POSTED' AND DATE(ft.transaction_date) <= :date_to
                                    THEN CASE WHEN e.direction = 'CREDIT' THEN e.amount ELSE -e.amount END
                                ELSE 0
                            END
                        ), 0) AS closing_balance
                    FROM savings_products sp
                    LEFT JOIN member_accounts ma ON ma.savings_product_id = sp.savings_product_id
                    LEFT JOIN member_account_entries e ON e.member_account_id = ma.member_account_id
                    LEFT JOIN financial_transactions ft ON ft.financial_transaction_id = e.financial_transaction_id
                    WHERE sp.is_active = TRUE
                    GROUP BY sp.savings_product_id, sp.product_name
                    ORDER BY sp.savings_product_id ASC
                    """
                ),
                params,
            )
            .mappings()
            .all()
        )
        t_accts = 0
        t_open = t_dep = t_close = 0.0
        for r in result:
            ac = int(r["account_count"] or 0)
            op = _to_float(r["opening_balance"])
            dp = _to_float(r["period_deposits"])
            cl = _to_float(r["closing_balance"])
            t_accts += ac
            t_open += op
            t_dep += dp
            t_close += cl
            rows.append(
                [r["product_name"], f"{ac:,}", _fmt_ksh(op), _fmt_ksh(dp), _fmt_ksh(cl)]
            )
        totals = [
            "Total",
            f"{t_accts:,}",
            _fmt_ksh(t_open),
            _fmt_ksh(t_dep),
            _fmt_ksh(t_close),
        ]

    elif tab == "loans":
        title = "Loan Portfolio & Arrears Summary"
        columns = [
            "Loan Product",
            "Facilities",
            "Principal Disbursed",
            "Outstanding Balance",
            "Overdue Arrears",
            "PAR %",
        ]
        product_clause = ""
        loan_params = dict(params)
        if product_id is not None:
            product_clause = "AND lp.loan_product_id = :product_id"
            loan_params["product_id"] = product_id

        result = (
            db.execute(
                text(
                    f"""
                    SELECT
                        lp.product_name,
                        COUNT(l.loan_id) AS facilities,
                        COALESCE(SUM(l.principal_approved), 0) AS principal_disbursed,
                        COALESCE(SUM(
                            CASE
                                WHEN l.status IN ('APPROVED', 'ACTIVE', 'IN_ARREARS', 'DEFAULTED')
                                    THEN GREATEST(l.principal_approved - COALESCE(rt.principal_repaid, 0), 0)
                                ELSE 0
                            END
                        ), 0) AS outstanding_balance,
                        COALESCE(SUM(COALESCE(ov.overdue_amount, 0)), 0) AS overdue_arrears
                    FROM loan_products lp
                    LEFT JOIN loan_product_versions lpv ON lpv.loan_product_id = lp.loan_product_id
                    LEFT JOIN loans l
                        ON l.loan_product_version_id = lpv.loan_product_version_id
                        AND l.status IN ('APPROVED', 'ACTIVE', 'IN_ARREARS', 'DEFAULTED', 'PAID_OFF')
                        AND DATE(l.approved_at) <= :date_to
                    LEFT JOIN v_loan_repayment_totals rt ON rt.loan_id = l.loan_id
                    LEFT JOIN (
                        SELECT
                            loan_id,
                            SUM(principal_due + interest_due + fees_due) AS overdue_amount
                        FROM loan_installments
                        WHERE status = 'OVERDUE' AND due_date <= :date_to
                        GROUP BY loan_id
                    ) ov ON ov.loan_id = l.loan_id
                    WHERE lp.is_active = TRUE {product_clause}
                    GROUP BY lp.loan_product_id, lp.product_name
                    ORDER BY outstanding_balance DESC, lp.product_name ASC
                    """
                ),
                loan_params,
            )
            .mappings()
            .all()
        )
        t_fac = 0
        t_prin = t_out = t_ov = 0.0
        for r in result:
            fac = int(r["facilities"] or 0)
            prin = _to_float(r["principal_disbursed"])
            out = _to_float(r["outstanding_balance"])
            ov = _to_float(r["overdue_arrears"])
            par = (ov / out * 100.0) if out > 0 else 0.0
            t_fac += fac
            t_prin += prin
            t_out += out
            t_ov += ov
            rows.append(
                [
                    r["product_name"],
                    f"{fac:,}",
                    _fmt_ksh(prin),
                    _fmt_ksh(out),
                    _fmt_ksh(ov),
                    _fmt_pct(par, 2),
                ]
            )
        t_par = (t_ov / t_out * 100.0) if t_out > 0 else 0.0
        totals = [
            "Portfolio Totals",
            f"{t_fac:,}",
            _fmt_ksh(t_prin),
            _fmt_ksh(t_out),
            _fmt_ksh(t_ov),
            _fmt_pct(t_par, 2),
        ]

    elif tab == "financial":
        title = "Statement of Income & Expenses"
        months = _month_range(start_date, end_date, max_months=6)
        month_keys = [f"{y:04d}-{m:02d}" for y, m in months]
        month_labels = [date(y, m, 1).strftime("%b %Y") for y, m in months]
        columns = ["Line Item", "Category", *month_labels, "Period Total"]

        result = (
            db.execute(
                text(
                    """
                    SELECT
                        ga.gl_account_id,
                        ga.account_name,
                        ga.account_type,
                        DATE_FORMAT(je.entry_date, '%Y-%m') AS ym,
                        COALESCE(SUM(jl.debit_amount), 0) AS total_debit,
                        COALESCE(SUM(jl.credit_amount), 0) AS total_credit
                    FROM gl_accounts ga
                    JOIN journal_lines jl ON jl.gl_account_id = ga.gl_account_id
                    JOIN journal_entries je
                        ON je.journal_entry_id = jl.journal_entry_id
                        AND je.status = 'POSTED'
                        AND je.entry_date BETWEEN :date_from AND :date_to
                    WHERE ga.account_type IN ('INCOME', 'EXPENSE')
                    GROUP BY ga.gl_account_id, ga.account_name, ga.account_type, DATE_FORMAT(je.entry_date, '%Y-%m')
                    ORDER BY FIELD(ga.account_type, 'INCOME', 'EXPENSE'), ga.account_name ASC
                    """
                ),
                params,
            )
            .mappings()
            .all()
        )

        accounts: dict[int, dict] = {}
        month_net: dict[str, float] = {k: 0.0 for k in month_keys}
        for r in result:
            aid = int(r["gl_account_id"])
            atype = r["account_type"]
            ym = r["ym"]
            debit = _to_float(r["total_debit"])
            credit = _to_float(r["total_credit"])
            net = (credit - debit) if atype == "INCOME" else (debit - credit)
            signed_surplus = net if atype == "INCOME" else -net

            if aid not in accounts:
                accounts[aid] = {
                    "name": r["account_name"],
                    "category": "Income" if atype == "INCOME" else "Expense",
                    "by_month": {k: 0.0 for k in month_keys},
                    "total": 0.0,
                }
            if ym in accounts[aid]["by_month"]:
                accounts[aid]["by_month"][ym] += net
                month_net[ym] += signed_surplus
            accounts[aid]["total"] += net

        for acc in accounts.values():
            rows.append(
                [
                    acc["name"],
                    acc["category"],
                    *[_fmt_ksh(acc["by_month"][k]) for k in month_keys],
                    _fmt_ksh(acc["total"]),
                ]
            )

        total_surplus = sum(month_net.values())
        totals = [
            "Net Surplus",
            "—",
            *[_fmt_ksh(month_net[k]) for k in month_keys],
            _fmt_ksh(total_surplus),
        ]

    elif tab == "risk":
        model_row = (
            db.execute(
                text(
                    """
                    SELECT model_name, model_version
                    FROM ml_models
                    WHERE status = 'ACTIVE'
                    ORDER BY ml_model_id DESC
                    LIMIT 1
                    """
                )
            )
            .mappings()
            .first()
        )
        model_suffix = (
            f" ({model_row['model_name']} {model_row['model_version']})"
            if model_row
            else ""
        )
        title = f"ML Credit Risk Distribution Report{model_suffix}"
        columns = [
            "Risk Tier",
            "Applications",
            "Share %",
            "Avg Est. PD",
            "Approved",
            "Declined",
        ]

        product_clause = ""
        risk_params = dict(params)
        if product_id is not None:
            product_clause = "AND lpv.loan_product_id = :product_id"
            risk_params["product_id"] = product_id

        result = (
            db.execute(
                text(
                    f"""
                    SELECT
                        ra.risk_tier,
                        COUNT(*) AS applications,
                        AVG(ra.default_probability) AS avg_pd,
                        SUM(CASE WHEN cd.outcome IN ('APPROVED', 'ADJUSTED') THEN 1 ELSE 0 END) AS approved_count,
                        SUM(CASE WHEN cd.outcome = 'DECLINED' THEN 1 ELSE 0 END) AS declined_count
                    FROM (
                        SELECT loan_application_id, MAX(risk_assessment_id) AS latest_ra_id
                        FROM risk_assessments
                        WHERE DATE(assessed_at) BETWEEN :date_from AND :date_to
                        GROUP BY loan_application_id
                    ) latest_ra
                    JOIN risk_assessments ra ON ra.risk_assessment_id = latest_ra.latest_ra_id
                    JOIN loan_applications la ON la.loan_application_id = ra.loan_application_id
                    JOIN loan_product_versions lpv ON lpv.loan_product_version_id = la.loan_product_version_id
                    LEFT JOIN (
                        SELECT loan_application_id, MAX(committee_decision_id) AS latest_cd_id
                        FROM committee_decisions
                        GROUP BY loan_application_id
                    ) latest_cd ON latest_cd.loan_application_id = ra.loan_application_id
                    LEFT JOIN committee_decisions cd ON cd.committee_decision_id = latest_cd.latest_cd_id
                    WHERE 1 = 1 {product_clause}
                    GROUP BY ra.risk_tier
                    ORDER BY FIELD(ra.risk_tier, 'LOW', 'MEDIUM', 'HIGH', 'UNCLASSIFIED')
                    """
                ),
                risk_params,
            )
            .mappings()
            .all()
        )

        tier_labels = {
            "LOW": "Low Risk",
            "MEDIUM": "Moderate Risk",
            "HIGH": "Elevated Risk",
            "UNCLASSIFIED": "Unclassified",
        }
        total_apps = sum(int(r["applications"] or 0) for r in result)
        t_approved = t_declined = 0
        weighted_pd_sum = 0.0
        weighted_pd_count = 0

        for r in result:
            apps = int(r["applications"] or 0)
            share = (apps / total_apps * 100.0) if total_apps > 0 else 0.0
            avg_pd = _to_float(r["avg_pd"]) * 100.0 if r["avg_pd"] is not None else None
            if r["avg_pd"] is not None:
                weighted_pd_sum += _to_float(r["avg_pd"]) * apps
                weighted_pd_count += apps
            approved = int(r["approved_count"] or 0)
            declined = int(r["declined_count"] or 0)
            t_approved += approved
            t_declined += declined
            rows.append(
                [
                    tier_labels.get(r["risk_tier"], r["risk_tier"]),
                    f"{apps:,}",
                    _fmt_pct(share, 1),
                    _fmt_pct(avg_pd, 1),
                    f"{approved:,}",
                    f"{declined:,}",
                ]
            )

        overall_pd = (
            (weighted_pd_sum / weighted_pd_count * 100.0)
            if weighted_pd_count > 0
            else None
        )
        totals = [
            "Total Assessed",
            f"{total_apps:,}",
            "100.0%" if total_apps > 0 else "0.0%",
            _fmt_pct(overall_pd, 1),
            f"{t_approved:,}",
            f"{t_declined:,}",
        ]

    return {
        "tab": tab,
        "title": title,
        "columns": columns,
        "rows": rows,
        "totals": totals,
        "date_from": start_date.isoformat(),
        "date_to": end_date.isoformat(),
        "product_id": product_id,
        "product_label": product_label,
        "loan_products": loan_products,
        "generated_at": generated_at,
        "prepared_by": prepared_by,
    }


# ---------- Member Directory ----------
ALLOWED_MEMBER_STATUSES = {"PENDING", "ACTIVE", "SUSPENDED", "INACTIVE", "EXITED"}


class AdminMemberUpdateRequest(BaseModel):
    first_name: str = Field(..., min_length=1, max_length=80)
    middle_name: Optional[str] = Field(None, max_length=80)
    last_name: str = Field(..., min_length=1, max_length=80)
    phone_e164: str = Field(..., min_length=7, max_length=20)
    email: Optional[str] = Field(None, max_length=254)
    branch_id: Optional[int] = Field(None, ge=1)
    occupation_type: Optional[str] = Field(None, max_length=50)
    status: str = Field(..., max_length=20)


@router.get("/members")
def list_admin_members(
    search: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    branch_id: Optional[int] = Query(None, ge=1),
    join_year: Optional[int] = Query(None, ge=1990, le=2100),
    page: int = Query(1, ge=1),
    page_size: int = Query(15, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    filters = ["1 = 1"]
    params: dict = {
        "limit": page_size,
        "offset": (page - 1) * page_size,
    }

    if search and search.strip():
        filters.append(
            """(
                m.member_number LIKE :q
                OR m.first_name LIKE :q
                OR COALESCE(m.middle_name, '') LIKE :q
                OR m.last_name LIKE :q
                OR CONCAT_WS(' ', m.first_name, m.middle_name, m.last_name) LIKE :q
                OR m.phone_e164 LIKE :q
                OR COALESCE(m.email, '') LIKE :q
            )"""
        )
        params["q"] = f"%{search.strip()}%"

    if status_filter and status_filter.strip():
        norm_status = status_filter.strip().upper()
        if norm_status not in ALLOWED_MEMBER_STATUSES:
            raise HTTPException(status_code=422, detail="Invalid member status filter.")
        filters.append("m.status = :status_filter")
        params["status_filter"] = norm_status

    if branch_id is not None:
        filters.append("m.branch_id = :branch_id")
        params["branch_id"] = branch_id

    if join_year is not None:
        filters.append("YEAR(m.joined_on) = :join_year")
        params["join_year"] = join_year

    where_sql = " AND ".join(filters)

    total = int(
        db.execute(
            text(f"SELECT COUNT(*) FROM members m WHERE {where_sql}"),
            params,
        ).scalar()
        or 0
    )

    overall_total = int(db.execute(text("SELECT COUNT(*) FROM members")).scalar() or 0)

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    m.member_id,
                    m.member_number,
                    m.branch_id,
                    COALESCE(b.branch_name, 'Unassigned') AS branch_name,
                    m.first_name,
                    m.middle_name,
                    m.last_name,
                    m.phone_e164,
                    m.email,
                    m.national_id_last4,
                    m.occupation_type,
                    m.joined_on,
                    m.status,
                    COALESCE(bal.savings_balance, 0) AS savings_balance,
                    COALESCE(bal.share_balance, 0) AS share_balance,
                    (
                        SELECT COUNT(*)
                        FROM member_vehicle_roles mvr
                        WHERE mvr.member_id = m.member_id AND mvr.valid_to IS NULL
                    ) AS vehicle_count
                FROM members m
                LEFT JOIN branches b ON b.branch_id = m.branch_id
                LEFT JOIN (
                    SELECT
                        v.member_id,
                        SUM(CASE WHEN sp.account_type <> 'SHARE_CAPITAL' THEN v.current_balance ELSE 0 END) AS savings_balance,
                        SUM(CASE WHEN sp.account_type = 'SHARE_CAPITAL' THEN v.current_balance ELSE 0 END) AS share_balance
                    FROM v_member_account_balances v
                    JOIN savings_products sp ON sp.savings_product_id = v.savings_product_id
                    GROUP BY v.member_id
                ) bal ON bal.member_id = m.member_id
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

    branch_rows = (
        db.execute(
            text(
                """
                SELECT branch_id, branch_name
                FROM branches
                WHERE is_active = TRUE
                ORDER BY branch_name ASC
                """
            )
        )
        .mappings()
        .all()
    )

    year_rows = (
        db.execute(
            text(
                """
                SELECT DISTINCT YEAR(joined_on) AS join_year
                FROM members
                WHERE joined_on IS NOT NULL
                ORDER BY join_year DESC
                """
            )
        )
        .mappings()
        .all()
    )

    items = [
        {
            "member_id": int(r["member_id"]),
            "member_number": r["member_number"],
            "branch_id": int(r["branch_id"]) if r["branch_id"] is not None else None,
            "branch_name": r["branch_name"],
            "first_name": r["first_name"],
            "middle_name": r["middle_name"] or "",
            "last_name": r["last_name"],
            "full_name": " ".join(
                p for p in (r["first_name"], r["middle_name"], r["last_name"]) if p
            ),
            "phone_e164": r["phone_e164"],
            "email": r["email"] or "",
            "national_id_last4": r["national_id_last4"] or "",
            "occupation_type": r["occupation_type"] or "",
            "joined_on": _iso(r["joined_on"]),
            "status": r["status"],
            "savings_balance": round(_to_float(r["savings_balance"]), 2),
            "share_balance": round(_to_float(r["share_balance"]), 2),
            "vehicle_count": int(r["vehicle_count"] or 0),
        }
        for r in rows
    ]

    total_pages = max(1, (total + page_size - 1) // page_size)

    return {
        "items": items,
        "total": total,
        "overall_total": overall_total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
        "branches": [
            {"branch_id": int(b["branch_id"]), "branch_name": b["branch_name"]}
            for b in branch_rows
        ],
        "join_years": [int(y["join_year"]) for y in year_rows if y["join_year"]],
    }


@router.patch("/members/{member_id}")
def update_admin_member(
    member_id: int,
    payload: AdminMemberUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    norm_status = payload.status.strip().upper()
    if norm_status not in ALLOWED_MEMBER_STATUSES:
        raise HTTPException(status_code=422, detail="Invalid member status.")

    existing = (
        db.execute(
            text(
                """
                SELECT member_id, first_name, middle_name, last_name, phone_e164, email, branch_id, occupation_type, status
                FROM members
                WHERE member_id = :mid
                """
            ),
            {"mid": member_id},
        )
        .mappings()
        .first()
    )
    if not existing:
        raise HTTPException(status_code=404, detail="Member not found.")

    if payload.branch_id is not None:
        branch_exists = db.execute(
            text("SELECT branch_id FROM branches WHERE branch_id = :bid"),
            {"bid": payload.branch_id},
        ).scalar()
        if not branch_exists:
            raise HTTPException(status_code=404, detail="Selected branch not found.")

    first_name = payload.first_name.strip()
    middle_name = (payload.middle_name or "").strip() or None
    last_name = payload.last_name.strip()
    phone_e164 = payload.phone_e164.strip()
    email = (payload.email or "").strip().lower() or None
    occupation_type = (payload.occupation_type or "").strip() or None

    db.execute(
        text(
            """
            UPDATE members
            SET first_name = :first_name,
                middle_name = :middle_name,
                last_name = :last_name,
                phone_e164 = :phone_e164,
                email = :email,
                branch_id = :branch_id,
                occupation_type = :occupation_type,
                status = :status
            WHERE member_id = :mid
            """
        ),
        {
            "first_name": first_name,
            "middle_name": middle_name,
            "last_name": last_name,
            "phone_e164": phone_e164,
            "email": email,
            "branch_id": payload.branch_id,
            "occupation_type": occupation_type,
            "status": norm_status,
            "mid": member_id,
        },
    )

    before_data = {
        "first_name": existing["first_name"],
        "middle_name": existing["middle_name"],
        "last_name": existing["last_name"],
        "phone_e164": existing["phone_e164"],
        "email": existing["email"],
        "branch_id": int(existing["branch_id"]) if existing["branch_id"] else None,
        "occupation_type": existing["occupation_type"],
        "status": existing["status"],
    }
    after_data = {
        "first_name": first_name,
        "middle_name": middle_name,
        "last_name": last_name,
        "phone_e164": phone_e164,
        "email": email,
        "branch_id": payload.branch_id,
        "occupation_type": occupation_type,
        "status": norm_status,
    }

    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id, before_data, after_data, reason
            ) VALUES (
                :uid, 'MEMBER_UPDATED', 'members', :mid, :before_data, :after_data, 'Administrator updated member record.'
            )
            """
        ),
        {
            "uid": current_user.user_id,
            "mid": member_id,
            "before_data": json.dumps(before_data),
            "after_data": json.dumps(after_data),
        },
    )

    db.commit()
    return {"ok": True, "member_id": member_id}


# ---------- Member Groups / Branches ----------
class AdminBranchCreateRequest(BaseModel):
    branch_name: str = Field(..., min_length=2, max_length=120)
    branch_code: Optional[str] = Field(None, max_length=20)
    address: Optional[str] = Field(None, max_length=255)
    phone: Optional[str] = Field(None, max_length=32)


@router.get("/branches")
def list_admin_branches(
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    where_sql = "WHERE 1 = 1"
    params: dict = {}
    if search and search.strip():
        where_sql += """
            AND (
                b.branch_code LIKE :q
                OR b.branch_name LIKE :q
                OR COALESCE(b.address, '') LIKE :q
            )
        """
        params["q"] = f"%{search.strip()}%"

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    b.branch_id,
                    b.branch_code,
                    b.branch_name,
                    b.address,
                    b.phone,
                    b.is_active,
                    b.created_at,
                    COUNT(DISTINCT m.member_id) AS member_count,
                    COALESCE(SUM(bal.total_balance), 0) AS total_savings,
                    (
                        SELECT u.display_name
                        FROM users u
                        LEFT JOIN user_roles ur ON ur.user_id = u.user_id
                        LEFT JOIN roles r ON r.role_id = ur.role_id
                        WHERE u.branch_id = b.branch_id
                          AND u.user_type = 'STAFF'
                          AND u.account_status = 'ACTIVE'
                        ORDER BY (r.role_code = 'CREDIT_OFFICER') DESC, u.user_id ASC
                        LIMIT 1
                    ) AS assigned_officer
                FROM branches b
                LEFT JOIN members m ON m.branch_id = b.branch_id
                LEFT JOIN (
                    SELECT member_id, SUM(current_balance) AS total_balance
                    FROM v_member_account_balances
                    GROUP BY member_id
                ) bal ON bal.member_id = m.member_id
                {where_sql}
                GROUP BY b.branch_id, b.branch_code, b.branch_name, b.address, b.phone, b.is_active, b.created_at
                ORDER BY b.branch_id ASC
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    items = [
        {
            "branch_id": int(r["branch_id"]),
            "branch_code": r["branch_code"],
            "branch_name": r["branch_name"],
            "address": r["address"] or "",
            "phone": r["phone"] or "",
            "is_active": bool(r["is_active"]),
            "member_count": int(r["member_count"] or 0),
            "total_savings": round(_to_float(r["total_savings"]), 2),
            "assigned_officer": r["assigned_officer"] or "Unassigned",
            "created_at": _iso(r["created_at"]),
        }
        for r in rows
    ]

    return {"items": items, "total": len(items)}


@router.post("/branches", status_code=status.HTTP_201_CREATED)
def create_admin_branch(
    payload: AdminBranchCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    branch_name = payload.branch_name.strip()
    address = (payload.address or "").strip() or None
    phone = (payload.phone or "").strip() or None

    raw_code = (payload.branch_code or "").strip().upper()
    if raw_code:
        branch_code = raw_code
    else:
        next_num = int(
            db.execute(
                text("SELECT COALESCE(MAX(branch_id), 0) + 1 FROM branches")
            ).scalar()
            or 1
        )
        branch_code = f"GRP-{next_num:02d}"

    existing = db.execute(
        text("SELECT branch_id FROM branches WHERE branch_code = :code"),
        {"code": branch_code},
    ).scalar()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Group code '{branch_code}' already exists.",
        )

    result = db.execute(
        text(
            """
            INSERT INTO branches (branch_code, branch_name, address, phone, is_active)
            VALUES (:code, :name, :address, :phone, TRUE)
            """
        ),
        {
            "code": branch_code,
            "name": branch_name,
            "address": address,
            "phone": phone,
        },
    )
    new_branch_id = int(result.lastrowid)

    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id, after_data, reason
            ) VALUES (
                :uid, 'BRANCH_CREATED', 'branches', :bid, :after_data, 'Administrator created a new member group/branch.'
            )
            """
        ),
        {
            "uid": current_user.user_id,
            "bid": new_branch_id,
            "after_data": json.dumps(
                {
                    "branch_code": branch_code,
                    "branch_name": branch_name,
                    "address": address,
                    "phone": phone,
                }
            ),
        },
    )

    db.commit()
    return {
        "ok": True,
        "branch": {
            "branch_id": new_branch_id,
            "branch_code": branch_code,
            "branch_name": branch_name,
            "address": address or "",
            "phone": phone or "",
            "is_active": True,
            "member_count": 0,
            "total_savings": 0.0,
            "assigned_officer": "Unassigned",
        },
    }


# ---------- Membership Applications & KYC Verification ----------
KYC_UPLOAD_ROOT = Path(__file__).resolve().parents[2] / "uploads" / "membership_apps"
ALLOWED_KYC_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png", ".webp"}
MAX_KYC_FILE_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_DOC_STATUSES = {"PENDING", "VERIFIED", "REJECTED"}


class ApplicationDocStatusRequest(BaseModel):
    verification_status: str = Field(..., max_length=20)


class ApplicationDecisionRequest(BaseModel):
    decision: str = Field(..., max_length=32)  # APPROVE | DECLINE | MORE_INFO_NEEDED
    reason: Optional[str] = Field(None, max_length=1000)


def _save_kyc_file(app_number: str, upload: UploadFile) -> tuple[str, str, str, bytes]:
    orig_name = Path(upload.filename or "document").name
    ext = Path(orig_name).suffix.lower()
    if ext not in ALLOWED_KYC_EXTENSIONS:
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported file type '{ext}'. Allowed: PDF, JPG, PNG, WebP.",
        )

    content = upload.file.read()
    if not content:
        raise HTTPException(
            status_code=422, detail=f"Uploaded file '{orig_name}' is empty."
        )
    if len(content) > MAX_KYC_FILE_BYTES:
        raise HTTPException(
            status_code=422,
            detail=f"File '{orig_name}' exceeds the 5 MB limit.",
        )

    target_dir = KYC_UPLOAD_ROOT / app_number
    target_dir.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}{ext}"
    full_path = target_dir / stored_name
    full_path.write_bytes(content)

    storage_key = f"membership_apps/{app_number}/{stored_name}"
    checksum = hashlib.sha256(content).digest()
    return (
        storage_key,
        orig_name[:255],
        upload.content_type or "application/octet-stream",
        checksum,
    )


@router.post("/membership-applications", status_code=status.HTTP_201_CREATED)
def create_membership_application(
    first_name: str = Form(...),
    middle_name: str = Form(""),
    last_name: str = Form(...),
    national_id: str = Form(...),
    phone_e164: str = Form(...),
    email: str = Form(...),
    branch_id: int = Form(...),
    national_id_file: UploadFile = File(...),
    passport_photo_file: Optional[UploadFile] = File(None),
    kra_pin_file: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    f_name = first_name.strip()
    m_name = middle_name.strip() or None
    l_name = last_name.strip()
    nid_raw = national_id.strip()
    phone = phone_e164.strip()
    clean_email = email.strip().lower()

    if not f_name or not l_name or not nid_raw or not phone or "@" not in clean_email:
        raise HTTPException(
            status_code=422,
            detail="First name, last name, National ID, phone number, and a valid email are required.",
        )

    branch_exists = db.execute(
        text("SELECT branch_id FROM branches WHERE branch_id = :bid"),
        {"bid": branch_id},
    ).scalar()
    if not branch_exists:
        raise HTTPException(status_code=404, detail="Selected branch/group not found.")

    nid_hash = hashlib.sha256(nid_raw.encode("utf-8")).digest()
    nid_bytes = nid_raw.encode("utf-8")

    dup_member = db.execute(
        text("SELECT member_id FROM members WHERE national_id_lookup_hash = :h"),
        {"h": nid_hash},
    ).scalar()
    if dup_member:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A registered member with this National ID already exists.",
        )

    dup_app = db.execute(
        text(
            """
            SELECT membership_application_id
            FROM membership_applications
            WHERE national_id_lookup_hash = :h
              AND status IN ('SUBMITTED', 'UNDER_REVIEW', 'MORE_INFO_NEEDED')
            """
        ),
        {"h": nid_hash},
    ).scalar()
    if dup_app:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An active membership application with this National ID already exists.",
        )

    year = datetime.now(EAT).year
    next_seq = int(
        db.execute(
            text(
                "SELECT COALESCE(MAX(membership_application_id), 0) + 1 FROM membership_applications"
            )
        ).scalar()
        or 1
    )
    app_number = f"M-APP-{year}-{next_seq:03d}"

    res = db.execute(
        text(
            """
            INSERT INTO membership_applications (
                application_number, branch_id, first_name, middle_name, last_name,
                phone_e164, email, national_id_ciphertext, national_id_lookup_hash,
                status, created_by_user_id
            ) VALUES (
                :app_no, :bid, :fn, :mn, :ln,
                :phone, :email, :nid_ct, :nid_hash,
                'SUBMITTED', :uid
            )
            """
        ),
        {
            "app_no": app_number,
            "bid": branch_id,
            "fn": f_name,
            "mn": m_name,
            "ln": l_name,
            "phone": phone,
            "email": clean_email,
            "nid_ct": nid_bytes,
            "nid_hash": nid_hash,
            "uid": current_user.user_id,
        },
    )
    app_id = int(res.lastrowid)

    uploads_to_save: list[tuple[str, UploadFile]] = [("NATIONAL_ID", national_id_file)]
    if passport_photo_file and passport_photo_file.filename:
        uploads_to_save.append(("PASSPORT_PHOTO", passport_photo_file))
    if kra_pin_file and kra_pin_file.filename:
        uploads_to_save.append(("KRA_PIN", kra_pin_file))

    for doc_type, upload in uploads_to_save:
        storage_key, orig_name, _ctype, _checksum = _save_kyc_file(app_number, upload)
        db.execute(
            text(
                """
                INSERT INTO membership_application_documents (
                    membership_application_id, document_type, storage_key,
                    original_filename, verification_status
                ) VALUES (
                    :app_id, :doc_type, :storage_key, :orig_name, 'PENDING'
                )
                """
            ),
            {
                "app_id": app_id,
                "doc_type": doc_type,
                "storage_key": storage_key,
                "orig_name": orig_name,
            },
        )

    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id, after_data, reason
            ) VALUES (
                :uid, 'MEMBERSHIP_APP_SUBMITTED', 'membership_applications', :app_id, :after_data,
                'New membership application submitted with scanned KYC documents.'
            )
            """
        ),
        {
            "uid": current_user.user_id,
            "app_id": app_id,
            "after_data": json.dumps(
                {
                    "application_number": app_number,
                    "branch_id": branch_id,
                    "document_count": len(uploads_to_save),
                }
            ),
        },
    )

    db.commit()
    return {
        "ok": True,
        "membership_application_id": app_id,
        "application_number": app_number,
        "email": clean_email,
        "documents_uploaded": len(uploads_to_save),
    }


@router.get("/membership-applications")
def list_membership_applications(
    status_filter: Optional[str] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    where_sql = "WHERE 1 = 1"
    params: dict = {}
    if status_filter and status_filter.strip():
        sf = status_filter.strip().upper()
        if sf == "PENDING":
            where_sql += (
                " AND ma.status IN ('SUBMITTED', 'UNDER_REVIEW', 'MORE_INFO_NEEDED')"
            )
        else:
            where_sql += " AND ma.status = :sf"
            params["sf"] = sf

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    ma.membership_application_id,
                    ma.application_number,
                    ma.branch_id,
                    COALESCE(b.branch_name, 'Unassigned') AS branch_name,
                    ma.first_name,
                    ma.middle_name,
                    ma.last_name,
                    ma.phone_e164,
                    ma.email,
                    ma.status,
                    ma.submitted_at,
                    ma.reviewed_at,
                    ma.decision_reason,
                    ma.resulting_member_id,
                    m.member_number AS resulting_member_number
                FROM membership_applications ma
                LEFT JOIN branches b ON b.branch_id = ma.branch_id
                LEFT JOIN members m ON m.member_id = ma.resulting_member_id
                {where_sql}
                ORDER BY ma.submitted_at DESC, ma.membership_application_id DESC
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    app_ids = [int(r["membership_application_id"]) for r in rows]
    docs_by_app: dict[int, list[dict]] = {}
    if app_ids:
        placeholders = ", ".join(f":id_{i}" for i in range(len(app_ids)))
        doc_params = {f"id_{i}": aid for i, aid in enumerate(app_ids)}
        doc_rows = (
            db.execute(
                text(
                    f"""
                    SELECT
                        membership_application_document_id,
                        membership_application_id,
                        document_type,
                        original_filename,
                        verification_status,
                        uploaded_at
                    FROM membership_application_documents
                    WHERE membership_application_id IN ({placeholders})
                    ORDER BY membership_application_document_id ASC
                    """
                ),
                doc_params,
            )
            .mappings()
            .all()
        )
        for d in doc_rows:
            aid = int(d["membership_application_id"])
            docs_by_app.setdefault(aid, []).append(
                {
                    "document_id": int(d["membership_application_document_id"]),
                    "document_type": d["document_type"],
                    "original_filename": d["original_filename"],
                    "verification_status": d["verification_status"],
                    "uploaded_at": _iso(d["uploaded_at"]),
                }
            )

    items = []
    for r in rows:
        aid = int(r["membership_application_id"])
        docs = docs_by_app.get(aid, [])
        if docs and all(d["verification_status"] == "VERIFIED" for d in docs):
            kyc_status = "Verified"
        elif any(d["verification_status"] == "REJECTED" for d in docs):
            kyc_status = "Action Required"
        else:
            kyc_status = "Awaiting KYC"

        items.append(
            {
                "membership_application_id": aid,
                "application_number": r["application_number"],
                "branch_id": int(r["branch_id"]) if r["branch_id"] else None,
                "branch_name": r["branch_name"],
                "full_name": " ".join(
                    p for p in (r["first_name"], r["middle_name"], r["last_name"]) if p
                ),
                "phone_e164": r["phone_e164"],
                "email": r["email"] or "",
                "status": r["status"],
                "kyc_status": kyc_status,
                "submitted_at": _iso(r["submitted_at"]),
                "reviewed_at": _iso(r["reviewed_at"]),
                "decision_reason": r["decision_reason"] or "",
                "resulting_member_number": r["resulting_member_number"],
                "documents": docs,
            }
        )

    pending_count = int(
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

    return {"items": items, "pending_count": pending_count}


@router.get("/membership-applications/{app_id}/documents/{doc_id}/file")
def view_membership_application_document(
    app_id: int,
    doc_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    doc = (
        db.execute(
            text(
                """
                SELECT storage_key, original_filename
                FROM membership_application_documents
                WHERE membership_application_id = :app_id
                  AND membership_application_document_id = :doc_id
                """
            ),
            {"app_id": app_id, "doc_id": doc_id},
        )
        .mappings()
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    base_dir = (Path(__file__).resolve().parents[2] / "uploads").resolve()
    full_path = (base_dir / doc["storage_key"]).resolve()
    if not str(full_path).startswith(str(base_dir)) or not full_path.is_file():
        raise HTTPException(status_code=404, detail="Stored file not found on disk.")

    media_type, _ = mimetypes.guess_type(doc["original_filename"])
    return FileResponse(
        path=str(full_path),
        media_type=media_type or "application/octet-stream",
        filename=doc["original_filename"],
    )


@router.patch("/membership-applications/{app_id}/documents/{doc_id}")
def update_membership_application_document_status(
    app_id: int,
    doc_id: int,
    payload: ApplicationDocStatusRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    new_status = payload.verification_status.strip().upper()
    if new_status not in ALLOWED_DOC_STATUSES:
        raise HTTPException(status_code=422, detail="Invalid document status.")

    result = db.execute(
        text(
            """
            UPDATE membership_application_documents
            SET verification_status = :status
            WHERE membership_application_id = :app_id
              AND membership_application_document_id = :doc_id
            """
        ),
        {"status": new_status, "app_id": app_id, "doc_id": doc_id},
    )
    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail="Document not found.")

    db.execute(
        text(
            """
            UPDATE membership_applications
            SET status = 'UNDER_REVIEW'
            WHERE membership_application_id = :app_id AND status = 'SUBMITTED'
            """
        ),
        {"app_id": app_id},
    )

    db.commit()
    return {"ok": True, "verification_status": new_status}


@router.post("/membership-applications/{app_id}/decision")
def decide_membership_application(
    app_id: int,
    payload: ApplicationDecisionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    decision = payload.decision.strip().upper()
    if decision not in {"APPROVE", "DECLINE", "MORE_INFO_NEEDED"}:
        raise HTTPException(status_code=422, detail="Invalid decision.")

    app_row = (
        db.execute(
            text(
                """
                SELECT *
                FROM membership_applications
                WHERE membership_application_id = :app_id
                """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .first()
    )
    if not app_row:
        raise HTTPException(status_code=404, detail="Membership application not found.")

    if app_row["status"] in ("APPROVED", "DECLINED", "WITHDRAWN"):
        raise HTTPException(
            status_code=409,
            detail=f"Application has already been {app_row['status'].lower()}.",
        )

    now_eat = datetime.now(EAT).replace(tzinfo=None)
    reason = (payload.reason or "").strip() or None

    if decision in ("DECLINE", "MORE_INFO_NEEDED"):
        new_status = "DECLINED" if decision == "DECLINE" else "MORE_INFO_NEEDED"
        db.execute(
            text(
                """
                UPDATE membership_applications
                SET status = :status,
                    reviewed_by_user_id = :uid,
                    reviewed_at = :now_eat,
                    decision_reason = :reason
                WHERE membership_application_id = :app_id
                """
            ),
            {
                "status": new_status,
                "uid": current_user.user_id,
                "now_eat": now_eat,
                "reason": reason,
                "app_id": app_id,
            },
        )
        db.execute(
            text(
                """
                INSERT INTO audit_logs (
                    actor_user_id, action_code, entity_type, entity_id, after_data, reason
                ) VALUES (
                    :uid, :action_code, 'membership_applications', :app_id, :after_data, :reason
                )
                """
            ),
            {
                "uid": current_user.user_id,
                "action_code": f"MEMBERSHIP_APP_{new_status}",
                "app_id": app_id,
                "after_data": json.dumps({"status": new_status}),
                "reason": reason or f"Application marked {new_status}.",
            },
        )
        db.commit()
        return {"ok": True, "status": new_status}

    # APPROVE flow: verify all documents first
    docs = (
        db.execute(
            text(
                """
                SELECT document_type, storage_key, original_filename, verification_status
                FROM membership_application_documents
                WHERE membership_application_id = :app_id
                """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .all()
    )
    if not docs or any(d["verification_status"] != "VERIFIED" for d in docs):
        raise HTTPException(
            status_code=422,
            detail="Please verify all uploaded KYC documents before approving this member.",
        )

    member_email = (app_row["email"] or "").strip().lower()
    if not member_email:
        raise HTTPException(
            status_code=422,
            detail="Applicant email address is required to send login credentials.",
        )

    email_in_use = db.execute(
        text("SELECT user_id FROM users WHERE email = :email"),
        {"email": member_email},
    ).scalar()
    if email_in_use:
        raise HTTPException(
            status_code=409,
            detail="A user account with this email address already exists.",
        )

    # Generate Member Number + Temporary 4-digit PIN (never returned to Admin)
    next_num = int(
        db.execute(text("SELECT COALESCE(MAX(member_id), 0) + 1 FROM members")).scalar()
        or 1
    )
    member_number = f"UTM-{next_num:05d}"
    temp_pin = f"{secrets.randbelow(9000) + 1000}"
    pin_hash = hash_secret(temp_pin)

    raw_nid = app_row["national_id_ciphertext"]
    nid_last4 = None
    if raw_nid:
        try:
            nid_str = raw_nid.decode("utf-8", errors="ignore").strip()
            nid_last4 = nid_str[-4:] if len(nid_str) >= 4 else nid_str
        except Exception:
            nid_last4 = None

    today = now_eat.date()
    full_name = " ".join(
        p
        for p in (app_row["first_name"], app_row["middle_name"], app_row["last_name"])
        if p
    )

    m_res = db.execute(
        text(
            """
            INSERT INTO members (
                member_number, branch_id, first_name, middle_name, last_name,
                phone_e164, email, national_id_ciphertext, national_id_lookup_hash,
                national_id_last4, joined_on, status
            ) VALUES (
                :member_number, :bid, :fn, :mn, :ln,
                :phone, :email, :nid_ct, :nid_hash,
                :last4, :joined_on, 'ACTIVE'
            )
            """
        ),
        {
            "member_number": member_number,
            "bid": app_row["branch_id"],
            "fn": app_row["first_name"],
            "mn": app_row["middle_name"],
            "ln": app_row["last_name"],
            "phone": app_row["phone_e164"],
            "email": member_email,
            "nid_ct": app_row["national_id_ciphertext"],
            "nid_hash": app_row["national_id_lookup_hash"],
            "last4": nid_last4,
            "joined_on": today,
        },
    )
    member_id = int(m_res.lastrowid)

    # Copy verified KYC documents to member_documents
    base_dir = (Path(__file__).resolve().parents[2] / "uploads").resolve()
    for d in docs:
        checksum = None
        fp = (base_dir / d["storage_key"]).resolve()
        if str(fp).startswith(str(base_dir)) and fp.is_file():
            checksum = hashlib.sha256(fp.read_bytes()).digest()
        ctype, _ = mimetypes.guess_type(d["original_filename"])
        db.execute(
            text(
                """
                INSERT INTO member_documents (
                    member_id, document_type, storage_key, original_filename,
                    content_type, checksum_sha256, verification_status,
                    uploaded_by_user_id, verified_by_user_id, verified_at
                ) VALUES (
                    :mid, :doc_type, :storage_key, :orig_name,
                    :ctype, :checksum, 'VERIFIED',
                    :uploader_id, :verifier_id, :now_eat
                )
                """
            ),
            {
                "mid": member_id,
                "doc_type": d["document_type"],
                "storage_key": d["storage_key"],
                "orig_name": d["original_filename"],
                "ctype": ctype or "application/octet-stream",
                "checksum": checksum,
                "uploader_id": app_row["created_by_user_id"] or current_user.user_id,
                "verifier_id": current_user.user_id,
                "now_eat": now_eat,
            },
        )

    # Create Member login account
    u_res = db.execute(
        text(
            """
            INSERT INTO users (
                user_type, member_id, display_name, email, phone_e164,
                branch_id, member_pin_hash, account_status
            ) VALUES (
                'MEMBER', :mid, :display_name, :email, :phone,
                :bid, :pin_hash, 'ACTIVE'
            )
            """
        ),
        {
            "mid": member_id,
            "display_name": full_name,
            "email": member_email,
            "phone": app_row["phone_e164"],
            "bid": app_row["branch_id"],
            "pin_hash": pin_hash,
        },
    )
    new_user_id = int(u_res.lastrowid)

    member_role_id = db.execute(
        text("SELECT role_id FROM roles WHERE role_code = 'MEMBER'")
    ).scalar()
    if member_role_id:
        db.execute(
            text(
                """
                INSERT INTO user_roles (user_id, role_id, assigned_by_user_id)
                VALUES (:uid, :rid, :assigned_by)
                """
            ),
            {
                "uid": new_user_id,
                "rid": int(member_role_id),
                "assigned_by": current_user.user_id,
            },
        )

    # Open default Normal Savings & Share Capital accounts
    default_products = (
        db.execute(
            text(
                """
                SELECT savings_product_id, account_type
                FROM savings_products
                WHERE is_active = TRUE
                  AND account_type IN ('NORMAL_SAVINGS', 'SHARE_CAPITAL')
                ORDER BY savings_product_id ASC
                """
            )
        )
        .mappings()
        .all()
    )
    for idx, prod in enumerate(default_products, start=1):
        prefix = "SAV" if prod["account_type"] == "NORMAL_SAVINGS" else "SHR"
        acc_no = f"{prefix}-{member_id:05d}-{idx}"
        db.execute(
            text(
                """
                INSERT INTO member_accounts (
                    account_number, member_id, savings_product_id, status, opened_on
                ) VALUES (
                    :acc_no, :mid, :spid, 'ACTIVE', :opened_on
                )
                """
            ),
            {
                "acc_no": acc_no,
                "mid": member_id,
                "spid": int(prod["savings_product_id"]),
                "opened_on": today,
            },
        )

    # Send credentials via email BEFORE committing so failure rolls back cleanly
    try:
        send_member_welcome_email(member_email, full_name, member_number, temp_pin)
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Member was not approved because the welcome email failed to send: {exc}",
        )

    # Mark application approved
    db.execute(
        text(
            """
            UPDATE membership_applications
            SET status = 'APPROVED',
                reviewed_by_user_id = :uid,
                reviewed_at = :now_eat,
                decision_reason = :reason,
                resulting_member_id = :mid
            WHERE membership_application_id = :app_id
            """
        ),
        {
            "uid": current_user.user_id,
            "now_eat": now_eat,
            "reason": reason or "KYC verified and membership approved.",
            "mid": member_id,
            "app_id": app_id,
        },
    )

    db.execute(
        text(
            """
            INSERT INTO notifications (
                user_id, event_code, notification_type, title, message,
                target_path, entity_type, entity_id, created_at
            ) VALUES (
                :uid, 'MEMBER_APPROVED', 'SUCCESS', 'Welcome to Utimo SACCO',
                :msg, '/member', 'members', :mid, :now_eat
            )
            """
        ),
        {
            "uid": new_user_id,
            "msg": f"Your membership ({member_number}) is active. You can now view savings and apply for loans.",
            "mid": member_id,
            "now_eat": now_eat,
        },
    )

    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id, after_data, reason
            ) VALUES (
                :uid, 'MEMBER_APPROVED', 'members', :mid, :after_data,
                'KYC verified and membership approved. Credentials emailed to member.'
            )
            """
        ),
        {
            "uid": current_user.user_id,
            "mid": member_id,
            "after_data": json.dumps(
                {
                    "application_number": app_row["application_number"],
                    "member_number": member_number,
                }
            ),
        },
    )

    db.commit()
    return {
        "ok": True,
        "status": "APPROVED",
        "member_number": member_number,
        "sent_to": mask_email(member_email),
    }


# ---------- Savings Deposits Executive Summary & Withdrawal Approvals ----------
from app.routers.finance import (
    CHANNEL_LABEL as FINANCE_CHANNEL_LABEL,
    _create_balanced_journal,
    _notify_member,
    _resolve_cash_account,
    _resolve_gl_by_type_and_hint,
    _to_dec,
)

WITHDRAWAL_APPROVAL_THRESHOLD = 50000.0


class AdminWithdrawalDecisionRequest(BaseModel):
    decision: str = Field(..., max_length=20)  # APPROVED | DECLINED
    reason: Optional[str] = Field(None, max_length=1000)


@router.get("/savings/deposits/summary")
def get_admin_deposits_summary(
    days: int = Query(30, ge=7, le=365),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    today = datetime.now(EAT).date()
    month_start = date(today.year, today.month, 1)
    period_start = today - timedelta(days=days - 1)

    headline = (
        db.execute(
            text(
                """
                SELECT
                    COALESCE(SUM(CASE WHEN DATE(transaction_date) = :today THEN amount ELSE 0 END), 0) AS today_total,
                    COALESCE(SUM(CASE WHEN DATE(transaction_date) = :today THEN 1 ELSE 0 END), 0) AS today_count,
                    COALESCE(SUM(CASE WHEN DATE(transaction_date) >= :month_start THEN amount ELSE 0 END), 0) AS month_total,
                    COALESCE(SUM(CASE WHEN DATE(transaction_date) >= :month_start AND transaction_type = 'SHARE_PURCHASE' THEN amount ELSE 0 END), 0) AS shares_month_total,
                    COALESCE(SUM(CASE WHEN DATE(transaction_date) >= :period_start THEN amount ELSE 0 END), 0) AS period_total,
                    COALESCE(SUM(CASE WHEN DATE(transaction_date) >= :period_start THEN 1 ELSE 0 END), 0) AS period_count
                FROM financial_transactions
                WHERE status = 'POSTED'
                  AND transaction_type IN ('CONTRIBUTION', 'SHARE_PURCHASE')
                  AND DATE(transaction_date) <= :today
                """
            ),
            {
                "today": today,
                "month_start": month_start,
                "period_start": period_start,
            },
        )
        .mappings()
        .first()
    )

    period_total = _to_float(headline["period_total"]) if headline else 0.0
    period_count = int(headline["period_count"] or 0) if headline else 0
    avg_deposit = (period_total / period_count) if period_count > 0 else 0.0

    channel_rows = (
        db.execute(
            text(
                """
                SELECT
                    channel,
                    COUNT(*) AS entry_count,
                    COALESCE(SUM(amount), 0) AS total_amount
                FROM financial_transactions
                WHERE status = 'POSTED'
                  AND transaction_type IN ('CONTRIBUTION', 'SHARE_PURCHASE')
                  AND DATE(transaction_date) BETWEEN :period_start AND :today
                GROUP BY channel
                ORDER BY total_amount DESC
                """
            ),
            {"period_start": period_start, "today": today},
        )
        .mappings()
        .all()
    )

    by_channel = []
    for r in channel_rows:
        amt = _to_float(r["total_amount"])
        by_channel.append(
            {
                "channel": r["channel"],
                "label": FINANCE_CHANNEL_LABEL.get(r["channel"], r["channel"]),
                "count": int(r["entry_count"] or 0),
                "total": round(amt, 2),
                "share_percent": round((amt / period_total) * 100, 1)
                if period_total > 0
                else 0.0,
            }
        )

    trend_rows = (
        db.execute(
            text(
                """
                SELECT
                    DATE(transaction_date) AS tx_date,
                    COUNT(*) AS entry_count,
                    COALESCE(SUM(CASE WHEN transaction_type = 'CONTRIBUTION' THEN amount ELSE 0 END), 0) AS savings_total,
                    COALESCE(SUM(CASE WHEN transaction_type = 'SHARE_PURCHASE' THEN amount ELSE 0 END), 0) AS shares_total,
                    COALESCE(SUM(amount), 0) AS total_amount
                FROM financial_transactions
                WHERE status = 'POSTED'
                  AND transaction_type IN ('CONTRIBUTION', 'SHARE_PURCHASE')
                  AND DATE(transaction_date) BETWEEN :period_start AND :today
                GROUP BY DATE(transaction_date)
                ORDER BY DATE(transaction_date) DESC
                """
            ),
            {"period_start": period_start, "today": today},
        )
        .mappings()
        .all()
    )

    daily_trend = [
        {
            "date": _iso(r["tx_date"]),
            "count": int(r["entry_count"] or 0),
            "savings_total": round(_to_float(r["savings_total"]), 2),
            "shares_total": round(_to_float(r["shares_total"]), 2),
            "total": round(_to_float(r["total_amount"]), 2),
        }
        for r in trend_rows
    ]

    return {
        "days": days,
        "date_from": period_start.isoformat(),
        "date_to": today.isoformat(),
        "as_of_eat": datetime.now(EAT).isoformat(),
        "kpis": {
            "today_total": round(_to_float(headline["today_total"]), 2)
            if headline
            else 0.0,
            "today_count": int(headline["today_count"] or 0) if headline else 0,
            "month_total": round(_to_float(headline["month_total"]), 2)
            if headline
            else 0.0,
            "shares_month_total": round(_to_float(headline["shares_month_total"]), 2)
            if headline
            else 0.0,
            "period_total": round(period_total, 2),
            "period_count": period_count,
            "average_deposit": round(avg_deposit, 2),
        },
        "by_channel": by_channel,
        "daily_trend": daily_trend,
    }


@router.get("/savings/withdrawals")
def list_admin_withdrawals(
    status_filter: Optional[str] = Query(None, alias="status"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    clauses = ["1 = 1"]
    params: dict = {}

    if status_filter and status_filter.strip().upper() != "ALL":
        sf = status_filter.strip().upper()
        if sf == "PENDING":
            clauses.append("wr.status IN ('SUBMITTED', 'UNDER_REVIEW')")
        elif sf == "APPROVED":
            clauses.append("wr.status IN ('APPROVED', 'PAID')")
        elif sf == "DECLINED":
            clauses.append("wr.status IN ('DECLINED', 'CANCELLED')")
        else:
            clauses.append("wr.status = :sf")
            params["sf"] = sf

    if search and search.strip():
        clauses.append(
            """(
                wr.request_number LIKE :q
                OR COALESCE(ft.transaction_number, '') LIKE :q
                OR m.member_number LIKE :q
                OR CONCAT_WS(' ', m.first_name, m.middle_name, m.last_name) LIKE :q
            )"""
        )
        params["q"] = f"%{search.strip()}%"

    where_sql = " AND ".join(clauses)

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    wr.withdrawal_request_id,
                    wr.request_number,
                    wr.requested_amount,
                    wr.requested_at,
                    wr.status AS request_status,
                    wr.decision_reason,
                    ma.member_account_id,
                    ma.account_number,
                    COALESCE(v.current_balance, 0) AS available_balance,
                    m.member_id,
                    m.member_number,
                    m.first_name,
                    m.middle_name,
                    m.last_name,
                    ft.financial_transaction_id,
                    ft.transaction_number,
                    ft.channel,
                    ft.external_reference,
                    ft.status AS tx_status,
                    ft.description,
                    u_req.display_name AS recorded_by,
                    u_rev.display_name AS reviewed_by
                FROM withdrawal_requests wr
                JOIN member_accounts ma ON ma.member_account_id = wr.member_account_id
                JOIN members m ON m.member_id = ma.member_id
                LEFT JOIN v_member_account_balances v ON v.member_account_id = ma.member_account_id
                LEFT JOIN financial_transactions ft ON ft.financial_transaction_id = wr.paid_transaction_id
                LEFT JOIN users u_req ON u_req.user_id = ft.created_by_user_id
                LEFT JOIN users u_rev ON u_rev.user_id = wr.reviewed_by_user_id
                WHERE {where_sql}
                ORDER BY
                    CASE WHEN wr.status IN ('SUBMITTED', 'UNDER_REVIEW') THEN 0 ELSE 1 END ASC,
                    wr.requested_at DESC,
                    wr.withdrawal_request_id DESC
                LIMIT 200
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    counts_row = (
        db.execute(
            text(
                """
                SELECT
                    COUNT(*) AS all_count,
                    SUM(CASE WHEN status IN ('SUBMITTED', 'UNDER_REVIEW') THEN 1 ELSE 0 END) AS pending_count,
                    COALESCE(SUM(CASE WHEN status IN ('SUBMITTED', 'UNDER_REVIEW') THEN requested_amount ELSE 0 END), 0) AS pending_amount,
                    SUM(CASE WHEN status IN ('APPROVED', 'PAID') THEN 1 ELSE 0 END) AS approved_count,
                    SUM(CASE WHEN status IN ('DECLINED', 'CANCELLED') THEN 1 ELSE 0 END) AS declined_count
                FROM withdrawal_requests
                """
            )
        )
        .mappings()
        .first()
    )

    def _ui_status(raw: str) -> str:
        if raw in ("SUBMITTED", "UNDER_REVIEW"):
            return "Pending"
        if raw in ("APPROVED", "PAID"):
            return "Approved"
        return "Declined"

    items = []
    for r in rows:
        amt = _to_float(r["requested_amount"])
        chan = r["channel"] or "OTHER"
        items.append(
            {
                "withdrawal_request_id": int(r["withdrawal_request_id"]),
                "request_number": r["request_number"],
                "transaction_number": r["transaction_number"] or r["request_number"],
                "member_id": int(r["member_id"]),
                "member_number": r["member_number"],
                "member_name": " ".join(
                    p for p in (r["first_name"], r["middle_name"], r["last_name"]) if p
                ),
                "account_number": r["account_number"],
                "available_balance": round(_to_float(r["available_balance"]), 2),
                "amount": round(amt, 2),
                "channel": chan,
                "method": FINANCE_CHANNEL_LABEL.get(chan, chan),
                "external_reference": r["external_reference"] or "—",
                "raw_status": r["request_status"],
                "status": _ui_status(r["request_status"]),
                "tx_status": r["tx_status"] or "",
                "requires_admin_approval": amt > WITHDRAWAL_APPROVAL_THRESHOLD,
                "requested_at": _iso(r["requested_at"]),
                "recorded_by": r["recorded_by"] or "Finance Desk",
                "reviewed_by": r["reviewed_by"] or None,
                "decision_reason": r["decision_reason"] or "",
                "description": r["description"] or "",
            }
        )

    return {
        "approval_threshold": WITHDRAWAL_APPROVAL_THRESHOLD,
        "counts": {
            "all": int(counts_row["all_count"] or 0) if counts_row else 0,
            "pending": int(counts_row["pending_count"] or 0) if counts_row else 0,
            "pending_amount": round(_to_float(counts_row["pending_amount"]), 2)
            if counts_row
            else 0.0,
            "approved": int(counts_row["approved_count"] or 0) if counts_row else 0,
            "declined": int(counts_row["declined_count"] or 0) if counts_row else 0,
        },
        "items": items,
    }


@router.post("/savings/withdrawals/{tx_ref}/decision")
def decide_admin_withdrawal(
    tx_ref: str,
    payload: AdminWithdrawalDecisionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    decision = payload.decision.strip().upper()
    if decision not in {"APPROVED", "DECLINED"}:
        raise HTTPException(
            status_code=422,
            detail="Decision must be APPROVED or DECLINED.",
        )

    reason = (payload.reason or "").strip()
    if decision == "DECLINED" and len(reason) < 5:
        raise HTTPException(
            status_code=422,
            detail="Please provide a brief reason (at least 5 characters) when declining.",
        )

    row = (
        db.execute(
            text(
                """
                SELECT
                    wr.withdrawal_request_id,
                    wr.request_number,
                    wr.member_account_id,
                    wr.requested_amount,
                    wr.status AS wr_status,
                    wr.paid_transaction_id,
                    ma.account_number,
                    ma.member_id,
                    m.member_number,
                    ft.financial_transaction_id,
                    ft.transaction_number,
                    ft.channel,
                    ft.status AS tx_status,
                    ft.created_by_user_id
                FROM withdrawal_requests wr
                JOIN member_accounts ma ON ma.member_account_id = wr.member_account_id
                JOIN members m ON m.member_id = ma.member_id
                LEFT JOIN financial_transactions ft ON ft.financial_transaction_id = wr.paid_transaction_id
                WHERE wr.request_number = :ref OR ft.transaction_number = :ref
                LIMIT 1
                """
            ),
            {"ref": tx_ref.strip()},
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Withdrawal request not found.")
    if row["wr_status"] not in ("SUBMITTED", "UNDER_REVIEW"):
        raise HTTPException(
            status_code=409,
            detail=f"Withdrawal request is already {row['wr_status'].lower()}.",
        )
    if not row["financial_transaction_id"] or row["tx_status"] != "PENDING":
        raise HTTPException(
            status_code=409,
            detail="Linked financial transaction is not in PENDING status.",
        )

    tx_id = int(row["financial_transaction_id"])
    amt = _to_dec(row["requested_amount"])
    now_eat = datetime.now(EAT).replace(tzinfo=None)
    channel_enum = row["channel"] or "BANK_TRANSFER"
    channel_name = FINANCE_CHANNEL_LABEL.get(channel_enum, channel_enum)
    tx_number = row["transaction_number"] or row["request_number"]

    if decision == "DECLINED":
        db.execute(
            text(
                """
                UPDATE withdrawal_requests
                SET status = 'DECLINED',
                    decision_reason = :reason,
                    reviewed_by_user_id = :uid
                WHERE withdrawal_request_id = :wrid
                """
            ),
            {
                "reason": reason,
                "uid": current_user.user_id,
                "wrid": row["withdrawal_request_id"],
            },
        )
        db.execute(
            text(
                """
                UPDATE financial_transactions
                SET status = 'REJECTED',
                    posted_by_user_id = :uid,
                    posted_at = :now_eat
                WHERE financial_transaction_id = :tid
                """
            ),
            {"uid": current_user.user_id, "now_eat": now_eat, "tid": tx_id},
        )
        db.execute(
            text(
                """
                INSERT INTO transaction_approval_events (
                    financial_transaction_id, approval_step, reviewer_user_id, decision, reason
                ) VALUES (:tid, 1, :uid, 'REJECTED', :reason)
                """
            ),
            {"tid": tx_id, "uid": current_user.user_id, "reason": reason},
        )
        member_uid = db.execute(
            text(
                "SELECT user_id FROM users WHERE member_id = :mid AND user_type = 'MEMBER' LIMIT 1"
            ),
            {"mid": int(row["member_id"])},
        ).scalar()
        
        if member_uid:
            db.execute(
                text(
                    """
                    INSERT INTO notifications (
                        user_id, event_code, notification_type, title, message,
                        target_path, entity_type, entity_id
                    ) VALUES (
                        :uid, 'WITHDRAWAL_DECLINED', 'WARNING', :title, :msg,
                        '/member/savings', 'financial_transactions', :eid
                    )
                    """
                ),
                {
                    "uid": int(member_uid),
                    "title": f"Withdrawal Declined: {tx_number}"[:180],
                    "msg": f"Your withdrawal request of KSh {float(amt):,.2f} from {row['account_number']} was declined. Reason: {reason}"[
                        :1000
                    ],
                    "eid": tx_id,
                },
            )
            
        notify_role(
            db,
            "ACCOUNTANT",
            event_code="WITHDRAWAL_DECLINED",
            title=f"Withdrawal Declined ({tx_number})",
            message=f"{current_user.display_name} declined withdrawal {tx_number} (KSh {float(amt):,.2f}) for {row['member_number']}. Reason: {reason}",
            target_path="/finance/transactions/history",
            entity_type="financial_transactions",
            entity_id=tx_id,
            notification_type="WARNING",
        )
    else:
        avail = _to_float(
            db.execute(
                text(
                    "SELECT current_balance FROM v_member_account_balances WHERE member_account_id = :maid"
                ),
                {"maid": row["member_account_id"]},
            ).scalar()
        )
        if float(amt) > avail:
            raise HTTPException(
                status_code=400,
                detail=f"Insufficient posted balance to approve. Available: KSh {avail:,.2f}.",
            )

        bca_id, cash_gl_id = _resolve_cash_account(db, channel_enum)
        sav_gl_id = _resolve_gl_by_type_and_hint(
            db, "LIABILITY", ["SAVINGS", "DEPOSIT", "MEMBER"]
        )

        db.execute(
            text(
                """
                UPDATE withdrawal_requests
                SET status = 'PAID',
                    decision_reason = :reason,
                    reviewed_by_user_id = :uid
                WHERE withdrawal_request_id = :wrid
                """
            ),
            {
                "reason": reason or "Approved by Administrator.",
                "uid": current_user.user_id,
                "wrid": row["withdrawal_request_id"],
            },
        )
        db.execute(
            text(
                """
                UPDATE financial_transactions
                SET status = 'POSTED',
                    posted_by_user_id = :uid,
                    posted_at = :now_eat
                WHERE financial_transaction_id = :tid
                """
            ),
            {"uid": current_user.user_id, "now_eat": now_eat, "tid": tx_id},
        )
        db.execute(
            text(
                """
                INSERT INTO member_account_entries (
                    financial_transaction_id, member_account_id, entry_type, direction, amount
                ) VALUES (:tid, :maid, 'WITHDRAWAL', 'DEBIT', :amt)
                """
            ),
            {"tid": tx_id, "maid": row["member_account_id"], "amt": amt},
        )
        _create_balanced_journal(
            db,
            tx_id=tx_id,
            entry_date=now_eat.date(),
            description=f"Approved withdrawal {tx_number} ({row['member_number']})",
            user_id=current_user.user_id,
            lines=[
                {
                    "gl_account_id": sav_gl_id,
                    "member_account_id": row["member_account_id"],
                    "debit": amt,
                    "credit": 0,
                    "description": f"Debit {row['account_number']}",
                },
                {
                    "gl_account_id": cash_gl_id,
                    "bank_cash_account_id": bca_id,
                    "debit": 0,
                    "credit": amt,
                    "description": f"Payout via {channel_name}",
                },
            ],
        )
        db.execute(
            text(
                """
                INSERT INTO transaction_approval_events (
                    financial_transaction_id, approval_step, reviewer_user_id, decision, reason
                ) VALUES (:tid, 1, :uid, 'APPROVED', :reason)
                """
            ),
            {
                "tid": tx_id,
                "uid": current_user.user_id,
                "reason": reason or "Approved by Administrator.",
            },
        )
        _notify_member(
            db,
            int(row["member_id"]),
            "WITHDRAWAL_PAID",
            f"Withdrawal Approved: {tx_number}",
            f"Your withdrawal of KSh {float(amt):,.2f} from {row['account_number']} has been approved and posted via {channel_name}.",
            "/member/savings",
            "financial_transactions",
            tx_id,
        )
        notify_role(
            db,
            "ACCOUNTANT",
            event_code="WITHDRAWAL_APPROVED",
            title=f"Withdrawal Approved ({tx_number})",
            message=f"{current_user.display_name} approved and posted withdrawal {tx_number} (KSh {float(amt):,.2f}) for {row['member_number']}.",
            target_path="/finance/transactions/history",
            entity_type="financial_transactions",
            entity_id=tx_id,
            notification_type="SUCCESS",
        )

    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id, after_data, reason
            ) VALUES (
                :uid, :action_code, 'financial_transactions', :tid, :after_data, :reason
            )
            """
        ),
        {
            "uid": current_user.user_id,
            "action_code": f"ADMIN_WITHDRAWAL_{decision}",
            "tid": tx_id,
            "after_data": json.dumps(
                {
                    "request_number": row["request_number"],
                    "transaction_number": tx_number,
                    "amount": float(amt),
                    "decision": decision,
                }
            ),
            "reason": reason or f"Administrator marked withdrawal as {decision}.",
        },
    )

    db.commit()
    return {
        "ok": True,
        "decision": decision,
        "transaction_number": tx_number,
        "sidebar_counts": _sidebar_counts(db, current_user.user_id),
    }


# ---------- Savings Accounts, Share Capital & Dividend Approvals ----------
SHARE_PAR_VALUE = 1000.0
MIN_ELIGIBLE_SHARES_VALUE = 10000.0  # 10 shares * KSh 1,000

ACCOUNT_TYPE_LABEL = {
    "NORMAL_SAVINGS": "Normal Savings",
    "SHARE_CAPITAL": "Share Capital",
    "FIXED_DEPOSIT": "Fixed Deposit",
    "WELFARE": "Welfare",
    "OTHER": "Other",
}

ACCOUNT_STATUS_LABEL = {
    "ACTIVE": "Active",
    "PENDING": "Pending",
    "FROZEN": "Frozen",
    "CLOSED": "Closed",
}


class AdminDividendDecisionRequest(BaseModel):
    decision: str = Field(..., max_length=20)  # APPROVED | CANCELLED
    reason: Optional[str] = Field(None, max_length=1000)


@router.get("/savings/accounts")
def list_admin_savings_accounts(
    search: Optional[str] = Query(None),
    account_type: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    clauses = ["sp.account_type <> 'SHARE_CAPITAL'"]
    params: dict = {}

    if search and search.strip():
        clauses.append(
            """(
                ma.account_number LIKE :q
                OR m.member_number LIKE :q
                OR CONCAT_WS(' ', m.first_name, m.middle_name, m.last_name) LIKE :q
            )"""
        )
        params["q"] = f"%{search.strip()}%"

    if account_type and account_type.strip() and account_type.strip() != "All Types":
        clauses.append("sp.account_type = :atype")
        params["atype"] = account_type.strip().upper()

    if (
        status_filter
        and status_filter.strip()
        and status_filter.strip() != "All Statuses"
    ):
        clauses.append("ma.status = :st")
        params["st"] = status_filter.strip().upper()

    where_sql = " AND ".join(clauses)

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    ma.member_account_id,
                    ma.account_number,
                    ma.status,
                    ma.opened_on,
                    sp.account_type,
                    sp.product_name,
                    m.member_id,
                    m.member_number,
                    m.first_name,
                    m.middle_name,
                    m.last_name,
                    COALESCE(v.current_balance, 0) AS balance,
                    (
                        SELECT MAX(ft.transaction_date)
                        FROM member_account_entries mae
                        JOIN financial_transactions ft
                          ON ft.financial_transaction_id = mae.financial_transaction_id
                        WHERE mae.member_account_id = ma.member_account_id
                          AND mae.direction = 'CREDIT'
                          AND ft.status = 'POSTED'
                    ) AS last_deposit_at
                FROM member_accounts ma
                JOIN savings_products sp ON sp.savings_product_id = ma.savings_product_id
                JOIN members m ON m.member_id = ma.member_id
                LEFT JOIN v_member_account_balances v
                  ON v.member_account_id = ma.member_account_id
                WHERE {where_sql}
                ORDER BY balance DESC, ma.member_account_id DESC
                LIMIT 300
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    kpi_row = (
        db.execute(
            text(
                """
                SELECT
                    COUNT(ma.member_account_id) AS total_accounts,
                    SUM(CASE WHEN ma.status = 'ACTIVE' THEN 1 ELSE 0 END) AS active_accounts,
                    COALESCE(SUM(v.current_balance), 0) AS total_balance,
                    COUNT(DISTINCT CASE WHEN ma.status = 'ACTIVE' THEN ma.member_id END) AS active_members
                FROM member_accounts ma
                JOIN savings_products sp ON sp.savings_product_id = ma.savings_product_id
                LEFT JOIN v_member_account_balances v
                  ON v.member_account_id = ma.member_account_id
                WHERE sp.account_type <> 'SHARE_CAPITAL'
                """
            )
        )
        .mappings()
        .first()
    )

    total_accounts = int(kpi_row["total_accounts"] or 0) if kpi_row else 0
    active_accounts = int(kpi_row["active_accounts"] or 0) if kpi_row else 0
    total_balance = _to_float(kpi_row["total_balance"]) if kpi_row else 0.0
    active_members = int(kpi_row["active_members"] or 0) if kpi_row else 0
    avg_balance = (total_balance / active_members) if active_members > 0 else 0.0
    active_pct = (
        round((active_accounts / total_accounts) * 100, 1)
        if total_accounts > 0
        else 0.0
    )

    product_rows = (
        db.execute(
            text(
                """
                SELECT DISTINCT account_type
                FROM savings_products
                WHERE account_type <> 'SHARE_CAPITAL' AND is_active = TRUE
                ORDER BY account_type ASC
                """
            )
        )
        .mappings()
        .all()
    )

    return {
        "kpis": {
            "total_balance": round(total_balance, 2),
            "total_accounts": total_accounts,
            "active_accounts": active_accounts,
            "active_percent": active_pct,
            "average_balance": round(avg_balance, 2),
        },
        "account_types": [
            {
                "value": r["account_type"],
                "label": ACCOUNT_TYPE_LABEL.get(r["account_type"], r["account_type"]),
            }
            for r in product_rows
        ],
        "items": [
            {
                "member_account_id": int(r["member_account_id"]),
                "account_number": r["account_number"],
                "member_number": r["member_number"],
                "member_name": " ".join(
                    p for p in (r["first_name"], r["middle_name"], r["last_name"]) if p
                ),
                "account_type": r["account_type"],
                "type_label": r["product_name"]
                or ACCOUNT_TYPE_LABEL.get(r["account_type"], r["account_type"]),
                "balance": round(_to_float(r["balance"]), 2),
                "last_deposit": _iso(r["last_deposit_at"]),
                "raw_status": r["status"],
                "status": ACCOUNT_STATUS_LABEL.get(r["status"], r["status"]),
            }
            for r in rows
        ],
    }


@router.get("/savings/share-capital")
def list_admin_share_capital(
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    clauses = ["sp.account_type = 'SHARE_CAPITAL'"]
    params: dict = {}

    if search and search.strip():
        clauses.append(
            """(
                m.member_number LIKE :q
                OR CONCAT_WS(' ', m.first_name, m.middle_name, m.last_name) LIKE :q
            )"""
        )
        params["q"] = f"%{search.strip()}%"

    where_sql = " AND ".join(clauses)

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
                    ma.account_number,
                    COALESCE(v.current_balance, 0) AS total_value,
                    (
                        SELECT MAX(ft.transaction_date)
                        FROM member_account_entries mae
                        JOIN financial_transactions ft
                          ON ft.financial_transaction_id = mae.financial_transaction_id
                        WHERE mae.member_account_id = ma.member_account_id
                          AND ft.status = 'POSTED'
                    ) AS last_updated_at
                FROM member_accounts ma
                JOIN savings_products sp ON sp.savings_product_id = ma.savings_product_id
                JOIN members m ON m.member_id = ma.member_id
                LEFT JOIN v_member_account_balances v
                  ON v.member_account_id = ma.member_account_id
                WHERE {where_sql}
                ORDER BY total_value DESC, m.member_number ASC
                LIMIT 300
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    kpi_row = (
        db.execute(
            text(
                """
                SELECT
                    COALESCE(SUM(v.current_balance), 0) AS total_capital,
                    COUNT(DISTINCT CASE WHEN COALESCE(v.current_balance, 0) >= :min_val THEN ma.member_id END) AS eligible_count
                FROM member_accounts ma
                JOIN savings_products sp ON sp.savings_product_id = ma.savings_product_id
                LEFT JOIN v_member_account_balances v
                  ON v.member_account_id = ma.member_account_id
                WHERE sp.account_type = 'SHARE_CAPITAL'
                """
            ),
            {"min_val": MIN_ELIGIBLE_SHARES_VALUE},
        )
        .mappings()
        .first()
    )

    total_capital = _to_float(kpi_row["total_capital"]) if kpi_row else 0.0
    total_units = int(round(total_capital / SHARE_PAR_VALUE))
    eligible_count = int(kpi_row["eligible_count"] or 0) if kpi_row else 0

    return {
        "par_value": SHARE_PAR_VALUE,
        "min_eligible_shares": int(MIN_ELIGIBLE_SHARES_VALUE / SHARE_PAR_VALUE),
        "kpis": {
            "total_share_capital": round(total_capital, 2),
            "total_units": total_units,
            "eligible_shareholders": eligible_count,
        },
        "items": [
            {
                "member_id": int(r["member_id"]),
                "member_number": r["member_number"],
                "account_number": r["account_number"],
                "member_name": " ".join(
                    p for p in (r["first_name"], r["middle_name"], r["last_name"]) if p
                ),
                "total_value": round(_to_float(r["total_value"]), 2),
                "units": round(_to_float(r["total_value"]) / SHARE_PAR_VALUE, 2),
                "last_updated": _iso(r["last_updated_at"]),
            }
            for r in rows
        ],
    }


@router.get("/savings/dividends")
def get_admin_dividends(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    totals_row = (
        db.execute(
            text(
                """
                SELECT
                    COALESCE(SUM(CASE WHEN sp.account_type = 'SHARE_CAPITAL' THEN v.current_balance ELSE 0 END), 0) AS total_shares,
                    COALESCE(SUM(CASE WHEN sp.account_type <> 'SHARE_CAPITAL' THEN v.current_balance ELSE 0 END), 0) AS total_deposits
                FROM member_accounts ma
                JOIN savings_products sp ON sp.savings_product_id = ma.savings_product_id
                LEFT JOIN v_member_account_balances v
                  ON v.member_account_id = ma.member_account_id
                WHERE ma.status IN ('ACTIVE', 'FROZEN')
                """
            )
        )
        .mappings()
        .first()
    )

    runs = (
        db.execute(
            text(
                """
                SELECT
                    dr.dividend_run_id,
                    dr.run_name,
                    dr.financial_year,
                    dr.account_type,
                    dr.rate_percent,
                    dr.status,
                    dr.created_at,
                    u_app.display_name AS approved_by,
                    u_post.display_name AS posted_by,
                    COUNT(da.dividend_allocation_id) AS member_count,
                    COALESCE(SUM(da.allocated_amount), 0) AS total_allocated
                FROM dividend_runs dr
                LEFT JOIN dividend_allocations da ON da.dividend_run_id = dr.dividend_run_id
                LEFT JOIN users u_app ON u_app.user_id = dr.approved_by_user_id
                LEFT JOIN users u_post ON u_post.user_id = dr.posted_by_user_id
                GROUP BY
                    dr.dividend_run_id, dr.run_name, dr.financial_year,
                    dr.account_type, dr.rate_percent, dr.status,
                    dr.created_at, u_app.display_name, u_post.display_name
                ORDER BY dr.financial_year DESC, dr.dividend_run_id DESC
                """
            )
        )
        .mappings()
        .all()
    )

    return {
        "base": {
            "total_shares_value": round(_to_float(totals_row["total_shares"]), 2)
            if totals_row
            else 0.0,
            "total_deposits_value": round(_to_float(totals_row["total_deposits"]), 2)
            if totals_row
            else 0.0,
        },
        "runs": [
            {
                "dividend_run_id": int(r["dividend_run_id"]),
                "run_name": r["run_name"],
                "financial_year": int(r["financial_year"]),
                "account_type": r["account_type"],
                "account_type_label": ACCOUNT_TYPE_LABEL.get(
                    r["account_type"], r["account_type"]
                ),
                "rate_percent": _to_float(r["rate_percent"]),
                "status": r["status"],
                "member_count": int(r["member_count"] or 0),
                "total_allocated": round(_to_float(r["total_allocated"]), 2),
                "approved_by": r["approved_by"] or None,
                "posted_by": r["posted_by"] or None,
                "created_at": _iso(r["created_at"]),
            }
            for r in runs
        ],
    }


@router.post("/savings/dividends/{run_id}/decision")
def decide_admin_dividend_run(
    run_id: int,
    payload: AdminDividendDecisionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    decision = payload.decision.strip().upper()
    if decision not in {"APPROVED", "CANCELLED"}:
        raise HTTPException(
            status_code=422,
            detail="Decision must be APPROVED or CANCELLED.",
        )

    run_row = (
        db.execute(
            text(
                """
                SELECT dividend_run_id, run_name, financial_year, account_type, rate_percent, status
                FROM dividend_runs
                WHERE dividend_run_id = :rid
                """
            ),
            {"rid": run_id},
        )
        .mappings()
        .first()
    )
    if not run_row:
        raise HTTPException(status_code=404, detail="Dividend run not found.")

    if run_row["status"] not in ("DRAFT", "REVIEW"):
        raise HTTPException(
            status_code=409,
            detail=f"Dividend run is already {run_row['status'].lower()}.",
        )

    reason = (payload.reason or "").strip()

    db.execute(
        text(
            """
            UPDATE dividend_runs
            SET status = :st,
                approved_by_user_id = :uid
            WHERE dividend_run_id = :rid
            """
        ),
        {"st": decision, "uid": current_user.user_id, "rid": run_id},
    )

    notify_role(
        db,
        "ACCOUNTANT",
        event_code=f"DIVIDEND_RUN_{decision}",
        title=f"Dividend Run {decision.title()}: {run_row['run_name']}",
        message=(
            f"{current_user.display_name} approved {run_row['run_name']} "
            f"({float(run_row['rate_percent']):.2f}%) for FY {run_row['financial_year']}. "
            f"Finance may now post disbursements."
            if decision == "APPROVED"
            else f"{current_user.display_name} cancelled {run_row['run_name']} "
            f"(FY {run_row['financial_year']}). {reason}"
        ),
        target_path="/finance/dividends",
        entity_type="dividend_runs",
        entity_id=run_id,
        notification_type="SUCCESS" if decision == "APPROVED" else "WARNING",
    )

    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id, after_data, reason
            ) VALUES (
                :uid, :action_code, 'dividend_runs', :rid, :after_data, :reason
            )
            """
        ),
        {
            "uid": current_user.user_id,
            "action_code": f"DIVIDEND_RUN_{decision}",
            "rid": run_id,
            "after_data": json.dumps(
                {
                    "run_name": run_row["run_name"],
                    "financial_year": int(run_row["financial_year"]),
                    "rate_percent": _to_float(run_row["rate_percent"]),
                    "status": decision,
                }
            ),
            "reason": reason or f"Administrator marked dividend run as {decision}.",
        },
    )

    db.commit()
    return {"ok": True, "dividend_run_id": run_id, "status": decision}
