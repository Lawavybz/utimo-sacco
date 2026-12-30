from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User

from .common import _full_name, _iso, _require_committee, _to_float

router = APIRouter()

# ---------- Decision History ----------
@router.get("/decisions")
def list_committee_decisions(
    q: str = Query(default="", max_length=100),
    outcome: str = Query(default="ALL"),
    limit: int = Query(default=100, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_committee(current_user, db)

    clauses = ["1=1"]
    params: dict = {"limit": limit}

    if outcome and outcome.upper() != "ALL":
        clauses.append("cd.outcome = :outcome")
        params["outcome"] = outcome.strip().upper()

    if q and q.strip():
        clauses.append(
            "(la.application_number LIKE :q OR m.member_number LIKE :q OR m.first_name LIKE :q OR m.last_name LIKE :q)"
        )
        params["q"] = f"%{q.strip()}%"

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    cd.committee_decision_id,
                    cd.decision_round,
                    cd.outcome,
                    cd.approved_amount,
                    cd.approved_term_months,
                    cd.conditions,
                    cd.internal_reason,
                    cd.member_explanation,
                    cd.recorded_at,
                    la.application_number,
                    la.requested_amount,
                    m.member_number,
                    m.first_name,
                    m.middle_name,
                    m.last_name,
                    lp.product_name,
                    ra.risk_tier,
                    ra.default_probability,
                    u.display_name AS recorded_by_name
                FROM committee_decisions cd
                JOIN loan_applications la ON la.loan_application_id = cd.loan_application_id
                JOIN members m ON m.member_id = la.member_id
                JOIN loan_product_versions lpv ON lpv.loan_product_version_id = la.loan_product_version_id
                JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
                LEFT JOIN risk_assessments ra ON ra.risk_assessment_id = cd.risk_assessment_id
                LEFT JOIN users u ON u.user_id = cd.recorded_by_user_id
                WHERE {" AND ".join(clauses)}
                ORDER BY cd.recorded_at DESC, cd.committee_decision_id DESC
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
                "committee_decision_id": r["committee_decision_id"],
                "decision_round": r["decision_round"],
                "application_number": r["application_number"],
                "member_number": r["member_number"],
                "member_name": _full_name(
                    r["first_name"], r["middle_name"], r["last_name"]
                ),
                "product_name": r["product_name"],
                "requested_amount": _to_float(r["requested_amount"]),
                "outcome": r["outcome"],
                "approved_amount": _to_float(r["approved_amount"])
                if r["approved_amount"] is not None
                else None,
                "approved_term_months": r["approved_term_months"],
                "conditions": r["conditions"],
                "internal_reason": r["internal_reason"],
                "member_explanation": r["member_explanation"],
                "risk_tier": r["risk_tier"],
                "default_probability": _to_float(r["default_probability"])
                if r["default_probability"] is not None
                else None,
                "recorded_by_name": r["recorded_by_name"],
                "recorded_at": _iso(r["recorded_at"]),
            }
            for r in rows
        ]
    }


# ---------- Reports ----------
@router.get("/reports")
def get_committee_reports(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_committee(current_user, db)

    by_outcome = (
        db.execute(
            text(
                """
                SELECT
                    outcome,
                    COUNT(*) AS count,
                    COALESCE(SUM(approved_amount), 0) AS total_approved
                FROM committee_decisions
                GROUP BY outcome
                ORDER BY count DESC
                """
            )
        )
        .mappings()
        .all()
    )

    by_tier = (
        db.execute(
            text(
                """
                SELECT
                    COALESCE(ra.risk_tier, 'UNCLASSIFIED') AS risk_tier,
                    COUNT(*) AS count
                FROM committee_decisions cd
                LEFT JOIN risk_assessments ra ON ra.risk_assessment_id = cd.risk_assessment_id
                GROUP BY COALESCE(ra.risk_tier, 'UNCLASSIFIED')
                ORDER BY count DESC
                """
            )
        )
        .mappings()
        .all()
    )

    awaiting = (
        db.execute(
            text(
                "SELECT COUNT(*) FROM loan_applications WHERE status = 'AWAITING_COMMITTEE'"
            )
        ).scalar()
        or 0
    )

    outcome_map = {r["outcome"]: int(r["count"]) for r in by_outcome}
    total_approved_value = sum(_to_float(r["total_approved"]) for r in by_outcome)

    return {
        "generated_by": current_user.display_name,
        "awaiting_committee": int(awaiting),
        "total_decisions": sum(outcome_map.values()),
        "approved_count": outcome_map.get("APPROVED", 0),
        "adjusted_count": outcome_map.get("ADJUSTED", 0),
        "declined_count": outcome_map.get("DECLINED", 0),
        "returned_count": outcome_map.get("RETURNED_FOR_CLARIFICATION", 0),
        "total_approved_value": round(total_approved_value, 2),
        "decisions_by_outcome": [
            {
                "outcome": r["outcome"],
                "count": int(r["count"]),
                "total_approved": _to_float(r["total_approved"]),
            }
            for r in by_outcome
        ],
        "decisions_by_risk_tier": [
            {"risk_tier": r["risk_tier"], "count": int(r["count"])} for r in by_tier
        ],
    }


