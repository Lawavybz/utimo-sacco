from datetime import date
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routers.auth import get_current_user, get_user_roles
from models import User
from app.core.notifications import notify_role

router = APIRouter(prefix="/api/members", tags=["Members"])

STAFF_VIEW_ROLES = {"ADMINISTRATOR", "CREDIT_OFFICER"}


# ---------- Schemas ----------
class ContactUpdateRequest(BaseModel):
    phone_e164: Optional[str] = Field(None, min_length=9, max_length=20)
    email: Optional[str] = Field(None, max_length=254)


# ---------- Helpers ----------
def _to_float(value) -> float:
    if value is None:
        return 0.0
    if isinstance(value, Decimal):
        return float(value)
    return float(value)


def _require_member(current_user: User) -> int:
    if current_user.user_type != "MEMBER" or not current_user.member_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This endpoint is restricted to SACCO member accounts.",
        )
    return current_user.member_id


def _require_staff(db: Session, current_user: User) -> None:
    roles = set(get_user_roles(db, current_user.user_id))
    if current_user.user_type != "STAFF" or not (roles & STAFF_VIEW_ROLES):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view member records.",
        )


def _fetch_member_core(db: Session, member_id: int) -> dict:
    row = (
        db.execute(
            text(
                """
            SELECT
                m.member_id,
                m.member_number,
                m.first_name,
                m.middle_name,
                m.last_name,
                m.phone_e164,
                m.email,
                m.national_id_last4,
                m.date_of_birth,
                m.occupation_type,
                m.joined_on,
                m.status,
                b.branch_id,
                b.branch_code,
                b.branch_name
            FROM members m
            LEFT JOIN branches b ON b.branch_id = m.branch_id
            WHERE m.member_id = :member_id
            """
            ),
            {"member_id": member_id},
        )
        .mappings()
        .first()
    )

    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Member record not found.",
        )

    parts = [row["first_name"], row["middle_name"], row["last_name"]]
    full_name = " ".join(p for p in parts if p)
    return {
        "member_id": row["member_id"],
        "member_number": row["member_number"],
        "full_name": full_name,
        "first_name": row["first_name"],
        "middle_name": row["middle_name"],
        "last_name": row["last_name"],
        "phone_e164": row["phone_e164"],
        "email": row["email"],
        "national_id_last4": row["national_id_last4"],
        "date_of_birth": row["date_of_birth"].isoformat()
        if row["date_of_birth"]
        else None,
        "occupation_type": row["occupation_type"],
        "joined_on": row["joined_on"].isoformat() if row["joined_on"] else None,
        "status": row["status"],
        "branch": {
            "branch_id": row["branch_id"],
            "branch_code": row["branch_code"],
            "branch_name": row["branch_name"],
        }
        if row["branch_id"]
        else None,
    }


def _fetch_member_vehicles(
    db: Session, member_id: int, target_date: date
) -> list[dict]:
    rows = (
        db.execute(
            text(
                """
            SELECT
                v.vehicle_id,
                v.registration_number,
                v.make,
                v.model,
                v.seating_capacity,
                v.status AS vehicle_status,
                v.insurance_expires_on,
                v.operating_permit_expires_on,
                r.route_id,
                r.route_code,
                r.route_name,
                mvr.relationship_type,
                mvr.is_primary,
                mvr.valid_from,
                mvr.valid_to,
                d.vehicle_daily_due_id,
                d.amount_due AS today_amount_due,
                d.status AS today_due_status,
                d.waiver_reason AS today_waiver_reason,
                d.waiver_note AS today_waiver_note,
                COALESCE(cs.amount_paid, 0) AS today_amount_paid,
                (
                    SELECT vcr.amount_per_day
                    FROM vehicle_contribution_rates vcr
                    WHERE vcr.seating_capacity = v.seating_capacity
                      AND (vcr.route_id = v.route_id OR vcr.route_id IS NULL)
                      AND vcr.valid_from <= :target_date
                      AND (vcr.valid_to IS NULL OR vcr.valid_to >= :target_date)
                    ORDER BY (vcr.route_id IS NOT NULL) DESC, vcr.valid_from DESC
                    LIMIT 1
                ) AS daily_rate
            FROM member_vehicle_roles mvr
            JOIN vehicles v ON v.vehicle_id = mvr.vehicle_id
            LEFT JOIN routes r ON r.route_id = v.route_id
            LEFT JOIN vehicle_daily_dues d
              ON d.vehicle_id = v.vehicle_id AND d.due_date = :target_date
            LEFT JOIN v_vehicle_daily_collection_status cs
              ON cs.vehicle_daily_due_id = d.vehicle_daily_due_id
            WHERE mvr.member_id = :member_id
              AND (mvr.valid_to IS NULL OR mvr.valid_to >= :target_date)
            ORDER BY mvr.is_primary DESC, v.registration_number ASC
            """
            ),
            {"member_id": member_id, "target_date": target_date},
        )
        .mappings()
        .all()
    )

    vehicles = []
    for row in rows:
        due_status = row["today_due_status"] or "NO_DUE_RECORDED"
        expected = (
            _to_float(row["today_amount_due"])
            if row["today_amount_due"] is not None
            else _to_float(row["daily_rate"])
        )
        paid = _to_float(row["today_amount_paid"])

        vehicles.append(
            {
                "vehicle_id": row["vehicle_id"],
                "registration_number": row["registration_number"],
                "make": row["make"],
                "model": row["model"],
                "seating_capacity": row["seating_capacity"],
                "status": row["vehicle_status"],
                "relationship_type": row["relationship_type"],
                "is_primary": bool(row["is_primary"]),
                "route": {
                    "route_id": row["route_id"],
                    "route_code": row["route_code"],
                    "route_name": row["route_name"],
                }
                if row["route_id"]
                else None,
                "insurance_expires_on": row["insurance_expires_on"].isoformat()
                if row["insurance_expires_on"]
                else None,
                "operating_permit_expires_on": row[
                    "operating_permit_expires_on"
                ].isoformat()
                if row["operating_permit_expires_on"]
                else None,
                "daily_rate": _to_float(row["daily_rate"]),
                "today_contribution": {
                    "date": target_date.isoformat(),
                    "expected_amount": expected,
                    "amount_paid": paid,
                    "status": due_status,
                    "waiver_reason": row["today_waiver_reason"],
                    "waiver_note": row["today_waiver_note"],
                },
            }
        )
    return vehicles


