import json
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User

from .common import _iso, _require_admin, _to_float

router = APIRouter()

EAT = timezone(timedelta(hours=3), name="EAT")

VALID_VEHICLE_STATUSES = {
    "ACTIVE",
    "OFF_ROAD",
    "UNDER_REPAIR",
    "SUSPENDED",
    "SOLD",
    "INACTIVE",
}

VALID_RELATIONSHIPS = {"OWNER", "DRIVER", "CONDUCTOR", "OTHER"}

VALID_WAIVER_REASONS = {"GARAGE_REPAIR", "ACCIDENT", "INSPECTION", "OTHER"}

VALID_DUE_STATUSES = {"DUE", "PARTIALLY_PAID", "PAID", "WAIVED", "EXEMPT"}


class RouteCreateRequest(BaseModel):
    route_code: str = Field(..., min_length=2, max_length=30)
    route_name: str = Field(..., min_length=2, max_length=120)
    start_point: Optional[str] = Field(None, max_length=120)
    end_point: Optional[str] = Field(None, max_length=120)


class ContributionRateCreateRequest(BaseModel):
    route_id: Optional[int] = None
    seating_capacity: int = Field(..., gt=0, le=100)
    amount_per_day: float = Field(..., ge=0)
    valid_from: Optional[str] = None
    valid_to: Optional[str] = None


class VehicleCreateRequest(BaseModel):
    registration_number: str = Field(..., min_length=3, max_length=20)
    make: Optional[str] = Field(None, max_length=80)
    model: Optional[str] = Field(None, max_length=80)
    seating_capacity: int = Field(..., gt=0, le=100)
    route_id: Optional[int] = None
    first_registered_on: Optional[str] = None
    insurance_expires_on: Optional[str] = None
    operating_permit_expires_on: Optional[str] = None
    status: str = "ACTIVE"


class VehicleStatusUpdateRequest(BaseModel):
    status: str = Field(..., min_length=2, max_length=30)
    route_id: Optional[int] = None


class LinkMemberVehicleRequest(BaseModel):
    member_number: str = Field(..., min_length=2, max_length=32)
    relationship_type: str = "OWNER"
    is_primary: bool = True
    valid_from: Optional[str] = None
    notes: Optional[str] = Field(None, max_length=500)


class WaiveDailyDueRequest(BaseModel):
    vehicle_id: int
    due_date: Optional[str] = None
    status: str = "WAIVED"
    waiver_reason: Optional[str] = "GARAGE_REPAIR"
    waiver_note: Optional[str] = Field(None, max_length=500)


def _normalize_plate(raw: str) -> str:
    return " ".join((raw or "").strip().upper().split())


def _parse_date_opt(raw: Optional[str], default: Optional[date] = None) -> Optional[date]:
    if not raw or not str(raw).strip():
        return default
    try:
        return date.fromisoformat(str(raw).strip()[:10])
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Invalid date format: '{raw}'. Use YYYY-MM-DD.")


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


def _lookup_active_rate(
    db: Session, seating_capacity: int, route_id: Optional[int], target_date: date
) -> tuple[Optional[int], Decimal]:
    row = (
        db.execute(
            text(
                """
                SELECT contribution_rate_id, amount_per_day
                FROM vehicle_contribution_rates
                WHERE seating_capacity = :cap
                  AND (route_id = :rid OR route_id IS NULL)
                  AND valid_from <= :dt
                  AND (valid_to IS NULL OR valid_to >= :dt)
                ORDER BY (route_id IS NOT NULL) DESC, valid_from DESC, contribution_rate_id DESC
                LIMIT 1
                """
            ),
            {"cap": seating_capacity, "rid": route_id, "dt": target_date},
        )
        .mappings()
        .first()
    )
    if not row:
        return None, Decimal("0.00")
    return int(row["contribution_rate_id"]), Decimal(str(row["amount_per_day"]))


