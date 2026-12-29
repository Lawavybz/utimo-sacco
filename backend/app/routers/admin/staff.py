import json
import secrets
from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.otp_sender import send_staff_welcome_email
from app.core.security import hash_secret
from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User

from .common import _iso, _require_admin, _to_float

router = APIRouter(prefix="/staff", tags=["Admin Staff & Access"])

STAFF_STATUS_ALLOWED = {"INVITED", "ACTIVE", "LOCKED", "DISABLED"}

ROLE_PREFIX = {
    "ADMINISTRATOR": "ADM",
    "CREDIT_OFFICER": "CRD",
    "CREDIT_COMMITTEE": "CMT",
    "ACCOUNTANT": "FIN",
}


class StaffCreateRequest(BaseModel):
    display_name: str = Field(..., min_length=2, max_length=160)
    role_code: str = Field(..., min_length=2, max_length=40)
    staff_title: Optional[str] = Field(None, max_length=100)
    email: str = Field(..., min_length=5, max_length=254)
    phone_e164: Optional[str] = Field(None, max_length=20)
    mfa_required: bool = True


class StaffStatusRequest(BaseModel):
    account_status: str = Field(..., description="ACTIVE, LOCKED, DISABLED, or INVITED")


class ApprovalLimitUpsertRequest(BaseModel):
    role_code: str = Field(..., min_length=2, max_length=40)
    action_code: str = Field(..., min_length=2, max_length=80)
    minimum_amount: float = Field(0, ge=0)
    maximum_amount: Optional[float] = Field(None, ge=0)
    valid_from: Optional[str] = None
    valid_to: Optional[str] = None


def _generate_staff_number(db: Session, role_code: str) -> str:
    prefix = f"{ROLE_PREFIX.get(role_code.upper(), 'STF')}-"
    count = (
        db.execute(
            text("SELECT COUNT(*) FROM users WHERE user_type = 'STAFF'")
        ).scalar()
        or 0
    )
    seq = int(count) + 1
    while True:
        candidate = f"{prefix}{seq:03d}"
        exists = db.execute(
            text("SELECT 1 FROM users WHERE staff_number = :sn LIMIT 1"),
            {"sn": candidate},
        ).scalar()
        if not exists:
            return candidate
        seq += 1


