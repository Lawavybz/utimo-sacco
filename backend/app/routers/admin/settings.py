import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User

from .common import _iso, _require_admin

router = APIRouter(prefix="/settings", tags=["Admin Settings"])

DEFAULT_SACCO_PROFILE = {
    "name": "Utimo SACCO Society Ltd",
    "registrationNo": "CS/19482",
    "paybill": "542100",
    "phone": "+254 711 200 100",
    "email": "info@utimosacco.co.ke",
    "website": "https://utimosacco.co.ke",
    "address": "Moi Avenue, Mombasa County, Kenya",
    "currency": "KES (KSh)",
}

DEFAULT_SYSTEM_CONFIG = {
    "require2fa": True,
    "otpExpiryMinutes": 5,
    "sessionTimeoutMinutes": 30,
    "crbStaleDays": 30,
    "lowRiskThreshold": 20,
    "elevatedRiskThreshold": 35,
    "smsReminders": True,
    "autoFlagStaleInputs": True,
}


class SaccoProfilePayload(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    registrationNo: str = Field("", max_length=80)
    paybill: str = Field("", max_length=40)
    phone: str = Field("", max_length=40)
    email: str = Field("", max_length=254)
    website: str = Field("", max_length=255)
    address: str = Field("", max_length=300)
    currency: str = Field("KES (KSh)", max_length=30)


class SystemConfigPayload(BaseModel):
    require2fa: bool = True
    otpExpiryMinutes: int = Field(5, ge=1, le=15)
    sessionTimeoutMinutes: int = Field(30, ge=5, le=120)
    crbStaleDays: int = Field(30, ge=7, le=90)
    lowRiskThreshold: int = Field(20, ge=5, le=50)
    elevatedRiskThreshold: int = Field(35, ge=20, le=90)
    smsReminders: bool = True
    autoFlagStaleInputs: bool = True


def _read_setting(
    db: Session, key: str, defaults: dict
) -> tuple[dict, Optional[str], Optional[str]]:
    row = (
        db.execute(
            text(
                """
                SELECT s.setting_value, s.updated_at, u.display_name AS updated_by
                FROM system_settings s
                LEFT JOIN users u ON u.user_id = s.updated_by_user_id
                WHERE s.setting_key = :k
                LIMIT 1
                """
            ),
            {"k": key},
        )
        .mappings()
        .first()
    )
    if not row:
        return dict(defaults), None, None

    raw = row["setting_value"]
    parsed = json.loads(raw) if isinstance(raw, str) else (raw or {})
    merged = {**defaults, **parsed}
    return merged, row["updated_by"], _iso(row["updated_at"])


def _upsert_setting(
    db: Session,
    key: str,
    value: dict,
    description: str,
    user_id: int,
) -> None:
    db.execute(
        text(
            """
            INSERT INTO system_settings (setting_key, setting_value, description, updated_by_user_id)
            VALUES (:k, :v, :d, :uid)
            ON DUPLICATE KEY UPDATE
                setting_value = VALUES(setting_value),
                description = VALUES(description),
                updated_by_user_id = VALUES(updated_by_user_id),
                updated_at = NOW(3)
            """
        ),
        {
            "k": key,
            "v": json.dumps(value),
            "d": description,
            "uid": user_id,
        },
    )


def _derive_module(action_code: str, entity_type: str) -> str:
    combined = f"{action_code or ''} {entity_type or ''}".upper()
    if any(k in combined for k in ("LOAN", "APPRAISAL", "COMMITTEE", "POLICY", "RISK")):
        return "Loans"
    if any(
        k in combined
        for k in ("DIVIDEND", "SAVINGS", "SHARE", "WITHDRAWAL", "CONTRIBUTION")
    ):
        return "Savings"
    if any(k in combined for k in ("RECON", "JOURNAL", "GL_", "ACCOUNTING")):
        return "Accounting"
    if any(
        k in combined for k in ("REVERSAL", "REPAYMENT", "FINANCIAL_TRANSACTION", "TXN")
    ):
        return "Transactions"
    if any(k in combined for k in ("MEMBER", "KYC", "VEHICLE")):
        return "Members"
    if any(
        k in combined for k in ("AUTH", "LOGIN", "LOGOUT", "PASSWORD", "OTP", "SESSION")
    ):
        return "Auth"
    if any(k in combined for k in ("SETTING", "PROFILE", "SYSTEM_SETTING")):
        return "Settings"
    return "System"


# ---------- SACCO Profile ----------
@router.get("/profile")
def get_sacco_profile(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)
    data, updated_by, updated_at = _read_setting(
        db, "sacco_profile", DEFAULT_SACCO_PROFILE
    )
    return {
        "profile": data,
        "updated_by": updated_by,
        "updated_at": updated_at,
    }


@router.put("/profile")
def update_sacco_profile(
    payload: SaccoProfilePayload,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)
    before, _, _ = _read_setting(db, "sacco_profile", DEFAULT_SACCO_PROFILE)
    after = payload.model_dump()

    _upsert_setting(
        db,
        key="sacco_profile",
        value=after,
        description="Official SACCO institution details shown on receipts, statements, and reports.",
        user_id=current_user.user_id,
    )
    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id,
                before_data, after_data, reason
            ) VALUES (
                :uid, 'ADMIN_SACCO_PROFILE_UPDATED', 'system_settings', NULL,
                :before, :after, 'Updated official SACCO profile settings'
            )
            """
        ),
        {
            "uid": current_user.user_id,
            "before": json.dumps(before),
            "after": json.dumps(after),
        },
    )
    db.commit()
    return {
        "profile": after,
        "updated_by": current_user.display_name,
    }


# ---------- System Settings ----------
@router.get("/system")
def get_system_settings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)
    data, updated_by, updated_at = _read_setting(
        db, "system_config", DEFAULT_SYSTEM_CONFIG
    )
    return {
        "config": data,
        "updated_by": updated_by,
        "updated_at": updated_at,
    }


@router.put("/system")
def update_system_settings(
    payload: SystemConfigPayload,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)
    if payload.lowRiskThreshold >= payload.elevatedRiskThreshold:
        raise HTTPException(
            status_code=400,
            detail="Low Risk Max (%) must be lower than Elevated Risk Min (%).",
        )

    before, _, _ = _read_setting(db, "system_config", DEFAULT_SYSTEM_CONFIG)
    after = payload.model_dump()

    _upsert_setting(
        db,
        key="system_config",
        value=after,
        description="Authentication security, OTP timing, reminders, and ML risk threshold settings.",
        user_id=current_user.user_id,
    )
    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id,
                before_data, after_data, reason
            ) VALUES (
                :uid, 'ADMIN_SYSTEM_SETTINGS_UPDATED', 'system_settings', NULL,
                :before, :after, 'Updated system security and ML threshold settings'
            )
            """
        ),
        {
            "uid": current_user.user_id,
            "before": json.dumps(before),
            "after": json.dumps(after),
        },
    )
    db.commit()
    return {
        "config": after,
        "updated_by": current_user.display_name,
    }