def _fetch_member_accounts(db: Session, member_id: int) -> list[dict]:
    rows = (
        db.execute(
            text(
                """
            SELECT
                ma.member_account_id,
                ma.account_number,
                ma.status,
                ma.opened_on,
                sp.savings_product_id,
                sp.product_code,
                sp.product_name,
                sp.account_type,
                sp.withdrawal_notice_days,
                sp.dividend_eligible,
                COALESCE(bal.current_balance, 0) AS current_balance
            FROM member_accounts ma
            JOIN savings_products sp ON sp.savings_product_id = ma.savings_product_id
            LEFT JOIN v_member_account_balances bal
              ON bal.member_account_id = ma.member_account_id
            WHERE ma.member_id = :member_id
            ORDER BY sp.account_type ASC, ma.opened_on ASC
            """
            ),
            {"member_id": member_id},
        )
        .mappings()
        .all()
    )

    return [
        {
            "member_account_id": row["member_account_id"],
            "account_number": row["account_number"],
            "status": row["status"],
            "opened_on": row["opened_on"].isoformat() if row["opened_on"] else None,
            "product_code": row["product_code"],
            "product_name": row["product_name"],
            "account_type": row["account_type"],
            "withdrawal_notice_days": row["withdrawal_notice_days"],
            "dividend_eligible": bool(row["dividend_eligible"]),
            "current_balance": _to_float(row["current_balance"]),
        }
        for row in rows
    ]


def _fetch_member_loan_summary(db: Session, member_id: int) -> dict:
    rows = (
        db.execute(
            text(
                """
            SELECT
                l.loan_id,
                l.loan_number,
                l.principal_approved,
                l.status,
                COALESCE(rt.principal_repaid, 0) AS principal_repaid
            FROM loans l
            LEFT JOIN v_loan_repayment_totals rt ON rt.loan_id = l.loan_id
            WHERE l.member_id = :member_id
              AND l.status IN ('APPROVED', 'ACTIVE', 'IN_ARREARS', 'DEFAULTED')
            """
            ),
            {"member_id": member_id},
        )
        .mappings()
        .all()
    )

    outstanding = 0.0
    active_count = len(rows)
    for row in rows:
        principal_bal = max(
            0.0,
            _to_float(row["principal_approved"]) - _to_float(row["principal_repaid"]),
        )
        outstanding += principal_bal

    return {
        "active_loan_count": active_count,
        "total_outstanding_principal": round(outstanding, 2),
    }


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


@router.get("/me/savings")
def get_my_savings(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)
    today = date.today()
    accounts = _fetch_member_accounts(db, member_id)
    vehicles = _fetch_member_vehicles(db, member_id, today)

    recent_dues = (
        db.execute(
            text(
                """
            SELECT
                d.vehicle_daily_due_id,
                v.registration_number,
                d.due_date,
                d.amount_due,
                COALESCE(cs.amount_paid, 0) AS amount_paid,
                d.status,
                d.waiver_reason,
                d.waiver_note
            FROM member_vehicle_roles mvr
            JOIN vehicles v ON v.vehicle_id = mvr.vehicle_id
            JOIN vehicle_daily_dues d ON d.vehicle_id = v.vehicle_id
            LEFT JOIN v_vehicle_daily_collection_status cs
              ON cs.vehicle_daily_due_id = d.vehicle_daily_due_id
            WHERE mvr.member_id = :member_id
            ORDER BY d.due_date DESC, v.registration_number ASC
            LIMIT :limit
            """
            ),
            {"member_id": member_id, "limit": limit},
        )
        .mappings()
        .all()
    )

    return {
        "read_only": True,
        "accounts": accounts,
        "vehicles": vehicles,
        "recent_daily_dues": [
            {
                "vehicle_daily_due_id": r["vehicle_daily_due_id"],
                "registration_number": r["registration_number"],
                "due_date": r["due_date"].isoformat(),
                "amount_due": _to_float(r["amount_due"]),
                "amount_paid": _to_float(r["amount_paid"]),
                "status": r["status"],
                "waiver_reason": r["waiver_reason"],
                "waiver_note": r["waiver_note"],
            }
            for r in recent_dues
        ],
    }


