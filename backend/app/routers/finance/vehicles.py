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

# =============================================================================
# Vehicle Daily Contributions (ACCOUNTANT ONLY — Privacy by Design: NO Owner PII)
# =============================================================================
class VehicleContributionRequest(BaseModel):
    registration_number: str = Field(..., min_length=3, max_length=20)
    amount: float = Field(..., gt=0)
    transaction_date: Optional[str] = None
    channel: str = Field("MPESA_PAYBILL", max_length=30)
    external_reference: str = Field(..., min_length=2, max_length=120)
    description: Optional[str] = Field(None, max_length=500)


def _require_accountant_only(current_user: User, db: Session) -> set[str]:
    roles = set(get_user_roles(db, current_user.user_id))
    if "ACCOUNTANT" not in roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Vehicle daily contributions can only be recorded by Finance (ACCOUNTANT role).",
        )
    return roles


def _normalize_vehicle_plate(raw: str) -> str:
    return " ".join((raw or "").strip().upper().split())


def _resolve_active_vehicle_rate(
    db: Session,
    route_id: Optional[int],
    seating_capacity: int,
    as_of_date: date,
) -> tuple[Optional[int], Decimal]:
    if route_id is not None:
        row = (
            db.execute(
                text(
                    """
                    SELECT contribution_rate_id, amount_per_day
                    FROM vehicle_contribution_rates
                    WHERE route_id = :rid
                      AND seating_capacity = :cap
                      AND valid_from <= :dt
                      AND (valid_to IS NULL OR valid_to >= :dt)
                    ORDER BY valid_from DESC, contribution_rate_id DESC
                    LIMIT 1
                    """
                ),
                {"rid": route_id, "cap": seating_capacity, "dt": as_of_date},
            )
            .mappings()
            .first()
        )
        if row:
            return int(row["contribution_rate_id"]), _to_dec(row["amount_per_day"])

    row = (
        db.execute(
            text(
                """
                SELECT contribution_rate_id, amount_per_day
                FROM vehicle_contribution_rates
                WHERE route_id IS NULL
                  AND seating_capacity = :cap
                  AND valid_from <= :dt
                  AND (valid_to IS NULL OR valid_to >= :dt)
                ORDER BY valid_from DESC, contribution_rate_id DESC
                LIMIT 1
                """
            ),
            {"cap": seating_capacity, "dt": as_of_date},
        )
        .mappings()
        .first()
    )
    if row:
        return int(row["contribution_rate_id"]), _to_dec(row["amount_per_day"])
    return None, Decimal("0.00")


