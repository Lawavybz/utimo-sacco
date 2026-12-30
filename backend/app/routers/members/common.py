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