# ---------- Staff Members ----------
@router.get("/members")
def list_staff_members(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    roles = (
        db.execute(
            text(
                """
                SELECT role_id, role_code, role_name
                FROM roles
                WHERE is_active = TRUE AND role_code <> 'MEMBER'
                ORDER BY role_id ASC
                """
            )
        )
        .mappings()
        .all()
    )

    rows = (
        db.execute(
            text(
                """
                SELECT
                    u.user_id,
                    u.staff_number,
                    u.display_name,
                    u.staff_title,
                    u.email,
                    u.phone_e164,
                    u.mfa_required,
                    u.account_status,
                    u.last_login_at,
                    u.created_at,
                    (
                        SELECT r.role_code
                        FROM user_roles ur
                        JOIN roles r ON r.role_id = ur.role_id
                        WHERE ur.user_id = u.user_id
                        ORDER BY ur.role_id ASC
                        LIMIT 1
                    ) AS role_code,
                    (
                        SELECT r.role_name
                        FROM user_roles ur
                        JOIN roles r ON r.role_id = ur.role_id
                        WHERE ur.user_id = u.user_id
                        ORDER BY ur.role_id ASC
                        LIMIT 1
                    ) AS role_name
                FROM users u
                WHERE u.user_type = 'STAFF'
                ORDER BY u.created_at DESC, u.user_id DESC
                """
            )
        )
        .mappings()
        .all()
    )

    return {
        "roles": [
            {
                "role_id": int(r["role_id"]),
                "role_code": r["role_code"],
                "role_name": r["role_name"],
            }
            for r in roles
        ],
        "items": [
            {
                "user_id": int(r["user_id"]),
                "staff_number": r["staff_number"] or f"STF-{r['user_id']:03d}",
                "name": r["display_name"],
                "role_code": r["role_code"] or "—",
                "role": r["staff_title"] or r["role_name"] or "Staff",
                "email": r["email"],
                "phone": r["phone_e164"] or "—",
                "mfa_required": bool(r["mfa_required"]),
                "status": r["account_status"],
                "last_login_at": _iso(r["last_login_at"]),
            }
            for r in rows
        ],
    }


@router.post("/members", status_code=status.HTTP_201_CREATED)
def create_staff_member(
    payload: StaffCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    role_code = payload.role_code.strip().upper()
    role = (
        db.execute(
            text(
                """
                SELECT role_id, role_code, role_name
                FROM roles
                WHERE role_code = :rc AND is_active = TRUE AND role_code <> 'MEMBER'
                LIMIT 1
                """
            ),
            {"rc": role_code},
        )
        .mappings()
        .first()
    )
    if not role:
        raise HTTPException(status_code=400, detail="Invalid or inactive staff role.")

    email_clean = payload.email.strip().lower()
    staff_number = _generate_staff_number(db, role_code)
    temp_password = secrets.token_urlsafe(9)
    pw_hash = hash_secret(temp_password)
    title = (payload.staff_title or role["role_name"]).strip()[:100]

    try:
        res = db.execute(
            text(
                """
                INSERT INTO users (
                    user_type, member_id, staff_number, display_name,
                    email, phone_e164, staff_title, password_hash,
                    mfa_required, account_status
                ) VALUES (
                    'STAFF', NULL, :sn, :name,
                    :email, :phone, :title, :pw_hash,
                    :mfa, 'INVITED'
                )
                """
            ),
            {
                "sn": staff_number,
                "name": payload.display_name.strip(),
                "email": email_clean,
                "phone": (payload.phone_e164 or "").strip() or None,
                "title": title,
                "pw_hash": pw_hash,
                "mfa": 1 if payload.mfa_required else 0,
            },
        )
        new_user_id = int(res.lastrowid)

        db.execute(
            text(
                """
                INSERT INTO user_roles (user_id, role_id, assigned_by_user_id)
                VALUES (:uid, :rid, :by_uid)
                """
            ),
            {
                "uid": new_user_id,
                "rid": int(role["role_id"]),
                "by_uid": current_user.user_id,
            },
        )

        db.execute(
            text(
                """
                INSERT INTO audit_logs (
                    actor_user_id, action_code, entity_type, entity_id,
                    after_data, reason
                ) VALUES (
                    :actor, 'ADMIN_STAFF_CREATED', 'users', :eid,
                    :after_data, :reason
                )
                """
            ),
            {
                "actor": current_user.user_id,
                "eid": new_user_id,
                "after_data": json.dumps(
                    {
                        "staff_number": staff_number,
                        "display_name": payload.display_name.strip(),
                        "email": email_clean,
                        "role_code": role_code,
                        "account_status": "INVITED",
                    }
                ),
                "reason": f"Created staff account {staff_number} ({role['role_name']})",
            },
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A staff account with email '{email_clean}' already exists.",
        )

    email_sent = False
    email_error = None
    try:
        send_staff_welcome_email(
            to_email=email_clean,
            full_name=payload.display_name.strip(),
            staff_number=staff_number,
            role_name=role["role_name"],
            temp_password=temp_password,
        )
        email_sent = True
    except Exception as exc:
        email_error = str(exc)

    return {
        "user_id": new_user_id,
        "staff_number": staff_number,
        "email": email_clean,
        "role": title,
        "status": "INVITED",
        "email_sent": email_sent,
        "email_error": email_error,
        # Shown once to Admin ONLY as fallback when SMTP is unavailable
        "temp_password_fallback": None if email_sent else temp_password,
    }


@router.patch("/members/{user_id}/status")
def update_staff_status(
    user_id: int,
    payload: StaffStatusRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)
    new_status = payload.account_status.strip().upper()
    if new_status not in STAFF_STATUS_ALLOWED:
        raise HTTPException(
            status_code=400,
            detail=f"account_status must be one of {sorted(STAFF_STATUS_ALLOWED)}.",
        )
    if user_id == current_user.user_id and new_status in {"DISABLED", "LOCKED"}:
        raise HTTPException(
            status_code=400,
            detail="You cannot disable or lock your own administrator account.",
        )

    row = (
        db.execute(
            text(
                """
                SELECT user_id, staff_number, display_name, account_status
                FROM users
                WHERE user_id = :uid AND user_type = 'STAFF'
                LIMIT 1
                """
            ),
            {"uid": user_id},
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Staff member not found.")

    db.execute(
        text("UPDATE users SET account_status = :st WHERE user_id = :uid"),
        {"st": new_status, "uid": user_id},
    )
    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id,
                before_data, after_data, reason
            ) VALUES (
                :actor, 'ADMIN_STAFF_STATUS_CHANGED', 'users', :eid,
                :before_data, :after_data, :reason
            )
            """
        ),
        {
            "actor": current_user.user_id,
            "eid": user_id,
            "before_data": json.dumps({"account_status": row["account_status"]}),
            "after_data": json.dumps({"account_status": new_status}),
            "reason": f"Changed {row['staff_number']} status from {row['account_status']} to {new_status}",
        },
    )
    db.commit()
    return {"user_id": user_id, "account_status": new_status}


# ---------- Roles & Permissions ----------
@router.get("/roles-permissions")
def get_roles_permissions(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    roles = (
        db.execute(
            text(
                """
                SELECT role_id, role_code, role_name, description, is_system_role, is_active,
                       (SELECT COUNT(*) FROM user_roles ur WHERE ur.role_id = r.role_id) AS member_count
                FROM roles r
                WHERE role_code <> 'MEMBER'
                ORDER BY role_id ASC
                """
            )
        )
        .mappings()
        .all()
    )

    perms = (
        db.execute(
            text(
                """
                SELECT permission_id, permission_code, permission_name, area, description
                FROM permissions
                ORDER BY area ASC, permission_id ASC
                """
            )
        )
        .mappings()
        .all()
    )

    mappings = (
        db.execute(text("SELECT role_id, permission_id FROM role_permissions"))
        .mappings()
        .all()
    )
    role_perm_set = {(int(m["role_id"]), int(m["permission_id"])) for m in mappings}

    return {
        "roles": [
            {
                "role_id": int(r["role_id"]),
                "role_code": r["role_code"],
                "role_name": r["role_name"],
                "description": r["description"] or "",
                "is_system_role": bool(r["is_system_role"]),
                "is_active": bool(r["is_active"]),
                "member_count": int(r["member_count"] or 0),
            }
            for r in roles
        ],
        "permissions": [
            {
                "permission_id": int(p["permission_id"]),
                "permission_code": p["permission_code"],
                "permission_name": p["permission_name"],
                "area": p["area"],
                "description": p["description"] or "",
                "role_codes": [
                    r["role_code"]
                    for r in roles
                    if (int(r["role_id"]), int(p["permission_id"])) in role_perm_set
                ],
            }
            for p in perms
        ],
    }


# ---------- Approval Limits ----------
@router.get("/approval-limits")
def list_approval_limits(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    roles = (
        db.execute(
            text(
                """
                SELECT role_id, role_code, role_name
                FROM roles
                WHERE is_active = TRUE AND role_code <> 'MEMBER'
                ORDER BY role_id ASC
                """
            )
        )
        .mappings()
        .all()
    )

    rows = (
        db.execute(
            text(
                """
                SELECT
                    a.approval_limit_id,
                    a.role_id,
                    r.role_code,
                    r.role_name,
                    a.action_code,
                    a.minimum_amount,
                    a.maximum_amount,
                    a.currency,
                    a.valid_from,
                    a.valid_to,
                    a.created_at
                FROM approval_limit_rules a
                JOIN roles r ON r.role_id = a.role_id
                ORDER BY r.role_id ASC, a.action_code ASC, a.valid_from DESC
                """
            )
        )
        .mappings()
        .all()
    )

    return {
        "roles": [
            {"role_code": r["role_code"], "role_name": r["role_name"]} for r in roles
        ],
        "items": [
            {
                "approval_limit_id": int(r["approval_limit_id"]),
                "role_code": r["role_code"],
                "role_name": r["role_name"],
                "action_code": r["action_code"],
                "minimum_amount": _to_float(r["minimum_amount"]),
                "maximum_amount": _to_float(r["maximum_amount"])
                if r["maximum_amount"] is not None
                else None,
                "currency": r["currency"],
                "valid_from": _iso(r["valid_from"]),
                "valid_to": _iso(r["valid_to"]),
            }
            for r in rows
        ],
    }


@router.post("/approval-limits")
def create_approval_limit(
    payload: ApprovalLimitUpsertRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    if (
        payload.maximum_amount is not None
        and payload.maximum_amount < payload.minimum_amount
    ):
        raise HTTPException(
            status_code=400,
            detail="maximum_amount cannot be less than minimum_amount.",
        )

    role_id = db.execute(
        text("SELECT role_id FROM roles WHERE role_code = :rc LIMIT 1"),
        {"rc": payload.role_code.strip().upper()},
    ).scalar()
    if not role_id:
        raise HTTPException(status_code=400, detail="Role not found.")

    v_from = (
        date.fromisoformat(payload.valid_from) if payload.valid_from else date.today()
    )
    v_to = date.fromisoformat(payload.valid_to) if payload.valid_to else None

    res = db.execute(
        text(
            """
            INSERT INTO approval_limit_rules (
                role_id, action_code, minimum_amount, maximum_amount,
                currency, valid_from, valid_to, created_by_user_id
            ) VALUES (
                :rid, :ac, :min_amt, :max_amt,
                'KES', :vfrom, :vto, :by_uid
            )
            """
        ),
        {
            "rid": int(role_id),
            "ac": payload.action_code.strip().upper(),
            "min_amt": payload.minimum_amount,
            "max_amt": payload.maximum_amount,
            "vfrom": v_from,
            "vto": v_to,
            "by_uid": current_user.user_id,
        },
    )
    rule_id = int(res.lastrowid)

    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id,
                after_data, reason
            ) VALUES (
                :actor, 'ADMIN_APPROVAL_LIMIT_CREATED', 'approval_limit_rules', :eid,
                :after_data, :reason
            )
            """
        ),
        {
            "actor": current_user.user_id,
            "eid": rule_id,
            "after_data": json.dumps(payload.model_dump()),
            "reason": f"Created approval limit rule {payload.action_code.upper()} for {payload.role_code.upper()}",
        },
    )
    db.commit()
    return {"approval_limit_id": rule_id}


@router.put("/approval-limits/{rule_id}")
def update_approval_limit(
    rule_id: int,
    payload: ApprovalLimitUpsertRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    if (
        payload.maximum_amount is not None
        and payload.maximum_amount < payload.minimum_amount
    ):
        raise HTTPException(
            status_code=400,
            detail="maximum_amount cannot be less than minimum_amount.",
        )

    exists = db.execute(
        text(
            "SELECT approval_limit_id FROM approval_limit_rules WHERE approval_limit_id = :id"
        ),
        {"id": rule_id},
    ).scalar()
    if not exists:
        raise HTTPException(status_code=404, detail="Approval limit rule not found.")

    v_from = (
        date.fromisoformat(payload.valid_from) if payload.valid_from else date.today()
    )
    v_to = date.fromisoformat(payload.valid_to) if payload.valid_to else None

    db.execute(
        text(
            """
            UPDATE approval_limit_rules
            SET action_code = :ac,
                minimum_amount = :min_amt,
                maximum_amount = :max_amt,
                valid_from = :vfrom,
                valid_to = :vto
            WHERE approval_limit_id = :id
            """
        ),
        {
            "ac": payload.action_code.strip().upper(),
            "min_amt": payload.minimum_amount,
            "max_amt": payload.maximum_amount,
            "vfrom": v_from,
            "vto": v_to,
            "id": rule_id,
        },
    )
    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id,
                after_data, reason
            ) VALUES (
                :actor, 'ADMIN_APPROVAL_LIMIT_UPDATED', 'approval_limit_rules', :eid,
                :after_data, :reason
            )
            """
        ),
        {
            "actor": current_user.user_id,
            "eid": rule_id,
            "after_data": json.dumps(payload.model_dump()),
            "reason": f"Updated approval limit rule #{rule_id} ({payload.action_code.upper()})",
        },
    )
    db.commit()
    return {"approval_limit_id": rule_id}
