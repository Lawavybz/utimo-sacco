import json
from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.notifications import notify_role
from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User

from .common import EAT, _iso, _require_admin, _to_float

router = APIRouter()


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


class AssignOfficerRequest(BaseModel):
    officer_user_id: int
    reason: Optional[str] = Field(None, max_length=1000)


class OverdueReminderRequest(BaseModel):
    note: Optional[str] = Field(None, max_length=500)


# ---------- Helpers ----------
def _full_name(first: Optional[str], middle: Optional[str], last: Optional[str]) -> str:
    return " ".join(p.strip() for p in (first, middle, last) if p and p.strip())


def _risk_label(tier: Optional[str]) -> str:
    mapping = {
        "LOW": "Low Risk",
        "MEDIUM": "Moderate Risk",
        "HIGH": "Elevated Risk",
        "UNCLASSIFIED": "Unclassified",
    }
    return mapping.get((tier or "UNCLASSIFIED").upper(), "Unclassified")


def _app_status_label(status: Optional[str]) -> str:
    mapping = {
        "DRAFT": "Draft",
        "SUBMITTED": "Submitted",
        "PENDING_REVIEW": "Pending Review",
        "UNDER_REVIEW": "Under Appraisal",
        "MORE_INFO_NEEDED": "More Info Needed",
        "APPRAISAL_DRAFT": "Appraisal Draft",
        "AWAITING_COMMITTEE": "Awaiting Committee",
        "RETURNED_FOR_APPRAISAL": "Returned",
        "APPROVED": "Approved",
        "ADJUSTED": "Adjusted",
        "DECLINED": "Declined",
        "WITHDRAWN": "Withdrawn",
        "CLOSED": "Closed",
    }
    return mapping.get((status or "").upper(), (status or "Unknown").replace("_", " ").title())


# ---------- Lending Policies (Admin owns) ----------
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
            "maximum_savings_multiplier": _to_float(latest["maximum_savings_multiplier"])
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


# ---------- Credit Officers (for assignment dropdown) ----------
@router.get("/loans/credit-officers")
def list_credit_officers(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user, db)
    rows = (
        db.execute(
            text(
                """
            SELECT DISTINCT u.user_id, u.display_name, u.staff_number, u.email, u.staff_title
            FROM users u
            JOIN user_roles ur ON ur.user_id = u.user_id
            JOIN roles r ON r.role_id = ur.role_id
            WHERE u.user_type = 'STAFF'
              AND u.account_status = 'ACTIVE'
              AND r.role_code = 'CREDIT_OFFICER'
              AND r.is_active = TRUE
            ORDER BY u.display_name ASC
            """
            )
        )
        .mappings()
        .all()
    )
    return {
        "items": [
            {
                "user_id": int(r["user_id"]),
                "display_name": r["display_name"],
                "staff_number": r["staff_number"] or "",
                "email": r["email"] or "",
                "staff_title": r["staff_title"] or "Credit Officer",
            }
            for r in rows
        ]
    }


# ---------- Loan Applications (Oversee + Assign Officer) ----------
@router.get("/loans/applications")
def list_loan_applications(
    status: Optional[str] = Query(None),
    loan_product_id: Optional[int] = Query(None),
    officer_user_id: Optional[str] = Query(None),
    days: Optional[int] = Query(None),
    search: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user, db)

    clauses = ["1=1"]
    params: dict = {}

    if status and status.upper() not in {"ALL", "ALL STATUSES"}:
        clauses.append("la.status = :status")
        params["status"] = status.upper()

    if loan_product_id:
        clauses.append("lp.loan_product_id = :pid")
        params["pid"] = loan_product_id

    if officer_user_id:
        if officer_user_id.upper() == "UNASSIGNED":
            clauses.append("la.assigned_officer_user_id IS NULL")
        elif officer_user_id.isdigit():
            clauses.append("la.assigned_officer_user_id = :oid")
            params["oid"] = int(officer_user_id)

    if days and days > 0:
        clauses.append("COALESCE(la.submitted_at, la.created_at) >= :since")
        params["since"] = datetime.utcnow() - timedelta(days=days)

    if search and search.strip():
        clauses.append(
            "(la.application_number LIKE :q OR m.member_number LIKE :q OR m.first_name LIKE :q OR m.last_name LIKE :q)"
        )
        params["q"] = f"%{search.strip()}%"

    rows = (
        db.execute(
            text(
                f"""
            SELECT
                la.loan_application_id,
                la.application_number,
                la.requested_amount,
                la.requested_term_months,
                la.status,
                la.submitted_at,
                la.created_at,
                la.updated_at,
                la.assigned_officer_user_id,
                m.member_id,
                m.member_number,
                m.first_name,
                m.middle_name,
                m.last_name,
                lp.loan_product_id,
                lp.product_name,
                u.display_name AS officer_name,
                ra.risk_tier,
                ra.default_probability
            FROM loan_applications la
            JOIN members m ON m.member_id = la.member_id
            JOIN loan_product_versions lpv ON lpv.loan_product_version_id = la.loan_product_version_id
            JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
            LEFT JOIN users u ON u.user_id = la.assigned_officer_user_id
            LEFT JOIN risk_assessments ra
              ON ra.risk_assessment_id = (
                  SELECT r2.risk_assessment_id
                  FROM risk_assessments r2
                  WHERE r2.loan_application_id = la.loan_application_id
                  ORDER BY r2.assessed_at DESC, r2.risk_assessment_id DESC
                  LIMIT 1
              )
            WHERE {' AND '.join(clauses)}
            ORDER BY COALESCE(la.submitted_at, la.created_at) DESC, la.loan_application_id DESC
            """
            ),
            params,
        )
        .mappings()
        .all()
    )

    items = [
        {
            "loan_application_id": int(r["loan_application_id"]),
            "application_number": r["application_number"],
            "member_id": int(r["member_id"]),
            "member_number": r["member_number"],
            "member_name": _full_name(r["first_name"], r["middle_name"], r["last_name"]),
            "loan_product_id": int(r["loan_product_id"]),
            "product_name": r["product_name"],
            "requested_amount": _to_float(r["requested_amount"]),
            "requested_term_months": int(r["requested_term_months"] or 0),
            "status": r["status"],
            "status_label": _app_status_label(r["status"]),
            "assigned_officer_user_id": int(r["assigned_officer_user_id"])
            if r["assigned_officer_user_id"]
            else None,
            "officer_name": r["officer_name"] or None,
            "risk_tier": r["risk_tier"] or None,
            "risk_label": _risk_label(r["risk_tier"]) if r["risk_tier"] else None,
            "default_probability": _to_float(r["default_probability"])
            if r["default_probability"] is not None
            else None,
            "submitted_at": _iso(r["submitted_at"] or r["created_at"]),
            "updated_at": _iso(r["updated_at"]),
        }
        for r in rows
    ]

    unassigned_count = sum(1 for item in items if item["assigned_officer_user_id"] is None)
    return {"items": items, "unassigned_count": unassigned_count}