# ---------- Routes ----------
@router.get("/routes")
def list_routes(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)
    rows = (
        db.execute(
            text(
                """
                SELECT r.route_id, r.route_code, r.route_name, r.start_point, r.end_point, r.is_active,
                       (SELECT COUNT(*) FROM vehicles v WHERE v.route_id = r.route_id) AS vehicle_count
                FROM routes r
                ORDER BY r.route_code ASC
                """
            )
        )
        .mappings()
        .all()
    )
    return {
        "items": [
            {
                "route_id": int(r["route_id"]),
                "route_code": r["route_code"],
                "route_name": r["route_name"],
                "start_point": r["start_point"],
                "end_point": r["end_point"],
                "is_active": bool(r["is_active"]),
                "vehicle_count": int(r["vehicle_count"] or 0),
            }
            for r in rows
        ]
    }


@router.post("/routes", status_code=status.HTTP_201_CREATED)
def create_route(
    payload: RouteCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)
    code = payload.route_code.strip().upper()
    name = payload.route_name.strip()
    try:
        res = db.execute(
            text(
                """
                INSERT INTO routes (route_code, route_name, start_point, end_point, is_active)
                VALUES (:code, :name, :start, :end, TRUE)
                """
            ),
            {
                "code": code,
                "name": name,
                "start": (payload.start_point or "").strip() or None,
                "end": (payload.end_point or "").strip() or None,
            },
        )
        route_id = int(res.lastrowid)
        _log_audit(
            db,
            current_user.user_id,
            "ADMIN_ROUTE_CREATED",
            "routes",
            route_id,
            {"route_code": code, "route_name": name},
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail=f"Route code '{code}' already exists.")
    return {"route_id": route_id, "route_code": code, "route_name": name}


# ---------- Daily Contribution Rates ----------
@router.get("/vehicles/rates")
def list_contribution_rates(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)
    rows = (
        db.execute(
            text(
                """
                SELECT vcr.contribution_rate_id, vcr.route_id, vcr.seating_capacity,
                       vcr.amount_per_day, vcr.currency, vcr.valid_from, vcr.valid_to,
                       r.route_code, r.route_name,
                       u.display_name AS created_by_name
                FROM vehicle_contribution_rates vcr
                LEFT JOIN routes r ON r.route_id = vcr.route_id
                JOIN users u ON u.user_id = vcr.created_by_user_id
                ORDER BY vcr.seating_capacity ASC, (vcr.route_id IS NOT NULL) DESC, vcr.valid_from DESC
                """
            )
        )
        .mappings()
        .all()
    )
    return {
        "items": [
            {
                "contribution_rate_id": int(r["contribution_rate_id"]),
                "route_id": int(r["route_id"]) if r["route_id"] else None,
                "route_code": r["route_code"],
                "route_name": r["route_name"] or "All Routes (Default)",
                "seating_capacity": int(r["seating_capacity"]),
                "amount_per_day": _to_float(r["amount_per_day"]),
                "currency": r["currency"],
                "valid_from": r["valid_from"].isoformat() if r["valid_from"] else None,
                "valid_to": r["valid_to"].isoformat() if r["valid_to"] else None,
                "created_by_name": r["created_by_name"],
            }
            for r in rows
        ]
    }


@router.post("/vehicles/rates", status_code=status.HTTP_201_CREATED)
def create_contribution_rate(
    payload: ContributionRateCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)
    today = datetime.now(EAT).date()
    v_from = _parse_date_opt(payload.valid_from, default=today)
    v_to = _parse_date_opt(payload.valid_to, default=None)
    if v_to and v_to < v_from:
        raise HTTPException(status_code=400, detail="valid_to cannot be before valid_from.")

    if payload.route_id is not None:
        exists = db.execute(
            text("SELECT route_id FROM routes WHERE route_id = :rid LIMIT 1"),
            {"rid": payload.route_id},
        ).scalar()
        if not exists:
            raise HTTPException(status_code=404, detail="Route not found.")

    amt = Decimal(str(round(payload.amount_per_day, 2)))
    res = db.execute(
        text(
            """
            INSERT INTO vehicle_contribution_rates (
                route_id, seating_capacity, amount_per_day, currency,
                valid_from, valid_to, created_by_user_id
            ) VALUES (
                :rid, :cap, :amt, 'KES', :vf, :vt, :uid
            )
            """
        ),
        {
            "rid": payload.route_id,
            "cap": payload.seating_capacity,
            "amt": amt,
            "vf": v_from,
            "vt": v_to,
            "uid": current_user.user_id,
        },
    )
    rate_id = int(res.lastrowid)
    _log_audit(
        db,
        current_user.user_id,
        "ADMIN_VEHICLE_RATE_CREATED",
        "vehicle_contribution_rates",
        rate_id,
        {
            "route_id": payload.route_id,
            "seating_capacity": payload.seating_capacity,
            "amount_per_day": float(amt),
            "valid_from": v_from.isoformat(),
        },
    )
    db.commit()
    return {
        "contribution_rate_id": rate_id,
        "amount_per_day": float(amt),
        "seating_capacity": payload.seating_capacity,
        "route_id": payload.route_id,
    }


