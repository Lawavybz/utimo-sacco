from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User

from .common import (
    QUEUE_ACTIVE_STATUSES,
    _full_name,
    _iso,
    _require_officer,
    _to_float,
)

router = APIRouter()

# ---------- Dashboard & Sidebar Counts ----------
@router.get("/dashboard")
def get_officer_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)

    status_counts_rows = (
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
    counts_by_status = {r["status"]: int(r["cnt"]) for r in status_counts_rows}

    queue_count = sum(counts_by_status.get(s, 0) for s in QUEUE_ACTIVE_STATUSES)
    awaiting_committee = counts_by_status.get("AWAITING_COMMITTEE", 0)
    more_info_count = counts_by_status.get("MORE_INFO_NEEDED", 0)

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

    active_loans_count = (
        db.execute(
            text(
                "SELECT COUNT(*) FROM loans WHERE status IN ('ACTIVE','IN_ARREARS','DEFAULTED')"
            )
        ).scalar()
        or 0
    )

    arrears_count = (
        db.execute(
            text(
                "SELECT COUNT(*) FROM loans WHERE status IN ('IN_ARREARS','DEFAULTED')"
            )
        ).scalar()
        or 0
    )

    risk_alerts_count = (
        db.execute(
            text(
                """
            SELECT COUNT(*)
            FROM risk_assessments
            WHERE assessment_status IN ('FAILED','UNAVAILABLE','STALE','INCOMPLETE')
            """
            )
        ).scalar()
        or 0
    )

    recent_apps = (
        db.execute(
            text(
                """
            SELECT
                la.loan_application_id,
                la.application_number,
                la.requested_amount,
                la.status,
                la.updated_at,
                m.member_number,
                m.first_name,
                m.middle_name,
                m.last_name,
                lp.product_name
            FROM loan_applications la
            JOIN members m ON m.member_id = la.member_id
            JOIN loan_product_versions lpv ON lpv.loan_product_version_id = la.loan_product_version_id
            JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
            WHERE la.status <> 'DRAFT'
            ORDER BY la.updated_at DESC
            LIMIT 8
            """
            )
        )
        .mappings()
        .all()
    )

    return {
        "counts": {
            "queue": int(queue_count),
            "more_info_needed": int(more_info_count),
            "awaiting_committee": int(awaiting_committee),
            "active_loans": int(active_loans_count),
            "arrears": int(arrears_count),
            "risk_alerts": int(risk_alerts_count),
            "unread_notifications": int(unread_notifications),
            "by_status": counts_by_status,
        },
        "recent_applications": [
            {
                "loan_application_id": r["loan_application_id"],
                "application_number": r["application_number"],
                "member_number": r["member_number"],
                "member_name": _full_name(
                    r["first_name"], r["middle_name"], r["last_name"]
                ),
                "product_name": r["product_name"],
                "requested_amount": _to_float(r["requested_amount"]),
                "status": r["status"],
                "updated_at": _iso(r["updated_at"]),
            }
            for r in recent_apps
        ],
    }


# ---------- Queue ----------
@router.get("/queue")
def list_application_queue(
    status_filter: Optional[str] = Query(None, alias="status"),
    q: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)

    clauses = ["la.status <> 'DRAFT'"]
    params = {"limit": limit}

    if status_filter and status_filter.upper() != "ALL":
        sf = status_filter.strip().upper()
        if sf == "ACTIVE_QUEUE":
            clauses.append(
                "la.status IN ('SUBMITTED','PENDING_REVIEW','UNDER_REVIEW','MORE_INFO_NEEDED','APPRAISAL_DRAFT','RETURNED_FOR_APPRAISAL')"
            )
        else:
            clauses.append("la.status = :status_filter")
            params["status_filter"] = sf

    if q and q.strip():
        clauses.append(
            "(la.application_number LIKE :q OR m.member_number LIKE :q OR m.first_name LIKE :q OR m.last_name LIKE :q)"
        )
        params["q"] = f"%{q.strip()}%"

    where_sql = " AND ".join(clauses)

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
                m.member_id,
                m.member_number,
                m.first_name,
                m.middle_name,
                m.last_name,
                lp.product_name,
                lp.product_code,
                u_off.display_name AS assigned_officer_name,
                ra.risk_tier,
                ra.default_probability,
                ra.assessment_status
            FROM loan_applications la
            JOIN members m ON m.member_id = la.member_id
            JOIN loan_product_versions lpv ON lpv.loan_product_version_id = la.loan_product_version_id
            JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
            LEFT JOIN users u_off ON u_off.user_id = la.assigned_officer_user_id
            LEFT JOIN risk_assessments ra ON ra.risk_assessment_id = (
                SELECT ra2.risk_assessment_id
                FROM risk_assessments ra2
                WHERE ra2.loan_application_id = la.loan_application_id
                ORDER BY ra2.assessed_at DESC, ra2.risk_assessment_id DESC
                LIMIT 1
            )
            WHERE {where_sql}
            ORDER BY COALESCE(la.submitted_at, la.created_at) DESC
            LIMIT :limit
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
                "assigned_officer_name": r["assigned_officer_name"],
                "submitted_at": _iso(r["submitted_at"]),
                "updated_at": _iso(r["updated_at"]),
                "risk_tier": r["risk_tier"],
                "default_probability": _to_float(r["default_probability"])
                if r["default_probability"] is not None
                else None,
                "assessment_status": r["assessment_status"],
            }
            for r in rows
        ]
    }


