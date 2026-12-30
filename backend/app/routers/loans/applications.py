from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.notifications import notify_role
from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User

from .common import (
    LoanApplicationCreateRequest,
    _generate_app_number,
    _require_member,
    _to_float,
)

router = APIRouter()

@router.post("/applications", status_code=status.HTTP_201_CREATED)
def submit_loan_application(
    body: LoanApplicationCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)

    product = (
        db.execute(
            text(
                """
            SELECT
                v.loan_product_version_id,
                v.minimum_amount,
                v.maximum_amount,
                v.minimum_term_months,
                v.maximum_term_months,
                v.required_guarantor_count,
                lp.product_name
            FROM loan_product_versions v
            JOIN loan_products lp ON lp.loan_product_id = v.loan_product_id
            WHERE v.loan_product_version_id = :vid
              AND lp.is_active = TRUE
            """
            ),
            {"vid": body.loan_product_version_id},
        )
        .mappings()
        .first()
    )

    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Selected loan product version was not found or is inactive.",
        )

    min_amt = _to_float(product["minimum_amount"])
    max_amt = (
        _to_float(product["maximum_amount"])
        if product["maximum_amount"] is not None
        else None
    )
    if body.requested_amount < min_amt:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Requested amount must be at least KSh {min_amt:,.0f}.",
        )
    if max_amt is not None and body.requested_amount > max_amt:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Requested amount cannot exceed KSh {max_amt:,.0f} for this product.",
        )

    min_term = int(product["minimum_term_months"])
    max_term = (
        int(product["maximum_term_months"])
        if product["maximum_term_months"] is not None
        else None
    )
    if body.requested_term_months < min_term or (
        max_term is not None and body.requested_term_months > max_term
    ):
        range_label = f"{min_term}–{max_term}" if max_term else f"{min_term}+"
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Loan term must be between {range_label} months.",
        )

    # Deduplicate guarantors and exclude self
    unique_guarantors: dict[int, Optional[float]] = {}
    for g in body.guarantors:
        if g.guarantor_member_id == member_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You cannot list yourself as a guarantor.",
            )
        unique_guarantors[g.guarantor_member_id] = g.guarantee_amount

    required_g = int(product["required_guarantor_count"] or 0)
    if required_g > 0 and len(unique_guarantors) < required_g:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"This loan product requires at least {required_g} guarantor(s).",
        )

    app_number = _generate_app_number(db)
    now = datetime.utcnow()

    result = db.execute(
        text(
            """
            INSERT INTO loan_applications (
                application_number,
                member_id,
                loan_product_version_id,
                requested_amount,
                requested_term_months,
                purpose_code,
                purpose_details,
                declared_monthly_income,
                income_source,
                status,
                submitted_at
            ) VALUES (
                :app_number,
                :member_id,
                :vid,
                :amount,
                :term,
                :purpose_code,
                :purpose_details,
                :income,
                :income_source,
                'SUBMITTED',
                :now
            )
            """
        ),
        {
            "app_number": app_number,
            "member_id": member_id,
            "vid": body.loan_product_version_id,
            "amount": body.requested_amount,
            "term": body.requested_term_months,
            "purpose_code": body.purpose_code.strip().upper(),
            "purpose_details": body.purpose_details.strip()
            if body.purpose_details
            else None,
            "income": body.declared_monthly_income,
            "income_source": body.income_source.strip() if body.income_source else None,
            "now": now,
        },
    )
    loan_application_id = result.lastrowid

    db.execute(
        text(
            """
            INSERT INTO loan_application_status_history (
                loan_application_id,
                from_status,
                to_status,
                reason,
                changed_by_user_id,
                changed_at
            ) VALUES (
                :app_id,
                'DRAFT',
                'SUBMITTED',
                'Submitted via Member Self-Service Portal.',
                :user_id,
                :now
            )
            """
        ),
        {
            "app_id": loan_application_id,
            "user_id": current_user.user_id,
            "now": now,
        },
    )

    for g_member_id, g_amount in unique_guarantors.items():
        db.execute(
            text(
                """
                INSERT INTO loan_application_guarantors (
                    loan_application_id,
                    guarantor_member_id,
                    guarantee_amount,
                    status
                ) VALUES (
                    :app_id,
                    :g_member_id,
                    :g_amount,
                    'PENDING'
                )
                """
            ),
            {
                "app_id": loan_application_id,
                "g_member_id": g_member_id,
                "g_amount": g_amount,
            },
        )

    notify_role(
        db,
        "ADMINISTRATOR",
        event_code="LOAN_APPLICATION_SUBMITTED",
        title=f"New Loan Application ({app_number})",
        message=f"A new loan application for KSh {float(body.requested_amount):,.2f} was submitted and awaits review.",
        target_path="/admin/loans/applications",
        entity_type="LOAN_APPLICATION",
        entity_id=loan_application_id,
        notification_type="INFO",
    )

    notify_role(
        db,
        "CREDIT_OFFICER",
        event_code="LOAN_APPLICATION_SUBMITTED",
        title=f"New Loan Application ({app_number})",
        message=f"A new loan application for KSh {float(body.requested_amount):,.2f} is ready for pickup in the queue.",
        target_path=f"/officer/applications/{app_number}",
        entity_type="LOAN_APPLICATION",
        entity_id=loan_application_id,
        notification_type="PENDING",
    )

    for g_member_id in unique_guarantors.keys():
        g_uid = db.execute(
            text(
                "SELECT user_id FROM users WHERE member_id = :mid AND user_type = 'MEMBER' LIMIT 1"
            ),
            {"mid": g_member_id},
        ).scalar()
        if g_uid:
            db.execute(
                text(
                    """
                    INSERT INTO notifications
                        (user_id, event_code, notification_type, title, message, target_path, entity_type, entity_id)
                    VALUES
                        (:uid, 'GUARANTOR_INVITED', 'PENDING', :title, :msg,
                         '/member/loans/requests', 'LOAN_APPLICATION', :eid)
                    """
                ),
                {
                    "uid": int(g_uid),
                    "title": f"Guarantor Request ({app_number})",
                    "msg": f"You have been requested to guarantee loan application {app_number} (KSh {float(body.requested_amount):,.2f}).",
                    "eid": loan_application_id,
                },
            )

    db.commit()

    return {
        "message": "Loan application submitted successfully.",
        "loan_application_id": loan_application_id,
        "application_number": app_number,
        "product_name": product["product_name"],
        "status": "SUBMITTED",
    }


