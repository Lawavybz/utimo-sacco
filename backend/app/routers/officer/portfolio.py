from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User

from .common import (
    _full_name,
    _iso,
    _require_officer,
    _to_float,
)

router = APIRouter()

# ---------- Active Loans Portfolio ----------
@router.get("/active-loans")
def list_officer_active_loans(
    status_filter: Optional[str] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)

    clauses = ["1=1"]
    params = {}
    if status_filter and status_filter.upper() != "ALL":
        clauses.append("l.status = :st")
        params["st"] = status_filter.strip().upper()

    rows = (
        db.execute(
            text(
                f"""
            SELECT
                l.loan_id,
                l.loan_number,
                l.principal_approved,
                l.term_months,
                l.repayment_frequency,
                l.status,
                l.approved_at,
                l.first_due_date,
                m.member_number,
                m.first_name,
                m.middle_name,
                m.last_name,
                lp.product_name,
                COALESCE(rt.principal_repaid, 0) AS principal_repaid,
                COALESCE(rt.interest_repaid, 0) AS interest_repaid,
                COALESCE(rt.fees_repaid, 0) AS fees_repaid
            FROM loans l
            JOIN members m ON m.member_id = l.member_id
            JOIN loan_product_versions lpv ON lpv.loan_product_version_id = l.loan_product_version_id
            JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
            LEFT JOIN v_loan_repayment_totals rt ON rt.loan_id = l.loan_id
            WHERE {" AND ".join(clauses)}
            ORDER BY l.approved_at DESC, l.loan_id DESC
            LIMIT 100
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
                "loan_id": r["loan_id"],
                "loan_number": r["loan_number"],
                "member_number": r["member_number"],
                "member_name": _full_name(
                    r["first_name"], r["middle_name"], r["last_name"]
                ),
                "product_name": r["product_name"],
                "principal_approved": _to_float(r["principal_approved"]),
                "principal_repaid": _to_float(r["principal_repaid"]),
                "outstanding_principal": max(
                    0.0,
                    _to_float(r["principal_approved"])
                    - _to_float(r["principal_repaid"]),
                ),
                "term_months": r["term_months"],
                "repayment_frequency": r["repayment_frequency"],
                "status": r["status"],
                "approved_at": _iso(r["approved_at"]),
                "first_due_date": _iso(r["first_due_date"]),
            }
            for r in rows
        ]
    }



# ---------- Reports Summary ----------
@router.get("/reports")
def get_officer_reports(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)

    by_status = (
        db.execute(
            text(
                """
            SELECT status, COUNT(*) AS count, COALESCE(SUM(requested_amount), 0) AS total_amount
            FROM loan_applications
            WHERE status <> 'DRAFT'
            GROUP BY status
            ORDER BY count DESC
            """
            )
        )
        .mappings()
        .all()
    )

    by_status_map = {r["status"]: int(r["count"]) for r in by_status}
    total_apps = sum(by_status_map.values())

    by_risk = (
        db.execute(
            text(
                """
            SELECT risk_tier, COUNT(*) AS count
            FROM risk_assessments
            GROUP BY risk_tier
            ORDER BY count DESC
            """
            )
        )
        .mappings()
        .all()
    )

    risk_meta = (
        db.execute(
            text(
                """
            SELECT
                COUNT(*) AS total_runs,
                SUM(CASE WHEN ra.assessment_status = 'STALE' THEN 1 ELSE 0 END) AS stale_count,
                SUM(CASE WHEN ra.assessment_status IN ('FAILED', 'UNAVAILABLE') THEN 1 ELSE 0 END) AS failed_count,
                (
                    SELECT COALESCE(mm.model_version, mm.model_name)
                    FROM risk_assessments ra2
                    LEFT JOIN ml_models mm ON mm.ml_model_id = ra2.ml_model_id
                    ORDER BY ra2.assessed_at DESC, ra2.risk_assessment_id DESC
                    LIMIT 1
                ) AS latest_model_version,
                (
                    SELECT ra3.assessed_at
                    FROM risk_assessments ra3
                    ORDER BY ra3.assessed_at DESC, ra3.risk_assessment_id DESC
                    LIMIT 1
                ) AS latest_assessed_at
            FROM risk_assessments ra
            """
            )
        )
        .mappings()
        .first()
    )

    portfolio = (
        db.execute(
            text(
                """
            SELECT
                COUNT(*) AS loan_count,
                COALESCE(SUM(l.principal_approved), 0) AS total_disbursed,
                COALESCE(SUM(
                    CASE
                        WHEN l.status IN ('ACTIVE', 'IN_ARREARS', 'DEFAULTED')
                        THEN GREATEST(0, l.principal_approved - COALESCE(rt.principal_repaid, 0))
                        ELSE 0
                    END
                ), 0) AS active_exposure,
                SUM(CASE WHEN l.status IN ('IN_ARREARS', 'DEFAULTED') THEN 1 ELSE 0 END) AS arrears_count
            FROM loans l
            LEFT JOIN v_loan_repayment_totals rt ON rt.loan_id = l.loan_id
            WHERE l.status IN ('ACTIVE','IN_ARREARS','DEFAULTED','PAID_OFF')
            """
            )
        )
        .mappings()
        .first()
    )

    approved = by_status_map.get("APPROVED", 0)
    adjusted = by_status_map.get("ADJUSTED", 0)
    declined = by_status_map.get("DECLINED", 0)

    return {
        "generated_by": current_user.display_name,
        "pipeline": {
            "total": total_apps,
            "by_status": by_status_map,
        },
        "outcomes": {
            "total": approved + adjusted + declined,
            "approved": approved,
            "adjusted": adjusted,
            "declined": declined,
        },
        "risk_summary": {
            "total_runs": int(risk_meta["total_runs"] or 0),
            "stale_count": int(risk_meta["stale_count"] or 0),
            "failed_count": int(risk_meta["failed_count"] or 0),
            "model_version": risk_meta["latest_model_version"],
            "latest_assessed_at": _iso(risk_meta["latest_assessed_at"]),
        },
        "applications_by_status": [
            {
                "status": r["status"],
                "count": int(r["count"]),
                "total_amount": _to_float(r["total_amount"]),
            }
            for r in by_status
        ],
        "assessments_by_tier": [
            {"risk_tier": r["risk_tier"], "count": int(r["count"])} for r in by_risk
        ],
        "portfolio": {
            "loan_count": int(portfolio["loan_count"] or 0),
            "total_disbursed": _to_float(portfolio["total_disbursed"]),
            "active_exposure": _to_float(portfolio["active_exposure"]),
            "arrears_count": int(portfolio["arrears_count"] or 0),
        },
    }


# ---------- Member Search ----------
@router.get("/members")
def search_officer_members(
    q: str = Query(default="", max_length=100),
    limit: int = Query(default=100, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)
    search_raw = q.strip()
    like_q = f"%{search_raw}%"

    rows = (
        db.execute(
            text(
                """
                SELECT
                    m.member_id,
                    m.member_number,
                    m.first_name,
                    m.middle_name,
                    m.last_name,
                    m.status,
                    m.joined_on,
                    b.branch_name,
                    (
                        SELECT GROUP_CONCAT(DISTINCT v.registration_number ORDER BY v.registration_number SEPARATOR ', ')
                        FROM member_vehicle_roles mvr
                        JOIN vehicles v ON v.vehicle_id = mvr.vehicle_id
                        WHERE mvr.member_id = m.member_id
                          AND (mvr.valid_to IS NULL OR mvr.valid_to >= CURDATE())
                    ) AS vehicle_registration,
                    (
                        SELECT GROUP_CONCAT(DISTINCT r.route_name ORDER BY r.route_name SEPARATOR ', ')
                        FROM member_vehicle_roles mvr
                        JOIN vehicles v ON v.vehicle_id = mvr.vehicle_id
                        JOIN routes r ON r.route_id = v.route_id
                        WHERE mvr.member_id = m.member_id
                          AND (mvr.valid_to IS NULL OR mvr.valid_to >= CURDATE())
                    ) AS route_name,
                    COALESCE((
                        SELECT SUM(bal.current_balance)
                        FROM v_member_account_balances bal
                        JOIN savings_products sp ON sp.savings_product_id = bal.savings_product_id
                        WHERE bal.member_id = m.member_id
                          AND sp.account_type = 'NORMAL_SAVINGS'
                    ), 0) AS savings_balance,
                    COALESCE((
                        SELECT SUM(bal.current_balance)
                        FROM v_member_account_balances bal
                        JOIN savings_products sp ON sp.savings_product_id = bal.savings_product_id
                        WHERE bal.member_id = m.member_id
                          AND sp.account_type = 'SHARE_CAPITAL'
                    ), 0) AS share_capital,
                    COALESCE((
                        SELECT COUNT(*)
                        FROM loans l
                        WHERE l.member_id = m.member_id
                          AND l.status IN ('ACTIVE', 'IN_ARREARS', 'DEFAULTED')
                    ), 0) AS active_loan_count,
                    COALESCE((
                        SELECT SUM(GREATEST(0, l.principal_approved - COALESCE(rt.principal_repaid, 0)))
                        FROM loans l
                        LEFT JOIN v_loan_repayment_totals rt ON rt.loan_id = l.loan_id
                        WHERE l.member_id = m.member_id
                          AND l.status IN ('ACTIVE', 'IN_ARREARS', 'DEFAULTED')
                    ), 0) AS active_loan_balance,
                    COALESCE((
                        SELECT SUM(li.principal_due + li.interest_due + li.fees_due)
                        FROM loan_installments li
                        JOIN loans l ON l.loan_id = li.loan_id
                        WHERE l.member_id = m.member_id
                          AND li.status = 'OVERDUE'
                    ), 0) AS arrears_amount,
                    (
                        SELECT la.application_number
                        FROM loan_applications la
                        WHERE la.member_id = m.member_id
                        ORDER BY COALESCE(la.submitted_at, la.created_at) DESC, la.loan_application_id DESC
                        LIMIT 1
                    ) AS latest_application_number
                FROM members m
                LEFT JOIN branches b ON b.branch_id = m.branch_id
                WHERE m.status = 'ACTIVE'
                  AND (
                    :raw_q = ''
                    OR m.member_number LIKE :like_q
                    OR m.first_name LIKE :like_q
                    OR COALESCE(m.middle_name, '') LIKE :like_q
                    OR m.last_name LIKE :like_q
                    OR CONCAT_WS(' ', m.first_name, m.middle_name, m.last_name) LIKE :like_q
                    OR EXISTS (
                        SELECT 1
                        FROM member_vehicle_roles mvr2
                        JOIN vehicles v2 ON v2.vehicle_id = mvr2.vehicle_id
                        WHERE mvr2.member_id = m.member_id
                          AND v2.registration_number LIKE :like_q
                    )
                  )
                ORDER BY m.first_name ASC, m.last_name ASC
                LIMIT :limit
                """
            ),
            {"raw_q": search_raw, "like_q": like_q, "limit": limit},
        )
        .mappings()
        .all()
    )

    items = []
    for r in rows:
        active_count = int(r["active_loan_count"] or 0)
        active_bal = _to_float(r["active_loan_balance"])
        summary = (
            f"KSh {active_bal:,.0f} ({active_count} active)"
            if active_count > 0
            else "None"
        )
        items.append(
            {
                "member_id": r["member_id"],
                "member_number": r["member_number"],
                "member_name": _full_name(
                    r["first_name"], r["middle_name"], r["last_name"]
                ),
                "branch_name": r["branch_name"],
                "route_name": r["route_name"],
                "vehicle_registration": r["vehicle_registration"],
                "savings_balance": _to_float(r["savings_balance"]),
                "share_capital": _to_float(r["share_capital"]),
                "active_loan_count": active_count,
                "active_loan_balance": active_bal,
                "active_loan_summary": summary,
                "arrears_amount": _to_float(r["arrears_amount"]),
                "latest_application_number": r["latest_application_number"],
            }
        )

    return {"items": items}