# ---------- Vehicles & Owners ----------
@router.get("/vehicles")
def list_vehicles(
    search: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)
    today = datetime.now(EAT).date()

    where_clauses = ["1=1"]
    params: dict = {"today": today}
    if status_filter and status_filter.strip().upper() in VALID_VEHICLE_STATUSES:
        where_clauses.append("v.status = :st")
        params["st"] = status_filter.strip().upper()
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        where_clauses.append(
            """
            (
                v.registration_number LIKE :s
                OR COALESCE(v.make, '') LIKE :s
                OR COALESCE(v.model, '') LIKE :s
                OR COALESCE(r.route_name, '') LIKE :s
            )
            """
        )

    where_sql = " AND ".join(where_clauses)

    rows = (
        db.execute(
            text(
                f"""
                SELECT v.vehicle_id, v.registration_number, v.make, v.model,
                       v.seating_capacity, v.route_id, v.first_registered_on,
                       v.insurance_expires_on, v.operating_permit_expires_on,
                       v.status, v.created_at,
                       r.route_code, r.route_name,
                       d.vehicle_daily_due_id, d.amount_due AS today_expected,
                       d.status AS today_due_status, d.waiver_reason
                FROM vehicles v
                LEFT JOIN routes r ON r.route_id = v.route_id
                LEFT JOIN vehicle_daily_dues d
                  ON d.vehicle_id = v.vehicle_id AND d.due_date = :today
                WHERE {where_sql}
                ORDER BY v.registration_number ASC
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    vehicle_ids = [int(r["vehicle_id"]) for r in rows]
    roles_by_vehicle: dict[int, list[dict]] = {}
    if vehicle_ids:
        placeholders = ",".join(str(vid) for vid in vehicle_ids)
        role_rows = (
            db.execute(
                text(
                    f"""
                    SELECT mvr.member_vehicle_role_id, mvr.vehicle_id, mvr.member_id,
                           mvr.relationship_type, mvr.is_primary, mvr.valid_from, mvr.valid_to,
                           m.member_number, m.first_name, m.middle_name, m.last_name
                    FROM member_vehicle_roles mvr
                    JOIN members m ON m.member_id = mvr.member_id
                    WHERE mvr.vehicle_id IN ({placeholders})
                      AND (mvr.valid_to IS NULL OR mvr.valid_to >= :today)
                    ORDER BY mvr.relationship_type = 'OWNER' DESC, mvr.is_primary DESC, mvr.valid_from DESC
                    """
                ),
                {"today": today},
            )
            .mappings()
            .all()
        )
        for rr in role_rows:
            full_name = " ".join(
                p for p in [rr["first_name"], rr["middle_name"], rr["last_name"]] if p
            ).strip()
            roles_by_vehicle.setdefault(int(rr["vehicle_id"]), []).append(
                {
                    "member_vehicle_role_id": int(rr["member_vehicle_role_id"]),
                    "member_id": int(rr["member_id"]),
                    "member_number": rr["member_number"],
                    "member_name": full_name,
                    "relationship_type": rr["relationship_type"],
                    "is_primary": bool(rr["is_primary"]),
                    "valid_from": rr["valid_from"].isoformat() if rr["valid_from"] else None,
                }
            )

    items = []
    for r in rows:
        vid = int(r["vehicle_id"])
        _, rate_amt = _lookup_active_rate(
            db, int(r["seating_capacity"]), r["route_id"], today
        )
        items.append(
            {
                "vehicle_id": vid,
                "registration_number": r["registration_number"],
                "make": r["make"],
                "model": r["model"],
                "seating_capacity": int(r["seating_capacity"]),
                "route_id": int(r["route_id"]) if r["route_id"] else None,
                "route_code": r["route_code"],
                "route_name": r["route_name"],
                "status": r["status"],
                "first_registered_on": r["first_registered_on"].isoformat() if r["first_registered_on"] else None,
                "insurance_expires_on": r["insurance_expires_on"].isoformat() if r["insurance_expires_on"] else None,
                "operating_permit_expires_on": r["operating_permit_expires_on"].isoformat() if r["operating_permit_expires_on"] else None,
                "daily_rate": float(rate_amt),
                "today_expected": _to_float(r["today_expected"]) if r["today_expected"] is not None else float(rate_amt),
                "today_due_status": r["today_due_status"] or "NOT_RECORDED",
                "waiver_reason": r["waiver_reason"],
                "linked_members": roles_by_vehicle.get(vid, []),
                "created_at": _iso(r["created_at"]),
            }
        )

    return {
        "summary": {
            "total": len(items),
            "active": sum(1 for i in items if i["status"] == "ACTIVE"),
            "under_repair": sum(1 for i in items if i["status"] == "UNDER_REPAIR"),
            "unassigned": sum(
                1 for i in items if not any(m["relationship_type"] == "OWNER" for m in i["linked_members"])
            ),
        },
        "items": items,
    }


@router.post("/vehicles", status_code=status.HTTP_201_CREATED)
def create_vehicle(
    payload: VehicleCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)
    plate = _normalize_plate(payload.registration_number)
    st = (payload.status or "ACTIVE").strip().upper()
    if st not in VALID_VEHICLE_STATUSES:
        raise HTTPException(status_code=400, detail=f"Invalid vehicle status: '{st}'.")

    first_reg = _parse_date_opt(payload.first_registered_on)
    ins_exp = _parse_date_opt(payload.insurance_expires_on)
    perm_exp = _parse_date_opt(payload.operating_permit_expires_on)

    try:
        res = db.execute(
            text(
                """
                INSERT INTO vehicles (
                    registration_number, make, model, seating_capacity, route_id,
                    first_registered_on, insurance_expires_on, operating_permit_expires_on,
                    status
                ) VALUES (
                    :plate, :make, :model, :cap, :rid,
                    :freg, :ins, :perm, :st
                )
                """
            ),
            {
                "plate": plate,
                "make": (payload.make or "").strip() or None,
                "model": (payload.model or "").strip() or None,
                "cap": payload.seating_capacity,
                "rid": payload.route_id,
                "freg": first_reg,
                "ins": ins_exp,
                "perm": perm_exp,
                "st": st,
            },
        )
        vid = int(res.lastrowid)
        _log_audit(
            db,
            current_user.user_id,
            "ADMIN_VEHICLE_CREATED",
            "vehicles",
            vid,
            {"registration_number": plate, "seating_capacity": payload.seating_capacity, "route_id": payload.route_id},
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail=f"Vehicle '{plate}' is already registered.")
    return {"vehicle_id": vid, "registration_number": plate, "status": st}


@router.patch("/vehicles/{vehicle_id}")
def update_vehicle_status(
    vehicle_id: int,
    payload: VehicleStatusUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)
    st = payload.status.strip().upper()
    if st not in VALID_VEHICLE_STATUSES:
        raise HTTPException(status_code=400, detail=f"Invalid vehicle status: '{st}'.")

    exists = db.execute(
        text("SELECT registration_number FROM vehicles WHERE vehicle_id = :vid LIMIT 1"),
        {"vid": vehicle_id},
    ).scalar()
    if not exists:
        raise HTTPException(status_code=404, detail="Vehicle not found.")

    if payload.route_id is not None:
        db.execute(
            text("UPDATE vehicles SET status = :st, route_id = :rid WHERE vehicle_id = :vid"),
            {"st": st, "rid": payload.route_id, "vid": vehicle_id},
        )
    else:
        db.execute(
            text("UPDATE vehicles SET status = :st WHERE vehicle_id = :vid"),
            {"st": st, "vid": vehicle_id},
        )

    _log_audit(
        db,
        current_user.user_id,
        "ADMIN_VEHICLE_UPDATED",
        "vehicles",
        vehicle_id,
        {"registration_number": exists, "status": st, "route_id": payload.route_id},
    )
    db.commit()
    return {"vehicle_id": vehicle_id, "status": st}


@router.post("/vehicles/{vehicle_id}/members", status_code=status.HTTP_201_CREATED)
def link_member_to_vehicle(
    vehicle_id: int,
    payload: LinkMemberVehicleRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)
    rel = payload.relationship_type.strip().upper()
    if rel not in VALID_RELATIONSHIPS:
        raise HTTPException(status_code=400, detail=f"Invalid relationship_type: '{rel}'.")

    vehicle = db.execute(
        text("SELECT registration_number FROM vehicles WHERE vehicle_id = :vid LIMIT 1"),
        {"vid": vehicle_id},
    ).scalar()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found.")

    member = (
        db.execute(
            text(
                """
                SELECT member_id, member_number, first_name, middle_name, last_name
                FROM members
                WHERE member_number = :mnum
                LIMIT 1
                """
            ),
            {"mnum": payload.member_number.strip().upper()},
        )
        .mappings()
        .first()
    )
    if not member:
        raise HTTPException(
            status_code=404,
            detail=f"Member '{payload.member_number.strip().upper()}' not found.",
        )

    v_from = _parse_date_opt(payload.valid_from, default=datetime.now(EAT).date())

    res = db.execute(
        text(
            """
            INSERT INTO member_vehicle_roles (
                member_id, vehicle_id, relationship_type, valid_from,
                is_primary, notes, recorded_by_user_id
            ) VALUES (
                :mid, :vid, :rel, :vf, :prim, :notes, :uid
            )
            """
        ),
        {
            "mid": int(member["member_id"]),
            "vid": vehicle_id,
            "rel": rel,
            "vf": v_from,
            "prim": bool(payload.is_primary),
            "notes": (payload.notes or "").strip() or None,
            "uid": current_user.user_id,
        },
    )
    role_id = int(res.lastrowid)
    _log_audit(
        db,
        current_user.user_id,
        "ADMIN_VEHICLE_MEMBER_LINKED",
        "member_vehicle_roles",
        role_id,
        {
            "vehicle_id": vehicle_id,
            "registration_number": vehicle,
            "member_number": member["member_number"],
            "relationship_type": rel,
        },
    )
    db.commit()
    return {"member_vehicle_role_id": role_id, "member_number": member["member_number"], "relationship_type": rel}


@router.delete("/vehicles/{vehicle_id}/members/{member_vehicle_role_id}")
def unlink_member_from_vehicle(
    vehicle_id: int,
    member_vehicle_role_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)
    today = datetime.now(EAT).date()
    res = db.execute(
        text(
            """
            UPDATE member_vehicle_roles
            SET valid_to = :today
            WHERE member_vehicle_role_id = :rid AND vehicle_id = :vid
            """
        ),
        {"today": today, "rid": member_vehicle_role_id, "vid": vehicle_id},
    )
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Vehicle member link not found.")
    _log_audit(
        db,
        current_user.user_id,
        "ADMIN_VEHICLE_MEMBER_UNLINKED",
        "member_vehicle_roles",
        member_vehicle_role_id,
        {"vehicle_id": vehicle_id, "valid_to": today.isoformat()},
    )
    db.commit()
    return {"status": "unlinked", "valid_to": today.isoformat()}


# ---------- Daily Dues & Garage Waivers ----------
@router.get("/vehicles/dues")
def list_vehicle_daily_dues(
    due_date: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)
    target = _parse_date_opt(due_date, default=datetime.now(EAT).date())

    rows = (
        db.execute(
            text(
                """
                SELECT v.vehicle_id, v.registration_number, v.seating_capacity, v.route_id, v.status AS vehicle_status,
                       r.route_name,
                       d.vehicle_daily_due_id, d.amount_due, d.status AS due_status,
                       d.waiver_reason, d.waiver_note,
                       COALESCE(cs.amount_paid, 0) AS amount_paid
                FROM vehicles v
                LEFT JOIN routes r ON r.route_id = v.route_id
                LEFT JOIN vehicle_daily_dues d
                  ON d.vehicle_id = v.vehicle_id AND d.due_date = :dt
                LEFT JOIN v_vehicle_daily_collection_status cs
                  ON cs.vehicle_daily_due_id = d.vehicle_daily_due_id
                ORDER BY v.registration_number ASC
                """
            ),
            {"dt": target},
        )
        .mappings()
        .all()
    )

    items = []
    for r in rows:
        _, rate_amt = _lookup_active_rate(
            db, int(r["seating_capacity"]), r["route_id"], target
        )
        items.append(
            {
                "vehicle_id": int(r["vehicle_id"]),
                "registration_number": r["registration_number"],
                "seating_capacity": int(r["seating_capacity"]),
                "route_name": r["route_name"] or "Unassigned",
                "vehicle_status": r["vehicle_status"],
                "due_date": target.isoformat(),
                "amount_due": _to_float(r["amount_due"]) if r["amount_due"] is not None else float(rate_amt),
                "amount_paid": _to_float(r["amount_paid"]),
                "due_status": r["due_status"] or "DUE",
                "waiver_reason": r["waiver_reason"],
                "waiver_note": r["waiver_note"],
            }
        )

    return {"due_date": target.isoformat(), "items": items}


@router.post("/vehicles/dues/waive")
def waive_vehicle_daily_due(
    payload: WaiveDailyDueRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)
    target = _parse_date_opt(payload.due_date, default=datetime.now(EAT).date())
    new_status = payload.status.strip().upper()
    if new_status not in ("WAIVED", "EXEMPT", "DUE"):
        raise HTTPException(status_code=400, detail="Status must be WAIVED, EXEMPT, or DUE.")

    reason = (payload.waiver_reason or "").strip().upper() or None
    if new_status in ("WAIVED", "EXEMPT") and reason and reason not in VALID_WAIVER_REASONS:
        raise HTTPException(status_code=400, detail=f"Invalid waiver_reason: '{reason}'.")

    vehicle = (
        db.execute(
            text(
                "SELECT vehicle_id, registration_number, seating_capacity, route_id FROM vehicles WHERE vehicle_id = :vid LIMIT 1"
            ),
            {"vid": payload.vehicle_id},
        )
        .mappings()
        .first()
    )
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found.")

    rate_id, rate_amt = _lookup_active_rate(
        db, int(vehicle["seating_capacity"]), vehicle["route_id"], target
    )

    existing = db.execute(
        text(
            "SELECT vehicle_daily_due_id FROM vehicle_daily_dues WHERE vehicle_id = :vid AND due_date = :dt LIMIT 1"
        ),
        {"vid": payload.vehicle_id, "dt": target},
    ).scalar()

    if existing:
        db.execute(
            text(
                """
                UPDATE vehicle_daily_dues
                SET status = :st,
                    waiver_reason = :wreason,
                    waiver_note = :wnote
                WHERE vehicle_daily_due_id = :did
                """
            ),
            {
                "st": new_status,
                "wreason": reason if new_status in ("WAIVED", "EXEMPT") else None,
                "wnote": (payload.waiver_note or "").strip() or None,
                "did": int(existing),
            },
        )
        due_id = int(existing)
    else:
        res = db.execute(
            text(
                """
                INSERT INTO vehicle_daily_dues (
                    vehicle_id, due_date, contribution_rate_id, amount_due,
                    status, waiver_reason, waiver_note
                ) VALUES (
                    :vid, :dt, :rid, :amt, :st, :wreason, :wnote
                )
                """
            ),
            {
                "vid": payload.vehicle_id,
                "dt": target,
                "rid": rate_id,
                "amt": Decimal("0.00") if new_status in ("WAIVED", "EXEMPT") else rate_amt,
                "st": new_status,
                "wreason": reason if new_status in ("WAIVED", "EXEMPT") else None,
                "wnote": (payload.waiver_note or "").strip() or None,
            },
        )
        due_id = int(res.lastrowid)

    _log_audit(
        db,
        current_user.user_id,
        "ADMIN_VEHICLE_DUE_WAIVED" if new_status in ("WAIVED", "EXEMPT") else "ADMIN_VEHICLE_DUE_RESET",
        "vehicle_daily_dues",
        due_id,
        {
            "registration_number": vehicle["registration_number"],
            "due_date": target.isoformat(),
            "status": new_status,
            "waiver_reason": reason,
        },
        payload.waiver_note,
    )
    db.commit()
    return {"vehicle_daily_due_id": due_id, "due_date": target.isoformat(), "status": new_status}