@router.get("/vehicles/lookup")
def lookup_vehicle_by_plate(
    plate: str = Query(..., min_length=2, max_length=20),
    date_str: Optional[str] = Query(None, alias="date"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Privacy-preserving plate lookup for Finance. NEVER returns owner PII."""
    _require_accountant_only(current_user, db)
    norm_plate = _normalize_vehicle_plate(plate)
    try:
        as_of = _parse_tx_datetime(date_str).date() if date_str else date.today()
    except Exception:
        as_of = date.today()

    veh = (
        db.execute(
            text(
                """
                SELECT
                    v.vehicle_id,
                    v.registration_number,
                    v.make,
                    v.model,
                    v.seating_capacity,
                    v.route_id,
                    r.route_code,
                    r.route_name,
                    v.status
                FROM vehicles v
                LEFT JOIN routes r ON r.route_id = v.route_id
                WHERE UPPER(TRIM(v.registration_number)) = :plate
                   OR REPLACE(UPPER(v.registration_number), ' ', '') = REPLACE(:plate, ' ', '')
                LIMIT 1
                """
            ),
            {"plate": norm_plate},
        )
        .mappings()
        .first()
    )
    if not veh:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No registered vehicle found with plate '{norm_plate}'.",
        )

    owner_exists = (
        db.execute(
            text(
                """
                SELECT 1
                FROM member_vehicle_roles
                WHERE vehicle_id = :vid
                  AND relationship_type = 'OWNER'
                  AND (valid_to IS NULL OR valid_to >= :dt)
                LIMIT 1
                """
            ),
            {"vid": veh["vehicle_id"], "dt": as_of},
        ).first()
        is not None
    )

    _, active_rate = _resolve_active_vehicle_rate(
        db, veh["route_id"], int(veh["seating_capacity"] or 0), as_of
    )

    due_row = (
        db.execute(
            text(
                """
                SELECT
                    d.vehicle_daily_due_id,
                    d.amount_due,
                    d.status,
                    d.waiver_reason,
                    COALESCE(
                        (
                            SELECT SUM(p.amount_applied)
                            FROM vehicle_due_payments p
                            JOIN financial_transactions ft
                              ON ft.financial_transaction_id = p.financial_transaction_id
                             AND ft.status = 'POSTED'
                            WHERE p.vehicle_daily_due_id = d.vehicle_daily_due_id
                        ),
                        0
                    ) AS amount_paid
                FROM vehicle_daily_dues d
                WHERE d.vehicle_id = :vid AND d.due_date = :dt
                LIMIT 1
                """
            ),
            {"vid": veh["vehicle_id"], "dt": as_of},
        )
        .mappings()
        .first()
    )

    if due_row:
        amount_due = _to_float(due_row["amount_due"])
        amount_paid = _to_float(due_row["amount_paid"])
        due_status = due_row["status"]
        waiver_reason = due_row["waiver_reason"]
    else:
        amount_due = _to_float(active_rate)
        amount_paid = 0.0
        due_status = "NOT_RECORDED"
        waiver_reason = None

    return {
        "vehicle_id": int(veh["vehicle_id"]),
        "registration_number": veh["registration_number"],
        "make": veh["make"],
        "model": veh["model"],
        "seating_capacity": int(veh["seating_capacity"]),
        "route_code": veh["route_code"],
        "route_name": veh["route_name"],
        "status": veh["status"],
        "date": as_of.isoformat(),
        "daily_rate": _to_float(active_rate),
        "amount_due": amount_due,
        "amount_paid": amount_paid,
        "balance_due": max(0.0, round(amount_due - amount_paid, 2)),
        "due_status": due_status,
        "waiver_reason": waiver_reason,
        "has_active_owner": owner_exists,
    }


@router.get("/vehicle-contributions/recent")
def list_recent_vehicle_contributions(
    limit: int = Query(25, ge=1, le=100),
    plate: Optional[str] = Query(None, max_length=20),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Recent posted vehicle contributions for Finance. NEVER returns owner PII."""
    _require_accountant_only(current_user, db)
    params: dict = {"lim": limit}
    where = "ft.vehicle_id IS NOT NULL AND ft.transaction_type = 'CONTRIBUTION'"
    if plate and plate.strip():
        params["plate"] = f"%{_normalize_vehicle_plate(plate)}%"
        where += " AND UPPER(v.registration_number) LIKE :plate"

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    ft.financial_transaction_id,
                    ft.transaction_number,
                    ft.transaction_date,
                    ft.amount,
                    ft.channel,
                    ft.external_reference,
                    ft.status,
                    ft.description,
                    v.registration_number,
                    v.make,
                    v.model,
                    r.route_code,
                    r.route_name
                FROM financial_transactions ft
                JOIN vehicles v ON v.vehicle_id = ft.vehicle_id
                LEFT JOIN routes r ON r.route_id = v.route_id
                WHERE {where}
                ORDER BY ft.transaction_date DESC, ft.financial_transaction_id DESC
                LIMIT :lim
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    items = []
    for r in rows:
        chan = r["channel"]
        items.append(
            {
                "transaction_id": int(r["financial_transaction_id"]),
                "transaction_number": r["transaction_number"],
                "transaction_date": _iso(r["transaction_date"]),
                "amount": _to_float(r["amount"]),
                "channel": chan,
                "channel_label": CHANNEL_LABEL.get(chan, chan),
                "external_reference": r["external_reference"],
                "status": r["status"],
                "description": r["description"],
                "registration_number": r["registration_number"],
                "vehicle_label": " ".join(p for p in [r["make"], r["model"]] if p) or "Matatu",
                "route_code": r["route_code"],
                "route_name": r["route_name"],
            }
        )
    return {"items": items}


@router.post("/vehicle-contributions", status_code=status.HTTP_201_CREATED)
def record_vehicle_contribution(
    payload: VehicleContributionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Post a daily vehicle contribution by plate number ONLY (Accountant only).
    Resolves the linked owner internally and credits their NORMAL_SAVINGS account.
    NEVER returns owner name, member number, phone, or email in the response.
    """
    _require_accountant_only(current_user, db)
    norm_plate = _normalize_vehicle_plate(payload.registration_number)
    tx_dt = _parse_tx_datetime(payload.transaction_date)
    due_date = tx_dt.date()
    amt = _to_dec(payload.amount)
    channel_enum = _normalize_channel(payload.channel)
    ext_ref = payload.external_reference.strip()

    veh = (
        db.execute(
            text(
                """
                SELECT
                    v.vehicle_id,
                    v.registration_number,
                    v.make,
                    v.model,
                    v.seating_capacity,
                    v.route_id,
                    r.route_code,
                    r.route_name,
                    v.status
                FROM vehicles v
                LEFT JOIN routes r ON r.route_id = v.route_id
                WHERE UPPER(TRIM(v.registration_number)) = :plate
                   OR REPLACE(UPPER(v.registration_number), ' ', '') = REPLACE(:plate, ' ', '')
                LIMIT 1
                """
            ),
            {"plate": norm_plate},
        )
        .mappings()
        .first()
    )
    if not veh:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Vehicle '{norm_plate}' is not registered.",
        )
    if veh["status"] in {"SOLD", "INACTIVE"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Vehicle '{veh['registration_number']}' is {veh['status']} and cannot receive daily contributions.",
        )

    owner_link = (
        db.execute(
            text(
                """
                SELECT member_id
                FROM member_vehicle_roles
                WHERE vehicle_id = :vid
                  AND relationship_type = 'OWNER'
                  AND (valid_to IS NULL OR valid_to >= :dt)
                ORDER BY is_primary DESC, valid_from DESC, member_vehicle_role_id DESC
                LIMIT 1
                """
            ),
            {"vid": veh["vehicle_id"], "dt": due_date},
        )
        .mappings()
        .first()
    )
    if not owner_link:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Vehicle '{veh['registration_number']}' does not have an active linked owner. Ask the Administrator to link the owner first.",
        )

    owner_member_id = int(owner_link["member_id"])
    ma = _get_or_create_member_account(db, owner_member_id, "savings")
    tx_number = _generate_tx_number(db, "SAV")
    bca_id, cash_gl_id = _resolve_cash_account(db, channel_enum)
    credit_gl_id = _resolve_gl_by_type_and_hint(
        db, "LIABILITY", ["SAVINGS", "DEPOSIT", "MEMBER"]
    )
    rate_id, active_rate = _resolve_active_vehicle_rate(
        db, veh["route_id"], int(veh["seating_capacity"] or 0), due_date
    )

    desc = (
        payload.description.strip()
        if payload.description and payload.description.strip()
        else f"Daily Vehicle Contribution — {veh['registration_number']} ({due_date.isoformat()})"
    )[:500]

    try:
        res = db.execute(
            text(
                """
                INSERT INTO financial_transactions (
                    transaction_number, transaction_type, member_id, vehicle_id, transaction_date,
                    amount, currency, channel, external_reference, status, description,
                    created_by_user_id, posted_by_user_id, posted_at
                ) VALUES (
                    :tnum, 'CONTRIBUTION', :mid, :vid, :tdt,
                    :amt, 'KES', :chan, :eref, 'POSTED', :desc,
                    :uid, :uid, NOW(3)
                )
                """
            ),
            {
                "tnum": tx_number,
                "mid": owner_member_id,
                "vid": int(veh["vehicle_id"]),
                "tdt": tx_dt,
                "amt": amt,
                "chan": channel_enum,
                "eref": ext_ref,
                "desc": desc,
                "uid": current_user.user_id,
            },
        )
        tx_id = int(res.lastrowid)

        db.execute(
            text(
                """
                INSERT INTO member_account_entries (
                    financial_transaction_id, member_account_id, entry_type, direction, amount
                ) VALUES (
                    :tx_id, :ma_id, 'CONTRIBUTION', 'CREDIT', :amt
                )
                """
            ),
            {
                "tx_id": tx_id,
                "ma_id": ma["member_account_id"],
                "amt": amt,
            },
        )

        # Balanced double-entry journal (no owner name in Finance-visible narration)
        _create_balanced_journal(
            db,
            tx_id=tx_id,
            entry_date=due_date,
            description=f"Daily Vehicle Contribution {tx_number} ({veh['registration_number']})",
            user_id=current_user.user_id,
            lines=[
                {
                    "gl_account_id": cash_gl_id,
                    "bank_cash_account_id": bca_id,
                    "debit": amt,
                    "credit": 0,
                    "description": f"Vehicle contribution via {CHANNEL_LABEL[channel_enum]} ({veh['registration_number']})",
                },
                {
                    "gl_account_id": credit_gl_id,
                    "member_account_id": ma["member_account_id"],
                    "debit": 0,
                    "credit": amt,
                    "description": f"Credit savings for vehicle {veh['registration_number']}",
                },
            ],
        )

        # Upsert vehicle_daily_dues for (vehicle_id, due_date)
        due_row = (
            db.execute(
                text(
                    """
                    SELECT vehicle_daily_due_id, amount_due, status
                    FROM vehicle_daily_dues
                    WHERE vehicle_id = :vid AND due_date = :dt
                    LIMIT 1
                    """
                ),
                {"vid": int(veh["vehicle_id"]), "dt": due_date},
            )
            .mappings()
            .first()
        )
        if due_row:
            due_id = int(due_row["vehicle_daily_due_id"])
            expected_due = _to_dec(due_row["amount_due"])
        else:
            expected_due = active_rate
            due_res = db.execute(
                text(
                    """
                    INSERT INTO vehicle_daily_dues (
                        vehicle_id, due_date, contribution_rate_id, amount_due, status
                    ) VALUES (
                        :vid, :dt, :rid, :amt_due, 'DUE'
                    )
                    """
                ),
                {
                    "vid": int(veh["vehicle_id"]),
                    "dt": due_date,
                    "rid": rate_id,
                    "amt_due": expected_due,
                },
            )
            due_id = int(due_res.lastrowid)

        # Link payment to the daily due
        db.execute(
            text(
                """
                INSERT INTO vehicle_due_payments (
                    vehicle_daily_due_id, financial_transaction_id, amount_applied
                ) VALUES (
                    :due_id, :tx_id, :amt
                )
                """
            ),
            {"due_id": due_id, "tx_id": tx_id, "amt": amt},
        )

        total_paid_row = db.execute(
            text(
                """
                SELECT COALESCE(SUM(p.amount_applied), 0) AS total_paid
                FROM vehicle_due_payments p
                JOIN financial_transactions ft
                  ON ft.financial_transaction_id = p.financial_transaction_id
                 AND ft.status = 'POSTED'
                WHERE p.vehicle_daily_due_id = :due_id
                """
            ),
            {"due_id": due_id},
        ).scalar()
        total_paid = _to_dec(total_paid_row)

        if expected_due > 0:
            new_due_status = "PAID" if total_paid >= expected_due else "PARTIALLY_PAID"
        else:
            new_due_status = "PAID"

        if not due_row or due_row["status"] not in {"WAIVED", "EXEMPT"}:
            db.execute(
                text(
                    """
                    UPDATE vehicle_daily_dues
                    SET status = :st
                    WHERE vehicle_daily_due_id = :due_id
                    """
                ),
                {"st": new_due_status, "due_id": due_id},
            )
        else:
            new_due_status = due_row["status"]

        _log_audit(
            db,
            current_user.user_id,
            "FINANCE_VEHICLE_CONTRIBUTION_POSTED",
            "financial_transactions",
            tx_id,
            {
                "transaction_number": tx_number,
                "vehicle_id": int(veh["vehicle_id"]),
                "registration_number": veh["registration_number"],
                "due_date": due_date.isoformat(),
                "amount": float(amt),
                "channel": channel_enum,
                "due_status": new_due_status,
            },
            desc,
        )

        _notify_member(
            db,
            owner_member_id,
            "VEHICLE_CONTRIBUTION_POSTED",
            f"Daily Contribution Posted: {veh['registration_number']}",
            f"KSh {float(amt):,.2f} from {veh['registration_number']} for {due_date.isoformat()} has been credited to your savings account ({tx_number}).",
            "/member/savings",
            "financial_transactions",
            tx_id,
        )

        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Duplicate payment reference '{ext_ref}' for channel {CHANNEL_LABEL[channel_enum]}.",
        )

    return {
        "transaction_id": tx_id,
        "transaction_number": tx_number,
        "registration_number": veh["registration_number"],
        "vehicle_label": " ".join(p for p in [veh["make"], veh["model"]] if p) or "Matatu",
        "route_code": veh["route_code"],
        "route_name": veh["route_name"],
        "due_date": due_date.isoformat(),
        "amount": float(amt),
        "amount_due": float(expected_due),
        "amount_paid_today": float(total_paid),
        "due_status": new_due_status,
        "channel": channel_enum,
        "channel_label": CHANNEL_LABEL[channel_enum],
        "external_reference": ext_ref,
        "status": "POSTED",
        "posted_at": datetime.utcnow().isoformat() + "Z",
    }