# ---------- Audit Log ----------
@router.get("/audit-logs")
def get_audit_logs(
    search: Optional[str] = Query(None),
    module: Optional[str] = Query(None),
    limit: int = Query(200, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    clauses = []
    params: dict = {"lim": limit}
    if search and search.strip():
        params["q"] = f"%{search.strip()}%"
        clauses.append(
            "(a.action_code LIKE :q "
            "OR COALESCE(a.entity_type, '') LIKE :q "
            "OR COALESCE(a.reason, '') LIKE :q "
            "OR COALESCE(u.display_name, '') LIKE :q "
            "OR COALESCE(CAST(a.entity_id AS CHAR), '') LIKE :q)"
        )

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    a.audit_log_id,
                    a.action_code,
                    a.entity_type,
                    a.entity_id,
                    a.reason,
                    a.created_at,
                    u.display_name AS actor_name,
                    u.staff_title AS actor_title,
                    u.staff_number AS actor_staff_number,
                    (
                        SELECT r.role_name
                        FROM user_roles ur
                        JOIN roles r ON r.role_id = ur.role_id
                        WHERE ur.user_id = a.actor_user_id
                        ORDER BY ur.role_id ASC
                        LIMIT 1
                    ) AS actor_role
                FROM audit_logs a
                LEFT JOIN users u ON u.user_id = a.actor_user_id
                {where_sql}
                ORDER BY a.created_at DESC, a.audit_log_id DESC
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
        mod = _derive_module(r["action_code"], r["entity_type"])
        if module and module not in ("All", "All Modules") and mod != module:
            continue

        action_label = str(r["action_code"] or "ACTION").replace("_", " ").title()
        target = (
            f"{r['entity_type']} #{r['entity_id']}"
            if r["entity_id"] is not None
            else (r["entity_type"] or "—")
        )
        items.append(
            {
                "id": f"AUD-{r['audit_log_id']}",
                "raw_id": int(r["audit_log_id"]),
                "timestamp": _iso(r["created_at"]),
                "actor": r["actor_name"] or "System",
                "role": r["actor_title"] or r["actor_role"] or "System Process",
                "action_code": r["action_code"],
                "action": r["reason"] or action_label,
                "target": target,
                "module": mod,
            }
        )

    return {"items": items, "total": len(items)}
