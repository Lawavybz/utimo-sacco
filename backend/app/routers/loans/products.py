from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User

from .common import _require_member, _to_float

router = APIRouter()

@router.get("/products")
def list_active_loan_products(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    today = date.today()
    rows = (
        db.execute(
            text(
                """
            SELECT
                lp.loan_product_id,
                lp.product_code,
                lp.product_name,
                lp.description,
                v.loan_product_version_id,
                v.version_number,
                v.minimum_amount,
                v.maximum_amount,
                v.maximum_savings_multiplier,
                v.annual_interest_rate,
                v.interest_method,
                v.minimum_term_months,
                v.maximum_term_months,
                v.repayment_frequency,
                v.required_guarantor_count,
                v.guarantor_can_have_active_loan,
                v.processing_fee,
                v.insurance_fee,
                v.eligibility_wait_days,
                v.effective_from,
                v.effective_to
            FROM loan_products lp
            JOIN loan_product_versions v
              ON v.loan_product_id = lp.loan_product_id
            WHERE lp.is_active = TRUE
              AND v.effective_from <= :today
              AND (v.effective_to IS NULL OR v.effective_to >= :today)
            ORDER BY lp.product_name ASC, v.version_number DESC
            """
            ),
            {"today": today},
        )
        .mappings()
        .all()
    )

    # Keep latest effective version per product
    seen: set[int] = set()
    products = []

    member_savings = 0.0
    if current_user.user_type == "MEMBER" and current_user.member_id:
        member_savings = _to_float(
            db.execute(
                text(
                    """
                    SELECT COALESCE(SUM(bal.current_balance), 0)
                    FROM v_member_account_balances bal
                    JOIN savings_products sp
                      ON sp.savings_product_id = bal.savings_product_id
                    WHERE bal.member_id = :member_id
                      AND sp.account_type = 'NORMAL_SAVINGS'
                    """
                ),
                {"member_id": current_user.member_id},
            ).scalar()
        )

    for r in rows:
        pid = r["loan_product_id"]
        if pid in seen:
            continue
        seen.add(pid)

        multiplier = (
            _to_float(r["maximum_savings_multiplier"])
            if r["maximum_savings_multiplier"] is not None
            else None
        )
        max_amt = (
            _to_float(r["maximum_amount"]) if r["maximum_amount"] is not None else None
        )
        est_by_savings = (
            round(member_savings * multiplier, 2) if multiplier is not None else None
        )

        products.append(
            {
                "loan_product_id": pid,
                "loan_product_version_id": r["loan_product_version_id"],
                "product_code": r["product_code"],
                "product_name": r["product_name"],
                "description": r["description"],
                "version_number": r["version_number"],
                "minimum_amount": _to_float(r["minimum_amount"]),
                "maximum_amount": max_amt,
                "maximum_savings_multiplier": multiplier,
                "estimated_limit_from_savings": est_by_savings,
                "annual_interest_rate": _to_float(r["annual_interest_rate"]),
                "interest_method": r["interest_method"],
                "minimum_term_months": r["minimum_term_months"],
                "maximum_term_months": r["maximum_term_months"],
                "repayment_frequency": r["repayment_frequency"],
                "required_guarantor_count": r["required_guarantor_count"],
                "guarantor_can_have_active_loan": bool(
                    r["guarantor_can_have_active_loan"]
                ),
                "processing_fee": _to_float(r["processing_fee"]),
                "insurance_fee": _to_float(r["insurance_fee"]),
                "eligibility_wait_days": r["eligibility_wait_days"],
                "effective_from": r["effective_from"].isoformat()
                if r["effective_from"]
                else None,
            }
        )

    return {
        "member_normal_savings": round(member_savings, 2),
        "products": products,
    }


@router.get("/guarantor-candidates")
def search_guarantor_candidates(
    q: str = Query(default="", max_length=80),
    limit: int = Query(default=20, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)
    like_q = f"%{q.strip()}%"

    rows = (
        db.execute(
            text(
                """
            SELECT
                m.member_id,
                m.member_number,
                m.first_name,
                m.middle_name,
                m.last_name
            FROM members m
            WHERE m.status = 'ACTIVE'
              AND m.member_id <> :self_id
              AND (
                :raw_q = ''
                OR m.member_number LIKE :like_q
                OR m.first_name LIKE :like_q
                OR m.last_name LIKE :like_q
              )
            ORDER BY m.first_name ASC, m.last_name ASC
            LIMIT :limit
            """
            ),
            {
                "self_id": member_id,
                "raw_q": q.strip(),
                "like_q": like_q,
                "limit": limit,
            },
        )
        .mappings()
        .all()
    )

    return {
        "items": [
            {
                "member_id": r["member_id"],
                "member_number": r["member_number"],
                "full_name": " ".join(
                    p for p in [r["first_name"], r["middle_name"], r["last_name"]] if p
                ),
            }
            for r in rows
        ]
    }