@router.get("/me/applications")
def get_my_loan_applications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)

    apps = (
        db.execute(
            text(
                """
            SELECT
                la.loan_application_id,
                la.application_number,
                la.requested_amount,
                la.requested_term_months,
                la.purpose_code,
                la.purpose_details,
                la.status,
                la.submitted_at,
                la.created_at,
                lp.product_name,
                lp.product_code,
                v.version_number,
                v.annual_interest_rate,
                v.repayment_frequency
            FROM loan_applications la
            JOIN loan_product_versions v
              ON v.loan_product_version_id = la.loan_product_version_id
            JOIN loan_products lp
              ON lp.loan_product_id = v.loan_product_id
            WHERE la.member_id = :member_id
            ORDER BY la.created_at DESC
            """
            ),
            {"member_id": member_id},
        )
        .mappings()
        .all()
    )

    items = []
    for a in apps:
        app_id = a["loan_application_id"]

        guarantors = (
            db.execute(
                text(
                    """
                SELECT
                    g.loan_application_guarantor_id,
                    g.guarantee_amount,
                    g.status,
                    m.member_number,
                    m.first_name,
                    m.last_name
                FROM loan_application_guarantors g
                JOIN members m ON m.member_id = g.guarantor_member_id
                WHERE g.loan_application_id = :app_id
                """
                ),
                {"app_id": app_id},
            )
            .mappings()
            .all()
        )

        history = (
            db.execute(
                text(
                    """
                SELECT from_status, to_status, reason, changed_at
                FROM loan_application_status_history
                WHERE loan_application_id = :app_id
                ORDER BY changed_at DESC
                """
                ),
                {"app_id": app_id},
            )
            .mappings()
            .all()
        )

        # Member-safe decision explanation ONLY (never internal_reason or ML/risk fields)
        decision = (
            db.execute(
                text(
                    """
                SELECT outcome, approved_amount, approved_term_months, member_explanation, recorded_at
                FROM committee_decisions
                WHERE loan_application_id = :app_id
                ORDER BY decision_round DESC
                LIMIT 1
                """
                ),
                {"app_id": app_id},
            )
            .mappings()
            .first()
        )

        items.append(
            {
                "loan_application_id": app_id,
                "application_number": a["application_number"],
                "product_name": a["product_name"],
                "product_code": a["product_code"],
                "version_number": a["version_number"],
                "annual_interest_rate": _to_float(a["annual_interest_rate"]),
                "repayment_frequency": a["repayment_frequency"],
                "requested_amount": _to_float(a["requested_amount"]),
                "requested_term_months": a["requested_term_months"],
                "purpose_code": a["purpose_code"],
                "purpose_details": a["purpose_details"],
                "status": a["status"],
                "submitted_at": a["submitted_at"].isoformat()
                if a["submitted_at"]
                else None,
                "created_at": a["created_at"].isoformat() if a["created_at"] else None,
                "guarantors": [
                    {
                        "id": g["loan_application_guarantor_id"],
                        "member_number": g["member_number"],
                        "full_name": f"{g['first_name']} {g['last_name']}".strip(),
                        "guarantee_amount": _to_float(g["guarantee_amount"])
                        if g["guarantee_amount"] is not None
                        else None,
                        "status": g["status"],
                    }
                    for g in guarantors
                ],
                "status_history": [
                    {
                        "from_status": h["from_status"],
                        "to_status": h["to_status"],
                        "reason": h["reason"],
                        "changed_at": h["changed_at"].isoformat()
                        if h["changed_at"]
                        else None,
                    }
                    for h in history
                ],
                "decision": {
                    "outcome": decision["outcome"],
                    "approved_amount": _to_float(decision["approved_amount"])
                    if decision["approved_amount"] is not None
                    else None,
                    "approved_term_months": decision["approved_term_months"],
                    "member_explanation": decision["member_explanation"],
                    "recorded_at": decision["recorded_at"].isoformat()
                    if decision["recorded_at"]
                    else None,
                }
                if decision
                else None,
            }
        )

    return {"items": items}