@router.get("/me/statements")
def get_my_statements(
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    transaction_type: Optional[str] = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)
    filters = ["ft.member_id = :member_id", "ft.status = 'POSTED'"]
    params: dict = {"member_id": member_id, "limit": limit, "offset": offset}

    if from_date:
        filters.append("DATE(ft.transaction_date) >= :from_date")
        params["from_date"] = from_date
    if to_date:
        filters.append("DATE(ft.transaction_date) <= :to_date")
        params["to_date"] = to_date
    if transaction_type:
        filters.append("ft.transaction_type = :transaction_type")
        params["transaction_type"] = transaction_type.upper()

    where_sql = " AND ".join(filters)

    rows = (
        db.execute(
            text(
                f"""
            SELECT
                ft.financial_transaction_id,
                ft.transaction_number,
                ft.transaction_type,
                ft.transaction_date,
                ft.amount,
                ft.currency,
                ft.channel,
                ft.external_reference,
                ft.status,
                ft.description,
                v.registration_number AS vehicle_registration
            FROM financial_transactions ft
            LEFT JOIN vehicles v ON v.vehicle_id = ft.vehicle_id
            WHERE {where_sql}
            ORDER BY ft.transaction_date DESC, ft.financial_transaction_id DESC
            LIMIT :limit OFFSET :offset
            """
            ),
            params,
        )
        .mappings()
        .all()
    )

    total = (
        db.execute(
            text(f"SELECT COUNT(*) FROM financial_transactions ft WHERE {where_sql}"),
            params,
        ).scalar()
        or 0
    )

    return {
        "read_only": True,
        "status_scope": "POSTED_ONLY",
        "total": int(total),
        "items": [
            {
                "financial_transaction_id": r["financial_transaction_id"],
                "transaction_number": r["transaction_number"],
                "transaction_type": r["transaction_type"],
                "transaction_date": r["transaction_date"].isoformat(),
                "amount": _to_float(r["amount"]),
                "currency": r["currency"],
                "channel": r["channel"],
                "external_reference": r["external_reference"],
                "status": r["status"],
                "description": r["description"],
                "vehicle_registration": r["vehicle_registration"],
            }
            for r in rows
        ],
    }


# ---------- Staff Read Endpoints ----------
@router.get("")
def list_members(
    search: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_staff(db, current_user)
    filters = ["1 = 1"]
    params: dict = {"limit": limit, "offset": offset}

    if search and search.strip():
        filters.append(
            "(m.member_number LIKE :q OR m.first_name LIKE :q OR m.last_name LIKE :q OR m.phone_e164 LIKE :q)"
        )
        params["q"] = f"%{search.strip()}%"
    if status_filter:
        filters.append("m.status = :status_filter")
        params["status_filter"] = status_filter.upper()

    where_sql = " AND ".join(filters)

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
                m.phone_e164,
                m.email,
                m.status,
                m.joined_on,
                (
                    SELECT COUNT(*)
                    FROM member_vehicle_roles mvr
                    WHERE mvr.member_id = m.member_id AND mvr.valid_to IS NULL
                ) AS vehicle_count,
                COALESCE((
                    SELECT SUM(bal.current_balance)
                    FROM v_member_account_balances bal
                    WHERE bal.member_id = m.member_id
                ), 0) AS total_balance
            FROM members m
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

    total = (
        db.execute(
            text(f"SELECT COUNT(*) FROM members m WHERE {where_sql}"),
            params,
        ).scalar()
        or 0
    )

    return {
        "total": int(total),
        "items": [
            {
                "member_id": r["member_id"],
                "member_number": r["member_number"],
                "full_name": " ".join(
                    p for p in [r["first_name"], r["middle_name"], r["last_name"]] if p
                ),
                "phone_e164": r["phone_e164"],
                "email": r["email"],
                "status": r["status"],
                "joined_on": r["joined_on"].isoformat() if r["joined_on"] else None,
                "vehicle_count": int(r["vehicle_count"]),
                "total_balance": _to_float(r["total_balance"]),
            }
            for r in rows
        ],
    }


@router.get("/{member_id}")
def get_member_detail(
    member_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_staff(db, current_user)
    return {
        "member": _fetch_member_core(db, member_id),
        "accounts": _fetch_member_accounts(db, member_id),
        "vehicles": _fetch_member_vehicles(db, member_id, date.today()),
        "loans": _fetch_member_loan_summary(db, member_id),
    }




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