@router.post("/loans/applications/{loan_application_id}/assign")
def assign_loan_officer(
    loan_application_id: int,
    payload: AssignOfficerRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user, db)

    app_row = (
        db.execute(
            text(
                """
            SELECT la.loan_application_id, la.application_number, la.status,
                   la.assigned_officer_user_id, prev_u.display_name AS previous_officer_name
            FROM loan_applications la
            LEFT JOIN users prev_u ON prev_u.user_id = la.assigned_officer_user_id
            WHERE la.loan_application_id = :aid
            """
            ),
            {"aid": loan_application_id},
        )
        .mappings()
        .first()
    )
    if not app_row:
        raise HTTPException(status_code=404, detail="Loan application not found.")

    officer = (
        db.execute(
            text(
                """
            SELECT u.user_id, u.display_name, u.account_status
            FROM users u
            JOIN user_roles ur ON ur.user_id = u.user_id
            JOIN roles r ON r.role_id = ur.role_id
            WHERE u.user_id = :oid
              AND u.user_type = 'STAFF'
              AND u.account_status = 'ACTIVE'
              AND r.role_code = 'CREDIT_OFFICER'
              AND r.is_active = TRUE
            """
            ),
            {"oid": payload.officer_user_id},
        )
        .mappings()
        .first()
    )
    if not officer:
        raise HTTPException(
            status_code=400,
            detail="Selected user is not an active Credit Officer.",
        )

    old_status = app_row["status"]
    new_status = "PENDING_REVIEW" if old_status == "SUBMITTED" else old_status
    reason = (
        payload.reason.strip()
        if payload.reason and payload.reason.strip()
        else f"Assigned to {officer['display_name']} for appraisal."
    )

    db.execute(
        text(
            """
            UPDATE loan_applications
            SET assigned_officer_user_id = :oid,
                status = :new_status
            WHERE loan_application_id = :aid
            """
        ),
        {
            "oid": payload.officer_user_id,
            "new_status": new_status,
            "aid": loan_application_id,
        },
    )

    db.execute(
        text(
            """
            INSERT INTO loan_application_status_history (
                loan_application_id, from_status, to_status, reason, changed_by_user_id
            ) VALUES (
                :aid, :from_status, :to_status, :reason, :uid
            )
            """
        ),
        {
            "aid": loan_application_id,
            "from_status": old_status,
            "to_status": new_status,
            "reason": reason,
            "uid": current_user.user_id,
        },
    )

    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id, before_data, after_data, reason
            ) VALUES (
                :uid, 'LOAN_OFFICER_ASSIGNED', 'loan_applications', :aid, :before_data, :after_data, :reason
            )
            """
        ),
        {
            "uid": current_user.user_id,
            "aid": loan_application_id,
            "before_data": json.dumps(
                {
                    "assigned_officer_user_id": int(app_row["assigned_officer_user_id"])
                    if app_row["assigned_officer_user_id"]
                    else None,
                    "officer_name": app_row["previous_officer_name"],
                    "status": old_status,
                }
            ),
            "after_data": json.dumps(
                {
                    "assigned_officer_user_id": int(officer["user_id"]),
                    "officer_name": officer["display_name"],
                    "status": new_status,
                }
            ),
            "reason": reason,
        },
    )

    db.execute(
        text(
            """
            INSERT INTO notifications (
                user_id, event_code, notification_type, title, message, target_path, entity_type, entity_id
            ) VALUES (
                :oid, 'LOAN_APP_ASSIGNED', 'INFO', :title, :msg, '/officer/queue', 'loan_applications', :aid
            )
            """
        ),
        {
            "oid": int(officer["user_id"]),
            "title": f"Application Assigned: {app_row['application_number']}"[:180],
            "msg": f"{current_user.display_name} assigned {app_row['application_number']} to you for appraisal."[:1000],
            "aid": loan_application_id,
        },
    )

    db.commit()
    return {
        "ok": True,
        "loan_application_id": loan_application_id,
        "assigned_officer_user_id": int(officer["user_id"]),
        "officer_name": officer["display_name"],
        "status": new_status,
    }


# ---------- Application & Appraisal Detail (Read-Only Oversight) ----------
@router.get("/loans/applications/{loan_application_id}")
def get_loan_application_detail(
    loan_application_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user, db)

    app_row = (
        db.execute(
            text(
                """
            SELECT
                la.loan_application_id,
                la.application_number,
                la.member_id,
                la.assigned_officer_user_id,
                la.requested_amount,
                la.requested_term_months,
                la.purpose_code,
                la.purpose_details,
                la.declared_monthly_income,
                la.income_source,
                la.status,
                la.submitted_at,
                la.created_at,
                m.member_number,
                m.first_name,
                m.middle_name,
                m.last_name,
                m.phone_e164,
                lp.product_name,
                lpv.annual_interest_rate,
                lpv.interest_method,
                lpv.repayment_frequency,
                lpv.maximum_savings_multiplier,
                lpv.required_guarantor_count,
                u.display_name AS officer_name
            FROM loan_applications la
            JOIN members m ON m.member_id = la.member_id
            JOIN loan_product_versions lpv ON lpv.loan_product_version_id = la.loan_product_version_id
            JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
            LEFT JOIN users u ON u.user_id = la.assigned_officer_user_id
            WHERE la.loan_application_id = :aid
            """
            ),
            {"aid": loan_application_id},
        )
        .mappings()
        .first()
    )
    if not app_row:
        raise HTTPException(status_code=404, detail="Loan application not found.")

    member_id = int(app_row["member_id"])

    balances = (
        db.execute(
            text(
                """
            SELECT sp.account_type, COALESCE(SUM(vb.current_balance), 0) AS total_balance
            FROM v_member_account_balances vb
            JOIN savings_products sp ON sp.savings_product_id = vb.savings_product_id
            WHERE vb.member_id = :mid
            GROUP BY sp.account_type
            """
            ),
            {"mid": member_id},
        )
        .mappings()
        .all()
    )
    savings_balance = 0.0
    share_capital = 0.0
    for b in balances:
        if b["account_type"] == "SHARE_CAPITAL":
            share_capital += _to_float(b["total_balance"])
        elif b["account_type"] in {"NORMAL_SAVINGS", "FIXED_DEPOSIT", "WELFARE", "OTHER"}:
            savings_balance += _to_float(b["total_balance"])

    prior_loans = (
        db.execute(
            text(
                """
            SELECT
                COUNT(*) AS total_loans,
                SUM(CASE WHEN status = 'PAID_OFF' THEN 1 ELSE 0 END) AS paid_off_loans,
                SUM(CASE WHEN status IN ('IN_ARREARS', 'DEFAULTED') THEN 1 ELSE 0 END) AS troubled_loans
            FROM loans
            WHERE member_id = :mid
            """
            ),
            {"mid": member_id},
        )
        .mappings()
        .first()
    )

    docs = (
        db.execute(
            text(
                """
            SELECT loan_application_document_id, document_type, original_filename,
                   verification_status, uploaded_at, review_note
            FROM loan_application_documents
            WHERE loan_application_id = :aid
            ORDER BY uploaded_at DESC
            """
            ),
            {"aid": loan_application_id},
        )
        .mappings()
        .all()
    )

    guarantors = (
        db.execute(
            text(
                """
            SELECT g.loan_application_guarantor_id, g.guarantee_amount, g.status,
                   m.member_number, m.first_name, m.middle_name, m.last_name
            FROM loan_application_guarantors g
            JOIN members m ON m.member_id = g.guarantor_member_id
            WHERE g.loan_application_id = :aid
            ORDER BY g.recorded_at ASC
            """
            ),
            {"aid": loan_application_id},
        )
        .mappings()
        .all()
    )

    appraisal = (
        db.execute(
            text(
                """
            SELECT a.loan_appraisal_id, a.version_number, a.recommendation,
                   a.recommended_amount, a.recommended_term_months,
                   a.evidence_summary, a.policy_notes, a.model_difference_reason,
                   a.conditions, a.submitted_at, a.created_at,
                   u.display_name AS officer_name
            FROM loan_appraisals a
            JOIN users u ON u.user_id = a.officer_user_id
            WHERE a.loan_application_id = :aid
            ORDER BY a.version_number DESC
            LIMIT 1
            """
            ),
            {"aid": loan_application_id},
        )
        .mappings()
        .first()
    )

    risk = (
        db.execute(
            text(
                """
            SELECT ra.risk_assessment_id, ra.assessment_status, ra.default_probability,
                   ra.risk_tier, ra.suggested_amount, ra.policy_cap_amount,
                   ra.error_message_safe, ra.assessed_at,
                   mm.model_name, mm.model_version
            FROM risk_assessments ra
            LEFT JOIN ml_models mm ON mm.ml_model_id = ra.ml_model_id
            WHERE ra.loan_application_id = :aid
            ORDER BY ra.assessed_at DESC, ra.risk_assessment_id DESC
            LIMIT 1
            """
            ),
            {"aid": loan_application_id},
        )
        .mappings()
        .first()
    )

    risk_factors = []
    if risk:
        f_rows = (
            db.execute(
                text(
                    """
                SELECT factor_code, display_label, contribution_value, direction, rank_order, explanation_text
                FROM risk_assessment_factors
                WHERE risk_assessment_id = :rid
                ORDER BY rank_order ASC
                LIMIT 6
                """
                ),
                {"rid": int(risk["risk_assessment_id"])},
            )
            .mappings()
            .all()
        )
        risk_factors = [
            {
                "factor_code": f["factor_code"],
                "display_label": f["display_label"],
                "contribution_value": _to_float(f["contribution_value"])
                if f["contribution_value"] is not None
                else None,
                "direction": f["direction"],
                "rank_order": int(f["rank_order"]),
                "explanation_text": f["explanation_text"] or "",
            }
            for f in f_rows
        ]

    history_rows = (
        db.execute(
            text(
                """
            SELECT h.from_status, h.to_status, h.reason, h.changed_at, u.display_name AS actor_name
            FROM loan_application_status_history h
            LEFT JOIN users u ON u.user_id = h.changed_by_user_id
            WHERE h.loan_application_id = :aid
            ORDER BY h.changed_at DESC
            LIMIT 20
            """
            ),
            {"aid": loan_application_id},
        )
        .mappings()
        .all()
    )

    return {
        "application": {
            "loan_application_id": int(app_row["loan_application_id"]),
            "application_number": app_row["application_number"],
            "status": app_row["status"],
            "status_label": _app_status_label(app_row["status"]),
            "member_id": member_id,
            "member_number": app_row["member_number"],
            "member_name": _full_name(
                app_row["first_name"], app_row["middle_name"], app_row["last_name"]
            ),
            "phone_e164": app_row["phone_e164"],
            "product_name": app_row["product_name"],
            "requested_amount": _to_float(app_row["requested_amount"]),
            "requested_term_months": int(app_row["requested_term_months"] or 0),
            "annual_interest_rate": _to_float(app_row["annual_interest_rate"]),
            "interest_method": app_row["interest_method"],
            "repayment_frequency": app_row["repayment_frequency"],
            "maximum_savings_multiplier": _to_float(app_row["maximum_savings_multiplier"])
            if app_row["maximum_savings_multiplier"] is not None
            else None,
            "required_guarantor_count": int(app_row["required_guarantor_count"] or 0),
            "purpose_code": app_row["purpose_code"],
            "purpose_details": app_row["purpose_details"] or "",
            "assigned_officer_user_id": int(app_row["assigned_officer_user_id"])
            if app_row["assigned_officer_user_id"]
            else None,
            "officer_name": app_row["officer_name"] or "Unassigned",
            "submitted_at": _iso(app_row["submitted_at"] or app_row["created_at"]),
        },
        "member_summary": {
            "savings_balance": savings_balance,
            "share_capital": share_capital,
            "total_prior_loans": int(prior_loans["total_loans"] or 0),
            "paid_off_loans": int(prior_loans["paid_off_loans"] or 0),
            "troubled_loans": int(prior_loans["troubled_loans"] or 0),
        },
        "documents": [
            {
                "document_id": int(d["loan_application_document_id"]),
                "document_type": d["document_type"],
                "original_filename": d["original_filename"],
                "verification_status": d["verification_status"],
                "uploaded_at": _iso(d["uploaded_at"]),
                "review_note": d["review_note"] or "",
            }
            for d in docs
        ],
        "guarantors": [
            {
                "guarantor_id": int(g["loan_application_guarantor_id"]),
                "member_number": g["member_number"],
                "member_name": _full_name(g["first_name"], g["middle_name"], g["last_name"]),
                "guarantee_amount": _to_float(g["guarantee_amount"])
                if g["guarantee_amount"] is not None
                else None,
                "status": g["status"],
            }
            for g in guarantors
        ],
        "appraisal": {
            "loan_appraisal_id": int(appraisal["loan_appraisal_id"]),
            "version_number": int(appraisal["version_number"]),
            "recommendation": appraisal["recommendation"],
            "recommended_amount": _to_float(appraisal["recommended_amount"])
            if appraisal["recommended_amount"] is not None
            else None,
            "recommended_term_months": int(appraisal["recommended_term_months"])
            if appraisal["recommended_term_months"] is not None
            else None,
            "evidence_summary": appraisal["evidence_summary"] or "",
            "policy_notes": appraisal["policy_notes"] or "",
            "model_difference_reason": appraisal["model_difference_reason"] or "",
            "conditions": appraisal["conditions"] or "",
            "officer_name": appraisal["officer_name"],
            "submitted_at": _iso(appraisal["submitted_at"] or appraisal["created_at"]),
        }
        if appraisal
        else None,
        "risk_assessment": {
            "risk_assessment_id": int(risk["risk_assessment_id"]),
            "assessment_status": risk["assessment_status"],
            "default_probability": _to_float(risk["default_probability"])
            if risk["default_probability"] is not None
            else None,
            "risk_tier": risk["risk_tier"],
            "risk_label": _risk_label(risk["risk_tier"]),
            "suggested_amount": _to_float(risk["suggested_amount"])
            if risk["suggested_amount"] is not None
            else None,
            "policy_cap_amount": _to_float(risk["policy_cap_amount"])
            if risk["policy_cap_amount"] is not None
            else None,
            "model_name": f"{risk['model_name']} {risk['model_version']}".strip()
            if risk["model_name"]
            else "Utimo Risk Model",
            "assessed_at": _iso(risk["assessed_at"]),
            "error_message_safe": risk["error_message_safe"] or "",
            "factors": risk_factors,
        }
        if risk
        else None,
        "history": [
            {
                "from_status": h["from_status"],
                "to_status": h["to_status"],
                "reason": h["reason"] or "",
                "actor_name": h["actor_name"] or "System",
                "changed_at": _iso(h["changed_at"]),
            }
            for h in history_rows
        ],
    }


# ---------- Committee Decisions (Read-Only Oversight) ----------
@router.get("/loans/committee-decisions")
def list_committee_decisions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user, db)

    rows = (
        db.execute(
            text(
                """
            SELECT
                la.loan_application_id,
                la.application_number,
                la.requested_amount,
                la.requested_term_months,
                la.status AS app_status,
                la.submitted_at,
                m.member_number,
                m.first_name,
                m.middle_name,
                m.last_name,
                lp.product_name,
                lpv.annual_interest_rate,
                off_u.display_name AS officer_name,
                apr.recommendation,
                apr.recommended_amount,
                apr.recommended_term_months,
                apr.evidence_summary,
                ra.default_probability,
                ra.risk_tier,
                mm.model_name,
                mm.model_version,
                cd.committee_decision_id,
                cd.decision_round,
                cd.outcome,
                cd.approved_amount,
                cd.approved_term_months,
                cd.conditions,
                cd.internal_reason,
                cd.member_explanation,
                cd.recorded_at,
                rec_u.display_name AS recorded_by_name
            FROM loan_applications la
            JOIN members m ON m.member_id = la.member_id
            JOIN loan_product_versions lpv ON lpv.loan_product_version_id = la.loan_product_version_id
            JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
            LEFT JOIN users off_u ON off_u.user_id = la.assigned_officer_user_id
            LEFT JOIN loan_appraisals apr
              ON apr.loan_appraisal_id = (
                  SELECT a2.loan_appraisal_id
                  FROM loan_appraisals a2
                  WHERE a2.loan_application_id = la.loan_application_id
                  ORDER BY a2.version_number DESC
                  LIMIT 1
              )
            LEFT JOIN risk_assessments ra
              ON ra.risk_assessment_id = (
                  SELECT r2.risk_assessment_id
                  FROM risk_assessments r2
                  WHERE r2.loan_application_id = la.loan_application_id
                  ORDER BY r2.assessed_at DESC, r2.risk_assessment_id DESC
                  LIMIT 1
              )
            LEFT JOIN ml_models mm ON mm.ml_model_id = ra.ml_model_id
            LEFT JOIN committee_decisions cd
              ON cd.committee_decision_id = (
                  SELECT d2.committee_decision_id
                  FROM committee_decisions d2
                  WHERE d2.loan_application_id = la.loan_application_id
                  ORDER BY d2.decision_round DESC
                  LIMIT 1
              )
            LEFT JOIN users rec_u ON rec_u.user_id = cd.recorded_by_user_id
            WHERE la.status IN ('AWAITING_COMMITTEE', 'APPROVED', 'ADJUSTED', 'DECLINED', 'RETURNED_FOR_APPRAISAL')
               OR cd.committee_decision_id IS NOT NULL
            ORDER BY
                CASE WHEN la.status = 'AWAITING_COMMITTEE' THEN 0 ELSE 1 END,
                COALESCE(cd.recorded_at, la.submitted_at, la.created_at) DESC
            LIMIT 100
            """
            )
        )
        .mappings()
        .all()
    )

    items = []
    for r in rows:
        votes = []
        if r["committee_decision_id"]:
            v_rows = (
                db.execute(
                    text(
                        """
                    SELECT cv.vote, cv.reason, cv.voted_at, u.display_name AS member_name
                    FROM committee_votes cv
                    JOIN users u ON u.user_id = cv.committee_member_user_id
                    WHERE cv.committee_decision_id = :did
                    ORDER BY cv.voted_at DESC
                    """
                    ),
                    {"did": int(r["committee_decision_id"])},
                )
                .mappings()
                .all()
            )
            votes = [
                {
                    "member_name": v["member_name"],
                    "vote": v["vote"],
                    "reason": v["reason"] or "",
                    "voted_at": _iso(v["voted_at"]),
                }
                for v in v_rows
            ]

        items.append(
            {
                "loan_application_id": int(r["loan_application_id"]),
                "application_number": r["application_number"],
                "member_number": r["member_number"],
                "member_name": _full_name(r["first_name"], r["middle_name"], r["last_name"]),
                "product_name": r["product_name"],
                "annual_interest_rate": _to_float(r["annual_interest_rate"]),
                "requested_amount": _to_float(r["requested_amount"]),
                "requested_term_months": int(r["requested_term_months"] or 0),
                "app_status": r["app_status"],
                "app_status_label": _app_status_label(r["app_status"]),
                "officer_name": r["officer_name"] or "Unassigned",
                "recommendation": r["recommendation"],
                "recommended_amount": _to_float(r["recommended_amount"])
                if r["recommended_amount"] is not None
                else None,
                "recommended_term_months": int(r["recommended_term_months"])
                if r["recommended_term_months"] is not None
                else None,
                "evidence_summary": r["evidence_summary"] or "",
                "default_probability": _to_float(r["default_probability"])
                if r["default_probability"] is not None
                else None,
                "risk_tier": r["risk_tier"],
                "risk_label": _risk_label(r["risk_tier"]) if r["risk_tier"] else "Not Assessed",
                "model_name": f"{r['model_name']} {r['model_version']}".strip()
                if r["model_name"]
                else None,
                "decision": {
                    "committee_decision_id": int(r["committee_decision_id"]),
                    "decision_round": int(r["decision_round"]),
                    "outcome": r["outcome"],
                    "approved_amount": _to_float(r["approved_amount"])
                    if r["approved_amount"] is not None
                    else None,
                    "approved_term_months": int(r["approved_term_months"])
                    if r["approved_term_months"] is not None
                    else None,
                    "conditions": r["conditions"] or "",
                    "internal_reason": r["internal_reason"] or "",
                    "member_explanation": r["member_explanation"] or "",
                    "recorded_by_name": r["recorded_by_name"] or "Committee",
                    "recorded_at": _iso(r["recorded_at"]),
                    "votes": votes,
                }
                if r["committee_decision_id"]
                else None,
            }
        )

    awaiting_count = sum(1 for i in items if i["app_status"] == "AWAITING_COMMITTEE")
    return {"items": items, "awaiting_count": awaiting_count}


# ---------- ML Risk Assessments (Staff-Only Oversight) ----------
@router.get("/loans/risk-assessments")
def list_risk_assessments(
    tier: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user, db)

    clauses = ["1=1"]
    params: dict = {}
    if tier and tier.upper() not in {"ALL", "ALL TIERS"}:
        clauses.append("ra.risk_tier = :tier")
        params["tier"] = tier.upper()

    if search and search.strip():
        clauses.append(
            "(la.application_number LIKE :q OR m.member_number LIKE :q OR m.first_name LIKE :q OR m.last_name LIKE :q)"
        )
        params["q"] = f"%{search.strip()}%"

    rows = (
        db.execute(
            text(
                f"""
            SELECT
                ra.risk_assessment_id,
                ra.loan_application_id,
                ra.assessment_status,
                ra.default_probability,
                ra.risk_tier,
                ra.assessed_at,
                la.application_number,
                m.member_number,
                m.first_name,
                m.middle_name,
                m.last_name,
                mm.model_name,
                mm.model_version,
                rf.display_label AS top_driver
            FROM risk_assessments ra
            JOIN loan_applications la ON la.loan_application_id = ra.loan_application_id
            JOIN members m ON m.member_id = la.member_id
            LEFT JOIN ml_models mm ON mm.ml_model_id = ra.ml_model_id
            LEFT JOIN risk_assessment_factors rf
              ON rf.risk_assessment_id = ra.risk_assessment_id
             AND rf.rank_order = 1
            WHERE {' AND '.join(clauses)}
            ORDER BY ra.assessed_at DESC, ra.risk_assessment_id DESC
            LIMIT 200
            """
            ),
            params,
        )
        .mappings()
        .all()
    )

    items = [
        {
            "risk_assessment_id": int(r["risk_assessment_id"]),
            "loan_application_id": int(r["loan_application_id"]),
            "application_number": r["application_number"],
            "member_number": r["member_number"],
            "member_name": _full_name(r["first_name"], r["middle_name"], r["last_name"]),
            "assessment_status": r["assessment_status"],
            "default_probability": _to_float(r["default_probability"])
            if r["default_probability"] is not None
            else None,
            "risk_tier": r["risk_tier"],
            "risk_label": _risk_label(r["risk_tier"]),
            "top_driver": r["top_driver"] or "—",
            "model_name": f"{r['model_name']} {r['model_version']}".strip()
            if r["model_name"]
            else "Utimo Risk Model",
            "assessed_at": _iso(r["assessed_at"]),
        }
        for r in rows
    ]

    total = len(items)
    low = sum(1 for i in items if i["risk_tier"] == "LOW")
    med = sum(1 for i in items if i["risk_tier"] == "MEDIUM")
    high = sum(1 for i in items if i["risk_tier"] == "HIGH")

    return {
        "summary": {
            "total": total,
            "low_count": low,
            "medium_count": med,
            "high_count": high,
            "low_pct": round((low / total) * 100) if total else 0,
            "medium_pct": round((med / total) * 100) if total else 0,
            "high_pct": round((high / total) * 100) if total else 0,
        },
        "items": items,
    }


# ---------- Active Loans Book (Read-Only Oversight) ----------
@router.get("/loans/active")
def list_active_loans(
    loan_product_id: Optional[int] = Query(None),
    search: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user, db)

    clauses = ["l.status IN ('APPROVED', 'ACTIVE', 'IN_ARREARS', 'DEFAULTED')"]
    params: dict = {}
    if loan_product_id:
        clauses.append("lp.loan_product_id = :pid")
        params["pid"] = loan_product_id

    if search and search.strip():
        clauses.append(
            "(l.loan_number LIKE :q OR m.member_number LIKE :q OR m.first_name LIKE :q OR m.last_name LIKE :q)"
        )
        params["q"] = f"%{search.strip()}%"

    rows = (
        db.execute(
            text(
                f"""
            SELECT
                l.loan_id,
                l.loan_number,
                l.principal_approved,
                l.annual_interest_rate_snapshot,
                l.term_months,
                l.repayment_frequency,
                l.status,
                l.approved_at,
                l.first_due_date,
                m.member_number,
                m.first_name,
                m.middle_name,
                m.last_name,
                lp.loan_product_id,
                lp.product_name,
                COALESCE(rt.principal_repaid, 0) AS principal_repaid,
                COALESCE(rt.interest_repaid, 0) AS interest_repaid,
                (
                    SELECT MIN(li.due_date)
                    FROM loan_installments li
                    WHERE li.loan_id = l.loan_id
                      AND li.status IN ('SCHEDULED', 'PARTIALLY_PAID', 'OVERDUE')
                ) AS next_due_date,
                (
                    SELECT COALESCE(li.principal_due + li.interest_due + li.fees_due, 0)
                    FROM loan_installments li
                    WHERE li.loan_id = l.loan_id
                      AND li.status IN ('SCHEDULED', 'PARTIALLY_PAID', 'OVERDUE')
                    ORDER BY li.due_date ASC
                    LIMIT 1
                ) AS next_installment_amount
            FROM loans l
            JOIN members m ON m.member_id = l.member_id
            JOIN loan_product_versions lpv ON lpv.loan_product_version_id = l.loan_product_version_id
            JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
            LEFT JOIN v_loan_repayment_totals rt ON rt.loan_id = l.loan_id
            WHERE {' AND '.join(clauses)}
            ORDER BY l.approved_at DESC, l.loan_id DESC
            """
            ),
            params,
        )
        .mappings()
        .all()
    )

    items = []
    total_outstanding = 0.0
    performing_count = 0
    for r in rows:
        principal = _to_float(r["principal_approved"])
        repaid = _to_float(r["principal_repaid"])
        outstanding = max(0.0, principal - repaid)
        total_outstanding += outstanding
        is_performing = r["status"] in {"APPROVED", "ACTIVE"}
        if is_performing:
            performing_count += 1
        items.append(
            {
                "loan_id": int(r["loan_id"]),
                "loan_number": r["loan_number"],
                "member_number": r["member_number"],
                "member_name": _full_name(r["first_name"], r["middle_name"], r["last_name"]),
                "loan_product_id": int(r["loan_product_id"]),
                "product_name": r["product_name"],
                "principal_approved": principal,
                "principal_repaid": repaid,
                "outstanding_balance": outstanding,
                "next_installment_amount": _to_float(r["next_installment_amount"]),
                "next_due_date": _iso(r["next_due_date"] or r["first_due_date"]),
                "repayment_frequency": r["repayment_frequency"],
                "status": r["status"],
                "display_status": "Performing" if is_performing else r["status"].replace("_", " ").title(),
            }
        )

    due_this_month_row = (
        db.execute(
            text(
                """
            SELECT COALESCE(SUM(li.principal_due + li.interest_due + li.fees_due), 0) AS due_total
            FROM loan_installments li
            JOIN loans l ON l.loan_id = li.loan_id
            WHERE l.status IN ('APPROVED', 'ACTIVE', 'IN_ARREARS', 'DEFAULTED')
              AND li.status IN ('SCHEDULED', 'PARTIALLY_PAID', 'OVERDUE')
              AND YEAR(li.due_date) = YEAR(CURDATE())
              AND MONTH(li.due_date) = MONTH(CURDATE())
            """
            )
        )
        .mappings()
        .first()
    )

    total_count = len(items)
    return {
        "summary": {
            "active_count": total_count,
            "outstanding_balance": round(total_outstanding, 2),
            "performing_pct": round((performing_count / total_count) * 100, 2) if total_count else 0.0,
            "due_this_month": _to_float(due_this_month_row["due_total"]) if due_this_month_row else 0.0,
        },
        "items": items,
    }


# ---------- Overdue & Defaulted Loans (Monitor + Send Reminder) ----------
@router.get("/loans/overdue")
def list_overdue_loans(
    search: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user, db)

    clauses = [
        """(
            l.status IN ('IN_ARREARS', 'DEFAULTED')
            OR EXISTS (
                SELECT 1 FROM loan_installments li2
                WHERE li2.loan_id = l.loan_id
                  AND li2.status IN ('OVERDUE', 'PARTIALLY_PAID', 'SCHEDULED')
                  AND li2.due_date < CURDATE()
            )
        )"""
    ]
    params: dict = {}
    if search and search.strip():
        clauses.append(
            "(l.loan_number LIKE :q OR m.member_number LIKE :q OR m.first_name LIKE :q OR m.last_name LIKE :q)"
        )
        params["q"] = f"%{search.strip()}%"

    rows = (
        db.execute(
            text(
                f"""
            SELECT
                l.loan_id,
                l.loan_number,
                l.principal_approved,
                l.status,
                m.member_id,
                m.member_number,
                m.first_name,
                m.middle_name,
                m.last_name,
                m.phone_e164,
                u.display_name AS officer_name,
                COALESCE(rt.principal_repaid, 0) AS principal_repaid,
                (
                    SELECT COALESCE(SUM(li.principal_due + li.interest_due + li.fees_due), 0)
                    FROM loan_installments li
                    WHERE li.loan_id = l.loan_id
                      AND li.status IN ('OVERDUE', 'PARTIALLY_PAID', 'SCHEDULED')
                      AND li.due_date < CURDATE()
                ) AS arrears_amount,
                (
                    SELECT COALESCE(DATEDIFF(CURDATE(), MIN(li.due_date)), 0)
                    FROM loan_installments li
                    WHERE li.loan_id = l.loan_id
                      AND li.status IN ('OVERDUE', 'PARTIALLY_PAID', 'SCHEDULED')
                      AND li.due_date < CURDATE()
                ) AS days_past_due
            FROM loans l
            JOIN members m ON m.member_id = l.member_id
            JOIN loan_applications la ON la.loan_application_id = l.loan_application_id
            LEFT JOIN users u ON u.user_id = la.assigned_officer_user_id
            LEFT JOIN v_loan_repayment_totals rt ON rt.loan_id = l.loan_id
            WHERE {' AND '.join(clauses)}
            ORDER BY days_past_due DESC, arrears_amount DESC
            """
            ),
            params,
        )
        .mappings()
        .all()
    )

    items = []
    total_arrears = 0.0
    for r in rows:
        arrears = _to_float(r["arrears_amount"])
        if arrears <= 0:
            arrears = max(0.0, _to_float(r["principal_approved"]) - _to_float(r["principal_repaid"]))
        total_arrears += arrears
        items.append(
            {
                "loan_id": int(r["loan_id"]),
                "loan_number": r["loan_number"],
                "member_number": r["member_number"],
                "member_name": _full_name(r["first_name"], r["middle_name"], r["last_name"]),
                "phone_e164": r["phone_e164"],
                "arrears_amount": round(arrears, 2),
                "days_past_due": max(0, int(r["days_past_due"] or 0)),
                "status": r["status"],
                "officer_name": r["officer_name"] or "Unassigned",
            }
        )

    return {
        "summary": {
            "count": len(items),
            "total_arrears": round(total_arrears, 2),
        },
        "items": items,
    }


@router.post("/loans/{loan_id}/remind")
def send_overdue_reminder(
    loan_id: int,
    payload: OverdueReminderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user, db)

    row = (
        db.execute(
            text(
                """
            SELECT l.loan_id, l.loan_number, l.member_id,
                   la.assigned_officer_user_id,
                   mu.user_id AS member_user_id
            FROM loans l
            JOIN loan_applications la ON la.loan_application_id = l.loan_application_id
            LEFT JOIN users mu ON mu.member_id = l.member_id AND mu.user_type = 'MEMBER'
            WHERE l.loan_id = :lid
            """
            ),
            {"lid": loan_id},
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Loan not found.")

    note_text = (
        payload.note.strip()
        if payload.note and payload.note.strip()
        else f"Friendly reminder: loan {row['loan_number']} has an overdue installment. Please arrange repayment or contact the SACCO office."
    )

    if row["member_user_id"]:
        db.execute(
            text(
                """
                INSERT INTO notifications (
                    user_id, event_code, notification_type, title, message, target_path, entity_type, entity_id
                ) VALUES (
                    :uid, 'LOAN_REPAYMENT_REMINDER', 'WARNING', :title, :msg, '/member/loans', 'loans', :lid
                )
                """
            ),
            {
                "uid": int(row["member_user_id"]),
                "title": f"Repayment Reminder: {row['loan_number']}"[:180],
                "msg": note_text[:1000],
                "lid": loan_id,
            },
        )

    if row["assigned_officer_user_id"]:
        db.execute(
            text(
                """
                INSERT INTO notifications (
                    user_id, event_code, notification_type, title, message, target_path, entity_type, entity_id
                ) VALUES (
                    :uid, 'OVERDUE_FOLLOWUP_REQUESTED', 'INFO', :title, :msg, '/officer/loans', 'loans', :lid
                )
                """
            ),
            {
                "uid": int(row["assigned_officer_user_id"]),
                "title": f"Arrears Follow-up: {row['loan_number']}"[:180],
                "msg": f"{current_user.display_name} sent a repayment reminder for {row['loan_number']}."[:1000],
                "lid": loan_id,
            },
        )

    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id, reason
            ) VALUES (
                :uid, 'LOAN_OVERDUE_REMINDER_SENT', 'loans', :lid, :reason
            )
            """
        ),
        {
            "uid": current_user.user_id,
            "lid": loan_id,
            "reason": note_text[:1000],
        },
    )

    db.commit()
    return {"ok": True, "loan_id": loan_id, "member_notified": bool(row["member_user_id"])}