@router.get("/me/active")
def get_my_active_loans(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)

    loans = (
        db.execute(
            text(
                """
            SELECT
                l.loan_id,
                l.loan_number,
                la.application_number,
                lp.product_name,
                l.principal_approved,
                l.annual_interest_rate_snapshot,
                l.interest_method_snapshot,
                l.term_months,
                l.repayment_frequency,
                l.status,
                l.approved_at,
                l.first_due_date,
                l.closed_at,
                COALESCE(rt.principal_repaid, 0) AS principal_repaid,
                COALESCE(rt.interest_repaid, 0) AS interest_repaid,
                COALESCE(rt.fees_repaid, 0) AS fees_repaid
            FROM loans l
            JOIN loan_applications la ON la.loan_application_id = l.loan_application_id
            JOIN loan_product_versions v ON v.loan_product_version_id = l.loan_product_version_id
            JOIN loan_products lp ON lp.loan_product_id = v.loan_product_id
            LEFT JOIN v_loan_repayment_totals rt ON rt.loan_id = l.loan_id
            WHERE l.member_id = :member_id
            ORDER BY l.approved_at DESC
            """
            ),
            {"member_id": member_id},
        )
        .mappings()
        .all()
    )

    items = []
    for l in loans:
        loan_id = l["loan_id"]
        principal_approved = _to_float(l["principal_approved"])
        principal_repaid = _to_float(l["principal_repaid"])
        outstanding_principal = max(0.0, principal_approved - principal_repaid)

        installments = (
            db.execute(
                text(
                    """
                SELECT
                    loan_installment_id,
                    installment_number,
                    due_date,
                    principal_due,
                    interest_due,
                    fees_due,
                    status
                FROM loan_installments
                WHERE loan_id = :loan_id
                ORDER BY installment_number ASC
                """
                ),
                {"loan_id": loan_id},
            )
            .mappings()
            .all()
        )

        counts = {
            "SCHEDULED": 0,
            "PARTIALLY_PAID": 0,
            "PAID": 0,
            "OVERDUE": 0,
            "WAIVED": 0,
        }
        for inst in installments:
            st = inst["status"]
            if st in counts:
                counts[st] += 1

        items.append(
            {
                "loan_id": loan_id,
                "loan_number": l["loan_number"],
                "application_number": l["application_number"],
                "product_name": l["product_name"],
                "principal_approved": principal_approved,
                "principal_repaid": principal_repaid,
                "interest_repaid": _to_float(l["interest_repaid"]),
                "fees_repaid": _to_float(l["fees_repaid"]),
                "outstanding_principal": round(outstanding_principal, 2),
                "annual_interest_rate": _to_float(l["annual_interest_rate_snapshot"]),
                "interest_method": l["interest_method_snapshot"],
                "term_months": l["term_months"],
                "repayment_frequency": l["repayment_frequency"],
                "status": l["status"],
                "approved_at": l["approved_at"].isoformat()
                if l["approved_at"]
                else None,
                "first_due_date": l["first_due_date"].isoformat()
                if l["first_due_date"]
                else None,
                "closed_at": l["closed_at"].isoformat() if l["closed_at"] else None,
                "installment_counts": counts,
                "installments": [
                    {
                        "loan_installment_id": i["loan_installment_id"],
                        "installment_number": i["installment_number"],
                        "due_date": i["due_date"].isoformat(),
                        "principal_due": _to_float(i["principal_due"]),
                        "interest_due": _to_float(i["interest_due"]),
                        "fees_due": _to_float(i["fees_due"]),
                        "total_due": round(
                            _to_float(i["principal_due"])
                            + _to_float(i["interest_due"])
                            + _to_float(i["fees_due"]),
                            2,
                        ),
                        "status": i["status"],
                    }
                    for i in installments
                ],
            }
        )

    return {"read_only": True, "items": items}

