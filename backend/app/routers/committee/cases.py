import json

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.notifications import notify_role
from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User

from .common import (
    OUTCOME_TO_APP_STATUS,
    VALID_OUTCOMES,
    VALID_VOTES,
    CommitteeDecisionRequest,
    _full_name,
    _generate_loan_number,
    _iso,
    _require_committee,
    _resolve_case,
    _to_float,
)

router = APIRouter()

# ---------- Case Review Detail ----------
@router.get("/cases/{app_ref}")
def get_committee_case_detail(
    app_ref: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_committee(current_user, db)
    app_row = _resolve_case(db, app_ref)
    app_id = int(app_row["loan_application_id"])

    # Member savings balances
    balance_rows = (
        db.execute(
            text(
                """
                SELECT sp.account_type, COALESCE(SUM(v.current_balance), 0) AS total
                FROM v_member_account_balances v
                JOIN savings_products sp ON sp.savings_product_id = v.savings_product_id
                WHERE v.member_id = :member_id
                GROUP BY sp.account_type
                """
            ),
            {"member_id": app_row["member_id"]},
        )
        .mappings()
        .all()
    )
    savings_summary = {r["account_type"]: _to_float(r["total"]) for r in balance_rows}

    # Member active loans summary
    active_loans = (
        db.execute(
            text(
                """
                SELECT
                    l.loan_id,
                    l.loan_number,
                    l.principal_approved,
                    l.status,
                    COALESCE(rt.principal_repaid, 0) AS principal_repaid
                FROM loans l
                LEFT JOIN v_loan_repayment_totals rt ON rt.loan_id = l.loan_id
                WHERE l.member_id = :member_id
                  AND l.status IN ('APPROVED', 'ACTIVE', 'IN_ARREARS', 'DEFAULTED')
                """
            ),
            {"member_id": app_row["member_id"]},
        )
        .mappings()
        .all()
    )
    active_loan_balance = sum(
        max(0.0, _to_float(l["principal_approved"]) - _to_float(l["principal_repaid"]))
        for l in active_loans
    )

    # Guarantors
    guarantors = (
        db.execute(
            text(
                """
                SELECT
                    g.loan_application_guarantor_id,
                    g.guarantee_amount,
                    g.status,
                    g.response_at,
                    m.member_number,
                    m.first_name,
                    m.middle_name,
                    m.last_name
                FROM loan_application_guarantors g
                JOIN members m ON m.member_id = g.guarantor_member_id
                WHERE g.loan_application_id = :app_id
                ORDER BY g.loan_application_guarantor_id ASC
                """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .all()
    )

    # Supporting documents
    documents = (
        db.execute(
            text(
                """
                SELECT
                    loan_application_document_id,
                    document_type,
                    original_filename,
                    verification_status,
                    uploaded_at,
                    reviewed_at,
                    review_note
                FROM loan_application_documents
                WHERE loan_application_id = :app_id
                ORDER BY uploaded_at DESC
                """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .all()
    )

    # Appraisals (latest first)
    appraisals = (
        db.execute(
            text(
                """
                SELECT
                    a.loan_appraisal_id,
                    a.version_number,
                    a.recommendation,
                    a.recommended_amount,
                    a.recommended_term_months,
                    a.evidence_summary,
                    a.policy_notes,
                    a.model_difference_reason,
                    a.conditions,
                    a.submitted_at,
                    a.created_at,
                    u.display_name AS officer_name
                FROM loan_appraisals a
                JOIN users u ON u.user_id = a.officer_user_id
                WHERE a.loan_application_id = :app_id
                ORDER BY a.version_number DESC
                """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .all()
    )

    # Latest risk assessment + factors
    ra = (
        db.execute(
            text(
                """
                SELECT
                    ra.risk_assessment_id,
                    ra.assessment_status,
                    ra.default_probability,
                    ra.risk_tier,
                    ra.suggested_amount,
                    ra.policy_cap_amount,
                    ra.raw_response,
                    ra.assessed_at,
                    mm.model_name,
                    mm.model_version,
                    mm.algorithm_name
                FROM risk_assessments ra
                LEFT JOIN ml_models mm ON mm.ml_model_id = ra.ml_model_id
                WHERE ra.loan_application_id = :app_id
                ORDER BY ra.assessed_at DESC, ra.risk_assessment_id DESC
                LIMIT 1
                """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .first()
    )

    risk_data = None
    if ra:
        raw_payload = {}
        if ra["raw_response"]:
            try:
                raw_payload = (
                    json.loads(ra["raw_response"])
                    if isinstance(ra["raw_response"], str)
                    else dict(ra["raw_response"])
                )
            except Exception:
                raw_payload = {}

        factors = (
            db.execute(
                text(
                    """
                    SELECT factor_code, display_label, contribution_value, direction, rank_order, explanation_text
                    FROM risk_assessment_factors
                    WHERE risk_assessment_id = :ra_id
                    ORDER BY rank_order ASC
                    """
                ),
                {"ra_id": ra["risk_assessment_id"]},
            )
            .mappings()
            .all()
        )
        risk_data = {
            "risk_assessment_id": ra["risk_assessment_id"],
            "assessment_status": ra["assessment_status"],
            "default_probability": _to_float(ra["default_probability"])
            if ra["default_probability"] is not None
            else None,
            "risk_tier": ra["risk_tier"],
            "suggested_amount": _to_float(ra["suggested_amount"])
            if ra["suggested_amount"] is not None
            else None,
            "policy_cap_amount": _to_float(ra["policy_cap_amount"])
            if ra["policy_cap_amount"] is not None
            else None,
            "baseline_probability": raw_payload.get("baseline_probability"),
            "data_quality": raw_payload.get("data_quality"),
            "missing_fields": raw_payload.get("missing_fields") or [],
            "model_name": ra["model_name"],
            "model_version": ra["model_version"],
            "algorithm_name": ra["algorithm_name"],
            "assessed_at": _iso(ra["assessed_at"]),
            "factors": [
                {
                    "factor_code": f["factor_code"],
                    "display_label": f["display_label"],
                    "contribution_value": _to_float(f["contribution_value"])
                    if f["contribution_value"] is not None
                    else None,
                    "direction": f["direction"],
                    "rank_order": f["rank_order"],
                    "explanation_text": f["explanation_text"],
                }
                for f in factors
            ],
        }

    # Prior committee decisions
    decisions = (
        db.execute(
            text(
                """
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
                    u.display_name AS recorded_by_name
                FROM committee_decisions cd
                LEFT JOIN users u ON u.user_id = cd.recorded_by_user_id
                WHERE cd.loan_application_id = :app_id
                ORDER BY cd.decision_round DESC
                """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .all()
    )

    # Status history
    history = (
        db.execute(
            text(
                """
                SELECT
                    h.status_history_id,
                    h.from_status,
                    h.to_status,
                    h.reason,
                    h.changed_at,
                    u.display_name AS changed_by_name
                FROM loan_application_status_history h
                LEFT JOIN users u ON u.user_id = h.changed_by_user_id
                WHERE h.loan_application_id = :app_id
                ORDER BY h.changed_at DESC, h.status_history_id DESC
                """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .all()
    )

    return {
        "application": {
            "loan_application_id": app_id,
            "application_number": app_row["application_number"],
            "product_code": app_row["product_code"],
            "product_name": app_row["product_name"],
            "version_number": app_row["version_number"],
            "annual_interest_rate": _to_float(app_row["annual_interest_rate"]),
            "interest_method": app_row["interest_method"],
            "maximum_savings_multiplier": _to_float(
                app_row["maximum_savings_multiplier"]
            ),
            "repayment_frequency": app_row["repayment_frequency"],
            "required_guarantor_count": app_row["required_guarantor_count"],
            "requested_amount": _to_float(app_row["requested_amount"]),
            "requested_term_months": app_row["requested_term_months"],
            "purpose_code": app_row["purpose_code"],
            "purpose_details": app_row["purpose_details"],
            "declared_monthly_income": _to_float(app_row["declared_monthly_income"])
            if app_row["declared_monthly_income"] is not None
            else None,
            "income_source": app_row["income_source"],
            "status": app_row["status"],
            "assigned_officer_name": app_row["assigned_officer_name"],
            "submitted_at": _iso(app_row["submitted_at"]),
            "created_at": _iso(app_row["created_at"]),
            "updated_at": _iso(app_row["updated_at"]),
        },
        "member": {
            "member_id": app_row["member_id"],
            "member_number": app_row["member_number"],
            "full_name": _full_name(
                app_row["first_name"], app_row["middle_name"], app_row["last_name"]
            ),
            "phone_e164": app_row["phone_e164"],
            "email": app_row["email"],
            "status": app_row["member_status"],
            "joined_on": _iso(app_row["joined_on"]),
            "normal_savings": savings_summary.get("NORMAL_SAVINGS", 0.0),
            "share_capital": savings_summary.get("SHARE_CAPITAL", 0.0),
            "active_loan_count": len(active_loans),
            "active_loan_balance": round(active_loan_balance, 2),
        },
        "guarantors": [
            {
                "id": g["loan_application_guarantor_id"],
                "member_number": g["member_number"],
                "full_name": _full_name(
                    g["first_name"], g["middle_name"], g["last_name"]
                ),
                "guarantee_amount": _to_float(g["guarantee_amount"])
                if g["guarantee_amount"] is not None
                else None,
                "status": g["status"],
                "response_at": _iso(g["response_at"]),
            }
            for g in guarantors
        ],
        "documents": [
            {
                "loan_application_document_id": d["loan_application_document_id"],
                "document_type": d["document_type"],
                "original_filename": d["original_filename"],
                "verification_status": d["verification_status"],
                "uploaded_at": _iso(d["uploaded_at"]),
                "reviewed_at": _iso(d["reviewed_at"]),
                "review_note": d["review_note"],
            }
            for d in documents
        ],
        "appraisals": [
            {
                "loan_appraisal_id": a["loan_appraisal_id"],
                "version_number": a["version_number"],
                "recommendation": a["recommendation"],
                "recommended_amount": _to_float(a["recommended_amount"])
                if a["recommended_amount"] is not None
                else None,
                "recommended_term_months": a["recommended_term_months"],
                "evidence_summary": a["evidence_summary"],
                "policy_notes": a["policy_notes"],
                "model_difference_reason": a["model_difference_reason"],
                "conditions": a["conditions"],
                "officer_name": a["officer_name"],
                "submitted_at": _iso(a["submitted_at"]),
                "created_at": _iso(a["created_at"]),
            }
            for a in appraisals
        ],
        "latest_risk_assessment": risk_data,
        "decisions": [
            {
                "committee_decision_id": d["committee_decision_id"],
                "decision_round": d["decision_round"],
                "outcome": d["outcome"],
                "approved_amount": _to_float(d["approved_amount"])
                if d["approved_amount"] is not None
                else None,
                "approved_term_months": d["approved_term_months"],
                "conditions": d["conditions"],
                "internal_reason": d["internal_reason"],
                "member_explanation": d["member_explanation"],
                "recorded_by_name": d["recorded_by_name"],
                "recorded_at": _iso(d["recorded_at"]),
            }
            for d in decisions
        ],
        "status_history": [
            {
                "id": h["status_history_id"],
                "from_status": h["from_status"],
                "to_status": h["to_status"],
                "reason": h["reason"],
                "changed_by_name": h["changed_by_name"] or "System",
                "changed_at": _iso(h["changed_at"]),
            }
            for h in history
        ],
    }


# ---------- Record Committee Decision ----------
@router.post(
    "/cases/{app_ref}/decision",
    status_code=status.HTTP_201_CREATED,
)
def record_committee_decision(
    app_ref: str,
    payload: CommitteeDecisionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_committee(current_user, db, write=True)
    app_row = _resolve_case(db, app_ref)
    app_id = int(app_row["loan_application_id"])

    outcome = (payload.outcome or "").strip().upper()
    if outcome not in VALID_OUTCOMES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid outcome. Allowed: {', '.join(sorted(VALID_OUTCOMES))}",
        )

    approved_amount = payload.approved_amount
    approved_term = payload.approved_term_months
    if outcome in ("APPROVED", "ADJUSTED"):
        if approved_amount is None:
            approved_amount = _to_float(app_row["requested_amount"])
        if approved_term is None:
            approved_term = int(app_row["requested_term_months"])
    else:
        approved_amount = None
        approved_term = None

    latest_appraisal_id = db.execute(
        text(
            """
            SELECT loan_appraisal_id
            FROM loan_appraisals
            WHERE loan_application_id = :app_id
            ORDER BY version_number DESC
            LIMIT 1
            """
        ),
        {"app_id": app_id},
    ).scalar()

    latest_risk_id = db.execute(
        text(
            """
            SELECT risk_assessment_id
            FROM risk_assessments
            WHERE loan_application_id = :app_id
            ORDER BY assessed_at DESC, risk_assessment_id DESC
            LIMIT 1
            """
        ),
        {"app_id": app_id},
    ).scalar()

    max_round = (
        db.execute(
            text(
                "SELECT COALESCE(MAX(decision_round), 0) FROM committee_decisions WHERE loan_application_id = :app_id"
            ),
            {"app_id": app_id},
        ).scalar()
        or 0
    )
    next_round = int(max_round) + 1

    res = db.execute(
        text(
            """
            INSERT INTO committee_decisions
                (loan_application_id, loan_appraisal_id, risk_assessment_id, decision_round,
                 outcome, approved_amount, approved_term_months, conditions,
                 internal_reason, member_explanation, recorded_by_user_id, recorded_at)
            VALUES
                (:app_id, :appraisal_id, :risk_id, :round_no,
                 :outcome, :amt, :term, :conditions,
                 :internal_reason, :member_explanation, :uid, NOW(3))
            """
        ),
        {
            "app_id": app_id,
            "appraisal_id": latest_appraisal_id,
            "risk_id": latest_risk_id,
            "round_no": next_round,
            "outcome": outcome,
            "amt": approved_amount,
            "term": approved_term,
            "conditions": (payload.conditions or "").strip() or None,
            "internal_reason": payload.internal_reason.strip(),
            "member_explanation": (payload.member_explanation or "").strip() or None,
            "uid": current_user.user_id,
        },
    )
    decision_id = int(res.lastrowid)

    # Optional individual vote record
    if payload.vote:
        v = payload.vote.strip().upper()
        if v in VALID_VOTES:
            db.execute(
                text(
                    """
                    INSERT INTO committee_votes
                        (committee_decision_id, committee_member_user_id, vote, reason, voted_at)
                    VALUES
                        (:decision_id, :uid, :vote, :reason, NOW(3))
                    ON DUPLICATE KEY UPDATE vote = VALUES(vote), reason = VALUES(reason), voted_at = NOW(3)
                    """
                ),
                {
                    "decision_id": decision_id,
                    "uid": current_user.user_id,
                    "vote": v,
                    "reason": payload.internal_reason.strip()[:2000],
                },
            )

    new_status = OUTCOME_TO_APP_STATUS[outcome]
    old_status = app_row["status"]

    db.execute(
        text(
            """
            UPDATE loan_applications
            SET status = :new_status, updated_at = NOW(3)
            WHERE loan_application_id = :app_id
            """
        ),
        {"new_status": new_status, "app_id": app_id},
    )

    db.execute(
        text(
            """
            INSERT INTO loan_application_status_history
                (loan_application_id, from_status, to_status, reason, changed_by_user_id, changed_at)
            VALUES
                (:app_id, :from_status, :to_status, :reason, :uid, NOW(3))
            """
        ),
        {
            "app_id": app_id,
            "from_status": old_status,
            "to_status": new_status,
            "reason": f"Committee decision round {next_round}: {outcome}.",
            "uid": current_user.user_id,
        },
    )

    # Create loans record atomically if APPROVED or ADJUSTED and not already created
    loan_number = None
    if outcome in ("APPROVED", "ADJUSTED"):
        existing_loan = db.execute(
            text(
                "SELECT loan_number FROM loans WHERE loan_application_id = :app_id LIMIT 1"
            ),
            {"app_id": app_id},
        ).scalar()
        if existing_loan:
            loan_number = existing_loan
        else:
            loan_number = _generate_loan_number(db)
            db.execute(
                text(
                    """
                    INSERT INTO loans
                        (loan_number, loan_application_id, member_id, loan_product_version_id,
                         principal_approved, annual_interest_rate_snapshot, interest_method_snapshot,
                         term_months, repayment_frequency, status, approved_at, created_at)
                    VALUES
                        (:loan_number, :app_id, :member_id, :prod_ver_id,
                         :principal, :rate, :method,
                         :term_months, :freq, 'APPROVED', NOW(3), NOW(3))
                    """
                ),
                {
                    "loan_number": loan_number,
                    "app_id": app_id,
                    "member_id": app_row["member_id"],
                    "prod_ver_id": app_row["loan_product_version_id"],
                    "principal": approved_amount,
                    "rate": _to_float(app_row["annual_interest_rate"]),
                    "method": app_row["interest_method"],
                    "term_months": approved_term,
                    "freq": app_row["repayment_frequency"],
                },
            )

    # Member notification (STRICT: member_explanation ONLY — never internal_reason or ML/risk info)
    if app_row.get("member_user_id"):
        label_map = {
            "APPROVED": "Loan Approved",
            "ADJUSTED": "Loan Approved with Adjustments",
            "DECLINED": "Loan Application Declined",
            "RETURNED_FOR_CLARIFICATION": "Application Under Further Review",
        }
        ntype_map = {
            "APPROVED": "SUCCESS",
            "ADJUSTED": "INFO",
            "DECLINED": "ERROR",
            "RETURNED_FOR_CLARIFICATION": "WARNING",
        }
        safe_msg = (payload.member_explanation or "").strip() or (
            f"The Credit Committee has recorded a decision ({outcome.replace('_', ' ').title()}) on {app_row['application_number']}."
        )
        db.execute(
            text(
                """
                INSERT INTO notifications
                    (user_id, event_code, notification_type, title, message, target_path, entity_type, entity_id, created_at)
                VALUES
                    (:uid, :event_code, :ntype, :title, :msg, '/member/loans/applications', 'LOAN_APPLICATION', :app_id, NOW(3))
                """
            ),
            {
                "uid": app_row["member_user_id"],
                "event_code": f"COMMITTEE_{outcome}",
                "ntype": ntype_map[outcome],
                "title": f"{label_map[outcome]} ({app_row['application_number']})",
                "msg": safe_msg[:950],
                "app_id": app_id,
            },
        )

    # Notify assigned officer
    if app_row.get("assigned_officer_user_id"):
        db.execute(
            text(
                """
                INSERT INTO notifications
                    (user_id, event_code, notification_type, title, message, target_path, entity_type, entity_id, created_at)
                VALUES
                    (:uid, :event_code, 'INFO', :title, :msg, :target_path, 'LOAN_APPLICATION', :app_id, NOW(3))
                """
            ),
            {
                "uid": app_row["assigned_officer_user_id"],
                "event_code": f"COMMITTEE_{outcome}",
                "title": f"Committee Decision: {app_row['application_number']}",
                "msg": f"Outcome recorded: {outcome.replace('_', ' ').title()} (round {next_round}).",
                "target_path": f"/officer/applications/{app_row['application_number']}",
                "app_id": app_id,
            },
        )

    notify_role(
        db,
        "ADMINISTRATOR",
        event_code=f"COMMITTEE_{outcome}",
        title=f"Committee Decision: {app_row['application_number']}",
        message=f"Outcome recorded: {outcome.replace('_', ' ').title()} (round {next_round}).",
        target_path="/admin/loans/applications",
        entity_type="LOAN_APPLICATION",
        entity_id=app_id,
        notification_type="SUCCESS" if outcome == "APPROVED" else "INFO",
        exclude_user_id=current_user.user_id,
    )

    if outcome in ("APPROVED", "ADJUSTED"):
        notify_role(
            db,
            "ACCOUNTANT",
            event_code=f"LOAN_{outcome}_FOR_DISBURSEMENT",
            title=f"Approved Loan Ready ({loan_number or app_row['application_number']})",
            message=f"{app_row['application_number']} was {outcome.lower()} for KSh {float(approved_amount or 0):,.2f} and awaits disbursement.",
            target_path="/finance/transactions",
            entity_type="LOAN_APPLICATION",
            entity_id=app_id,
            notification_type="SUCCESS",
            exclude_user_id=current_user.user_id,
        )

    db.commit()

    return {
        "committee_decision_id": decision_id,
        "decision_round": next_round,
        "application_number": app_row["application_number"],
        "outcome": outcome,
        "status": new_status,
        "loan_number": loan_number,
    }


