from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.notifications import notify_role
from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User

from .common import (
    VALID_APP_STATUSES,
    VALID_RECOMMENDATIONS,
    AppraisalSubmitRequest,
    InfoRequestCreate,
    StatusUpdateRequest,
    _full_name,
    _iso,
    _require_officer,
    _resolve_application,
    _to_float,
)

router = APIRouter()

# ---------- Application Detail ----------
@router.get("/applications/{app_ref}")
def get_application_detail(
    app_ref: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)
    app_row = _resolve_application(db, app_ref)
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

    # Guarantors
    guarantor_rows = (
        db.execute(
            text(
                """
            SELECT
                g.loan_application_guarantor_id,
                g.guarantor_member_id,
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

    # Documents
    doc_rows = (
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

    # Info requests & responses
    info_rows = (
        db.execute(
            text(
                """
            SELECT
                r.loan_information_request_id,
                r.request_message,
                r.due_at,
                r.status,
                r.created_at,
                r.responded_at,
                u.display_name AS requested_by_name
            FROM loan_information_requests r
            JOIN users u ON u.user_id = r.requested_by_user_id
            WHERE r.loan_application_id = :app_id
            ORDER BY r.created_at DESC
            """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .all()
    )

    # Appraisals
    appraisal_rows = (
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

    # Eligibility checks
    elig_rows = (
        db.execute(
            text(
                """
            SELECT rule_code, rule_version, result, explanation, checked_at
            FROM eligibility_check_results
            WHERE loan_application_id = :app_id
            ORDER BY checked_at DESC
            """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .all()
    )

    # Latest risk assessment
    risk_row = (
        db.execute(
            text(
                """
            SELECT
                risk_assessment_id,
                assessment_status,
                default_probability,
                risk_tier,
                suggested_amount,
                policy_cap_amount,
                feature_schema_version,
                error_code,
                error_message_safe,
                assessed_at
            FROM risk_assessments
            WHERE loan_application_id = :app_id
            ORDER BY assessed_at DESC, risk_assessment_id DESC
            LIMIT 1
            """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .first()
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
        },
        "guarantors": [
            {
                "id": g["loan_application_guarantor_id"],
                "member_id": g["guarantor_member_id"],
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
            for g in guarantor_rows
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
            for d in doc_rows
        ],
        "info_requests": [
            {
                "loan_information_request_id": r["loan_information_request_id"],
                "request_message": r["request_message"],
                "due_at": _iso(r["due_at"]),
                "status": r["status"],
                "requested_by_name": r["requested_by_name"],
                "created_at": _iso(r["created_at"]),
                "responded_at": _iso(r["responded_at"]),
            }
            for r in info_rows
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
            for a in appraisal_rows
        ],
        "eligibility_checks": [
            {
                "rule_code": e["rule_code"],
                "rule_version": e["rule_version"],
                "result": e["result"],
                "explanation": e["explanation"],
                "checked_at": _iso(e["checked_at"]),
            }
            for e in elig_rows
        ],
        "latest_risk_assessment": (
            {
                "risk_assessment_id": risk_row["risk_assessment_id"],
                "assessment_status": risk_row["assessment_status"],
                "default_probability": _to_float(risk_row["default_probability"])
                if risk_row["default_probability"] is not None
                else None,
                "risk_tier": risk_row["risk_tier"],
                "suggested_amount": _to_float(risk_row["suggested_amount"])
                if risk_row["suggested_amount"] is not None
                else None,
                "policy_cap_amount": _to_float(risk_row["policy_cap_amount"])
                if risk_row["policy_cap_amount"] is not None
                else None,
                "feature_schema_version": risk_row["feature_schema_version"],
                "error_code": risk_row["error_code"],
                "error_message_safe": risk_row["error_message_safe"],
                "assessed_at": _iso(risk_row["assessed_at"]),
            }
            if risk_row
            else None
        ),
    }


# ---------- Status Update ----------
@router.patch("/applications/{app_ref}/status")
def update_application_status(
    app_ref: str,
    payload: StatusUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db, write=True)
    app_row = _resolve_application(db, app_ref)
    app_id = int(app_row["loan_application_id"])

    new_status = payload.status.strip().upper()
    if new_status not in VALID_APP_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid status: {new_status}",
        )

    old_status = app_row["status"]
    db.execute(
        text(
            """
            UPDATE loan_applications
            SET status = :new_status,
                assigned_officer_user_id = COALESCE(assigned_officer_user_id, :officer_id),
                updated_at = NOW(3)
            WHERE loan_application_id = :app_id
            """
        ),
        {
            "new_status": new_status,
            "officer_id": current_user.user_id,
            "app_id": app_id,
        },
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
            "reason": (payload.reason or "").strip() or None,
            "uid": current_user.user_id,
        },
    )
    db.commit()

    return {
        "loan_application_id": app_id,
        "application_number": app_row["application_number"],
        "from_status": old_status,
        "status": new_status,
    }


# ---------- Request More Information ----------
@router.post(
    "/applications/{app_ref}/info-requests",
    status_code=status.HTTP_201_CREATED,
)
def create_info_request(
    app_ref: str,
    payload: InfoRequestCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db, write=True)
    app_row = _resolve_application(db, app_ref)
    app_id = int(app_row["loan_application_id"])

    msg = payload.request_message.strip()
    res = db.execute(
        text(
            """
            INSERT INTO loan_information_requests
                (loan_application_id, requested_by_user_id, request_message, due_at, status, created_at)
            VALUES
                (:app_id, :uid, :msg, :due_at, 'OPEN', NOW(3))
            """
        ),
        {
            "app_id": app_id,
            "uid": current_user.user_id,
            "msg": msg,
            "due_at": payload.due_at,
        },
    )

    old_status = app_row["status"]
    db.execute(
        text(
            """
            UPDATE loan_applications
            SET status = 'MORE_INFO_NEEDED',
                assigned_officer_user_id = COALESCE(assigned_officer_user_id, :uid),
                updated_at = NOW(3)
            WHERE loan_application_id = :app_id
            """
        ),
        {"uid": current_user.user_id, "app_id": app_id},
    )

    db.execute(
        text(
            """
            INSERT INTO loan_application_status_history
                (loan_application_id, from_status, to_status, reason, changed_by_user_id, changed_at)
            VALUES
                (:app_id, :from_status, 'MORE_INFO_NEEDED', :reason, :uid, NOW(3))
            """
        ),
        {
            "app_id": app_id,
            "from_status": old_status,
            "reason": f"More information requested: {msg[:250]}",
            "uid": current_user.user_id,
        },
    )

    if app_row.get("member_user_id"):
        db.execute(
            text(
                """
                INSERT INTO notifications
                    (user_id, event_code, notification_type, title, message, target_path, entity_type, entity_id, created_at)
                VALUES
                    (:target_uid, 'LOAN_INFO_REQUESTED', 'WARNING', :title, :msg,
                     '/member/loans/requests', 'loan_application', :app_id, NOW(3))
                """
            ),
            {
                "target_uid": app_row["member_user_id"],
                "title": f"Action needed: {app_row['application_number']}",
                "msg": msg[:950],
                "app_id": app_id,
            },
        )

    db.commit()

    return {
        "loan_information_request_id": res.lastrowid,
        "application_number": app_row["application_number"],
        "status": "MORE_INFO_NEEDED",
    }


# ---------- Appraisal Submission ----------
@router.post(
    "/applications/{app_ref}/appraisals",
    status_code=status.HTTP_201_CREATED,
)
def submit_appraisal(
    app_ref: str,
    payload: AppraisalSubmitRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db, write=True)
    app_row = _resolve_application(db, app_ref)
    app_id = int(app_row["loan_application_id"])

    rec = payload.recommendation.strip().upper()
    if rec not in VALID_RECOMMENDATIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid recommendation. Allowed: {', '.join(sorted(VALID_RECOMMENDATIONS))}",
        )

    max_ver = (
        db.execute(
            text(
                "SELECT COALESCE(MAX(version_number), 0) FROM loan_appraisals WHERE loan_application_id = :app_id"
            ),
            {"app_id": app_id},
        ).scalar()
        or 0
    )
    next_version = int(max_ver) + 1

    res = db.execute(
        text(
            """
            INSERT INTO loan_appraisals
                (loan_application_id, version_number, officer_user_id, recommendation,
                 recommended_amount, recommended_term_months, evidence_summary,
                 policy_notes, model_difference_reason, conditions, submitted_at, created_at)
            VALUES
                (:app_id, :ver, :uid, :rec,
                 :rec_amt, :rec_term, :evidence,
                 :policy_notes, :model_diff, :conditions,
                 CASE WHEN :submit_flag = 1 THEN NOW(3) ELSE NULL END, NOW(3))
            """
        ),
        {
            "app_id": app_id,
            "ver": next_version,
            "uid": current_user.user_id,
            "rec": rec,
            "rec_amt": payload.recommended_amount,
            "rec_term": payload.recommended_term_months,
            "evidence": payload.evidence_summary.strip(),
            "policy_notes": (payload.policy_notes or "").strip() or None,
            "model_diff": (payload.model_difference_reason or "").strip() or None,
            "conditions": (payload.conditions or "").strip() or None,
            "submit_flag": 1 if payload.submit_to_committee else 0,
        },
    )

    new_status = (
        "AWAITING_COMMITTEE" if payload.submit_to_committee else "APPRAISAL_DRAFT"
    )
    old_status = app_row["status"]

    db.execute(
        text(
            """
            UPDATE loan_applications
            SET status = :new_status,
                assigned_officer_user_id = COALESCE(assigned_officer_user_id, :uid),
                updated_at = NOW(3)
            WHERE loan_application_id = :app_id
            """
        ),
        {"new_status": new_status, "uid": current_user.user_id, "app_id": app_id},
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
            "reason": f"Appraisal v{next_version} ({rec}) recorded by officer.",
            "uid": current_user.user_id,
        },
    )

    if payload.submit_to_committee:
        notify_role(
            db,
            "ADMINISTRATOR",
            event_code="APPRAISAL_SUBMITTED_TO_COMMITTEE",
            title=f"Appraisal Sent to Committee ({app_row['application_number']})",
            message=f"{current_user.display_name} submitted appraisal v{next_version} ({rec.replace('_', ' ').title()}) for {app_row['application_number']}.",
            target_path="/admin/loans/committee",
            entity_type="LOAN_APPLICATION",
            entity_id=app_id,
            notification_type="PENDING",
            exclude_user_id=current_user.user_id,
        )

    notify_role(
        db,
        "CREDIT_COMMITTEE",
        event_code="APPRAISAL_SUBMITTED_TO_COMMITTEE",
        title=f"Case Ready for Decision ({app_row['application_number']})",
        message=f"{current_user.display_name} submitted appraisal v{next_version} ({rec.replace('_', ' ').title()}) for {app_row['application_number']}.",
        target_path=f"/committee/cases/{app_row['application_number']}",
        entity_type="LOAN_APPLICATION",
        entity_id=app_id,
        notification_type="PENDING",
        exclude_user_id=current_user.user_id,
    )

    db.commit()

    return {
        "loan_appraisal_id": res.lastrowid,
        "version_number": next_version,
        "application_number": app_row["application_number"],
        "status": new_status,
    }


# ---------- Activity History ----------
@router.get("/applications/{app_ref}/history")
def get_application_history(
    app_ref: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)
    app_row = _resolve_application(db, app_ref)
    app_id = int(app_row["loan_application_id"])

    rows = (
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

    risk_rows = (
        db.execute(
            text(
                """
            SELECT
                ra.risk_assessment_id,
                ra.assessment_status,
                ra.default_probability,
                ra.risk_tier,
                ra.assessed_at,
                COALESCE(mm.model_version, mm.model_name) AS model_version
            FROM risk_assessments ra
            LEFT JOIN ml_models mm ON mm.ml_model_id = ra.ml_model_id
            WHERE ra.loan_application_id = :app_id
            ORDER BY ra.assessed_at DESC, ra.risk_assessment_id DESC
            """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .all()
    )

    history_items = [
        {
            "id": r["status_history_id"],
            "from_status": r["from_status"],
            "to_status": r["to_status"],
            "reason": r["reason"],
            "actor_name": r["changed_by_name"] or "System",
            "changed_by_name": r["changed_by_name"] or "System",
            "changed_at": _iso(r["changed_at"]),
        }
        for r in rows
    ]

    return {
        "application_number": app_row["application_number"],
        "items": history_items,
        "status_history": history_items,
        "risk_assessments": [
            {
                "risk_assessment_id": r["risk_assessment_id"],
                "assessment_status": r["assessment_status"],
                "default_probability": _to_float(r["default_probability"])
                if r["default_probability"] is not None
                else None,
                "risk_tier": r["risk_tier"],
                "model_version": r["model_version"],
                "assessed_at": _iso(r["assessed_at"]),
            }
            for r in risk_rows
        ],
    }