# ---------- Repayments Log (Monitor; Posting reuses POST /api/finance/repayments) ----------
@router.get("/loans/repayments")
def list_loan_repayments(
    search: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user, db)

    clauses = ["ft.transaction_type = 'LOAN_REPAYMENT'"]
    params: dict = {}
    if search and search.strip():
        clauses.append(
            "(ft.transaction_number LIKE :q OR l.loan_number LIKE :q OR m.member_number LIKE :q OR m.first_name LIKE :q OR m.last_name LIKE :q)"
        )
        params["q"] = f"%{search.strip()}%"

    rows = (
        db.execute(
            text(
                f"""
            SELECT
                lr.loan_repayment_id,
                ft.financial_transaction_id,
                ft.transaction_number,
                ft.transaction_date,
                ft.amount,
                ft.channel,
                ft.external_reference,
                ft.status,
                l.loan_number,
                m.member_number,
                m.first_name,
                m.middle_name,
                m.last_name,
                u.display_name AS posted_by_name
            FROM loan_repayments lr
            JOIN financial_transactions ft ON ft.financial_transaction_id = lr.financial_transaction_id
            LEFT JOIN loans l ON l.loan_id = ft.loan_id
            LEFT JOIN members m ON m.member_id = ft.member_id
            LEFT JOIN users u ON u.user_id = lr.received_by_user_id
            WHERE {' AND '.join(clauses)}
            ORDER BY ft.transaction_date DESC, lr.loan_repayment_id DESC
            LIMIT 200
            """
            ),
            params,
        )
        .mappings()
        .all()
    )

    return {
        "items": [
            {
                "loan_repayment_id": int(r["loan_repayment_id"]),
                "transaction_number": r["transaction_number"],
                "transaction_date": _iso(r["transaction_date"]),
                "loan_number": r["loan_number"] or "—",
                "member_number": r["member_number"] or "",
                "member_name": _full_name(r["first_name"], r["middle_name"], r["last_name"]) or "—",
                "channel": (r["channel"] or "").replace("_", " ").title(),
                "external_reference": r["external_reference"] or "",
                "amount": _to_float(r["amount"]),
                "status": r["status"],
                "posted_by_name": r["posted_by_name"] or "System",
            }
            for r in rows
        ]
    }
