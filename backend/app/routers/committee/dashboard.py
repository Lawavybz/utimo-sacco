from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User

from .common import _full_name, _iso, _require_committee, _to_float

router = APIRouter()

# ---------- Dashboard & Sidebar Counts ----------
@router.get("/dashboard")
def get_committee_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_committee(current_user, db)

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

    ready_count = by_status.get("AWAITING_COMMITTEE", 0)
    returned_count = by_status.get("RETURNED_FOR_APPRAISAL", 0)
    decided_count = (
        by_status.get("APPROVED", 0)
        + by_status.get("ADJUSTED", 0)
        + by_status.get("DECLINED", 0)
    )

    high_risk_waiting = (
        db.execute(
            text(
                """
                SELECT COUNT(*)
                FROM loan_applications la
                JOIN risk_assessments ra ON ra.risk_assessment_id = (
                    SELECT ra2.risk_assessment_id
                    FROM risk_assessments ra2
                    WHERE ra2.loan_application_id = la.loan_application_id
                    ORDER BY ra2.assessed_at DESC, ra2.risk_assessment_id DESC
                    LIMIT 1
                )
                WHERE la.status = 'AWAITING_COMMITTEE'
                  AND ra.risk_tier = 'HIGH'
                """
            )
        ).scalar()
        or 0
    )

    unread_notifications = (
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

    ready_cases = (
        db.execute(
            text(
                """
                SELECT
                    la.loan_application_id,
                    la.application_number,
                    la.requested_amount,
                    la.requested_term_months,
                    la.status,
                    la.updated_at,
                    m.member_number,
                    m.first_name,
                    m.middle_name,
                    m.last_name,
                    lp.product_name,
                    ap.recommendation,
                    ap.recommended_amount,
                    u_off.display_name AS officer_name,
                    ra.risk_tier,
                    ra.default_probability
                FROM loan_applications la
                JOIN members m ON m.member_id = la.member_id
                JOIN loan_product_versions lpv ON lpv.loan_product_version_id = la.loan_product_version_id
                JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
                LEFT JOIN loan_appraisals ap ON ap.loan_appraisal_id = (
                    SELECT ap2.loan_appraisal_id
                    FROM loan_appraisals ap2
                    WHERE ap2.loan_application_id = la.loan_application_id
                    ORDER BY ap2.version_number DESC
                    LIMIT 1
                )
                LEFT JOIN users u_off ON u_off.user_id = ap.officer_user_id
                LEFT JOIN risk_assessments ra ON ra.risk_assessment_id = (
                    SELECT ra2.risk_assessment_id
                    FROM risk_assessments ra2
                    WHERE ra2.loan_application_id = la.loan_application_id
                    ORDER BY ra2.assessed_at DESC, ra2.risk_assessment_id DESC
                    LIMIT 1
                )
                WHERE la.status = 'AWAITING_COMMITTEE'
                ORDER BY la.updated_at DESC
                LIMIT 8
                """
            )
        )
        .mappings()
        .all()
    )

    recent_decisions = (
        db.execute(
            text(
                """
                SELECT
                    cd.committee_decision_id,
                    cd.outcome,
                    cd.approved_amount,
                    cd.approved_term_months,
                    cd.decision_round,
                    cd.recorded_at,
                    la.application_number,
                    m.member_number,
                    m.first_name,
                    m.middle_name,
                    m.last_name,
                    lp.product_name,
                    u.display_name AS recorded_by_name
                FROM committee_decisions cd
                JOIN loan_applications la ON la.loan_application_id = cd.loan_application_id
                JOIN members m ON m.member_id = la.member_id
                JOIN loan_product_versions lpv ON lpv.loan_product_version_id = la.loan_product_version_id
                JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
                LEFT JOIN users u ON u.user_id = cd.recorded_by_user_id
                ORDER BY cd.recorded_at DESC
                LIMIT 6
                """
            )
        )
        .mappings()
        .all()
    )

    return {
        "counts": {
            "ready": int(ready_count),
            "returned": int(returned_count),
            "decided": int(decided_count),
            "high_risk_waiting": int(high_risk_waiting),
            "unread_notifications": int(unread_notifications),
            "by_status": by_status,
        },
        "ready_cases": [
            {
                "loan_application_id": r["loan_application_id"],
                "application_number": r["application_number"],
                "member_number": r["member_number"],
                "member_name": _full_name(
                    r["first_name"], r["middle_name"], r["last_name"]
                ),
                "product_name": r["product_name"],
                "requested_amount": _to_float(r["requested_amount"]),
                "requested_term_months": r["requested_term_months"],
                "recommendation": r["recommendation"],
                "recommended_amount": _to_float(r["recommended_amount"])
                if r["recommended_amount"] is not None
                else None,
                "officer_name": r["officer_name"],
                "risk_tier": r["risk_tier"],
                "default_probability": _to_float(r["default_probability"])
                if r["default_probability"] is not None
                else None,
                "status": r["status"],
                "updated_at": _iso(r["updated_at"]),
            }
            for r in ready_cases
        ],
        "recent_decisions": [
            {
                "committee_decision_id": r["committee_decision_id"],
                "application_number": r["application_number"],
                "member_number": r["member_number"],
                "member_name": _full_name(
                    r["first_name"], r["middle_name"], r["last_name"]
                ),
                "product_name": r["product_name"],
                "outcome": r["outcome"],
                "approved_amount": _to_float(r["approved_amount"])
                if r["approved_amount"] is not None
                else None,
                "approved_term_months": r["approved_term_months"],
                "decision_round": r["decision_round"],
                "recorded_by_name": r["recorded_by_name"],
                "recorded_at": _iso(r["recorded_at"]),
            }
            for r in recent_decisions
        ],
    }


# ---------- Committee Queue ----------
@router.get("/queue")
def list_committee_queue(
    mode: str = Query(default="ready"),
    q: str = Query(default="", max_length=100),
    risk: str = Query(default="ALL"),
    limit: int = Query(default=100, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_committee(current_user, db)

    m = (mode or "ready").strip().lower()
    clauses = ["la.status <> 'DRAFT'"]
    params: dict = {"limit": limit}

    if m == "ready":
        clauses.append("la.status = 'AWAITING_COMMITTEE'")
    elif m == "returned":
        clauses.append("la.status = 'RETURNED_FOR_APPRAISAL'")
    elif m == "decided":
        clauses.append("la.status IN ('APPROVED', 'ADJUSTED', 'DECLINED')")

    if q and q.strip():
        clauses.append(
            "(la.application_number LIKE :q OR mem.member_number LIKE :q OR mem.first_name LIKE :q OR mem.last_name LIKE :q)"
        )
        params["q"] = f"%{q.strip()}%"

    if risk and risk.upper() != "ALL":
        clauses.append("ra.risk_tier = :risk_tier")
        params["risk_tier"] = risk.strip().upper()

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    la.loan_application_id,
                    la.application_number,
                    la.requested_amount,
                    la.requested_term_months,
                    la.purpose_code,
                    la.status,
                    la.submitted_at,
                    la.updated_at,
                    mem.member_id,
                    mem.member_number,
                    mem.first_name,
                    mem.middle_name,
                    mem.last_name,
                    lp.product_name,
                    lp.product_code,
                    ap.loan_appraisal_id,
                    ap.version_number AS appraisal_version,
                    ap.recommendation,
                    ap.recommended_amount,
                    ap.recommended_term_months,
                    ap.submitted_at AS appraisal_submitted_at,
                    u_off.display_name AS officer_name,
                    ra.risk_tier,
                    ra.default_probability,
                    ra.assessment_status,
                    cd.outcome AS latest_outcome,
                    cd.approved_amount AS latest_approved_amount,
                    cd.recorded_at AS latest_decided_at
                FROM loan_applications la
                JOIN members mem ON mem.member_id = la.member_id
                JOIN loan_product_versions lpv ON lpv.loan_product_version_id = la.loan_product_version_id
                JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
                LEFT JOIN loan_appraisals ap ON ap.loan_appraisal_id = (
                    SELECT ap2.loan_appraisal_id
                    FROM loan_appraisals ap2
                    WHERE ap2.loan_application_id = la.loan_application_id
                    ORDER BY ap2.version_number DESC
                    LIMIT 1
                )
                LEFT JOIN users u_off ON u_off.user_id = ap.officer_user_id
                LEFT JOIN risk_assessments ra ON ra.risk_assessment_id = (
                    SELECT ra2.risk_assessment_id
                    FROM risk_assessments ra2
                    WHERE ra2.loan_application_id = la.loan_application_id
                    ORDER BY ra2.assessed_at DESC, ra2.risk_assessment_id DESC
                    LIMIT 1
                )
                LEFT JOIN committee_decisions cd ON cd.committee_decision_id = (
                    SELECT cd2.committee_decision_id
                    FROM committee_decisions cd2
                    WHERE cd2.loan_application_id = la.loan_application_id
                    ORDER BY cd2.decision_round DESC
                    LIMIT 1
                )
                WHERE {" AND ".join(clauses)}
                ORDER BY la.updated_at DESC
                LIMIT :limit
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    return {
        "mode": m,
        "items": [
            {
                "loan_application_id": r["loan_application_id"],
                "application_number": r["application_number"],
                "member_id": r["member_id"],
                "member_number": r["member_number"],
                "member_name": _full_name(
                    r["first_name"], r["middle_name"], r["last_name"]
                ),
                "product_name": r["product_name"],
                "product_code": r["product_code"],
                "requested_amount": _to_float(r["requested_amount"]),
                "requested_term_months": r["requested_term_months"],
                "purpose_code": r["purpose_code"],
                "status": r["status"],
                "appraisal_version": r["appraisal_version"],
                "recommendation": r["recommendation"],
                "recommended_amount": _to_float(r["recommended_amount"])
                if r["recommended_amount"] is not None
                else None,
                "recommended_term_months": r["recommended_term_months"],
                "appraisal_submitted_at": _iso(r["appraisal_submitted_at"]),
                "officer_name": r["officer_name"],
                "risk_tier": r["risk_tier"],
                "default_probability": _to_float(r["default_probability"])
                if r["default_probability"] is not None
                else None,
                "assessment_status": r["assessment_status"],
                "latest_outcome": r["latest_outcome"],
                "latest_approved_amount": _to_float(r["latest_approved_amount"])
                if r["latest_approved_amount"] is not None
                else None,
                "latest_decided_at": _iso(r["latest_decided_at"]),
                "submitted_at": _iso(r["submitted_at"]),
                "updated_at": _iso(r["updated_at"]),
            }
            for r in rows
        ],
    }


