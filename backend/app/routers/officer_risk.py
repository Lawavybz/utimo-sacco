import json
import os
import urllib.error
import urllib.request
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.routers.auth import get_current_user
from app.db.session import get_db
from app.core.notifications import notify_role

router = APIRouter(prefix="/api/officer", tags=["Officer Risk Assessment"])

ML_SERVICE_URL = os.getenv("ML_SERVICE_URL", "http://127.0.0.1:8001").rstrip("/")
ML_TIMEOUT_SECONDS = float(os.getenv("ML_TIMEOUT_SECONDS", "10"))


def _require_staff(current_user: Any) -> int:
    user_type = (
        current_user.get("user_type")
        if isinstance(current_user, dict)
        else getattr(current_user, "user_type", None)
    )
    user_id = (
        current_user.get("user_id")
        if isinstance(current_user, dict)
        else getattr(current_user, "user_id", None)
    )
    if str(user_type or "").upper() != "STAFF" or not user_id:
        raise HTTPException(status_code=403, detail="Staff access required.")
    return int(user_id)


def _fetch_application(db: Session, app_ref: str) -> dict:
    if app_ref.isdigit():
        row = (
            db.execute(
                text(
                    """
                SELECT la.loan_application_id, la.application_number, la.member_id,
                       la.requested_amount, la.requested_term_months,
                       la.declared_monthly_income, la.loan_product_version_id,
                       m.joined_on,
                       COALESCE(lpv.maximum_savings_multiplier, 3.0) AS savings_multiplier
                FROM loan_applications la
                JOIN members m ON m.member_id = la.member_id
                LEFT JOIN loan_product_versions lpv
                  ON lpv.loan_product_version_id = la.loan_product_version_id
                WHERE la.loan_application_id = :ref
                LIMIT 1
                """
                ),
                {"ref": int(app_ref)},
            )
            .mappings()
            .first()
        )
    else:
        row = (
            db.execute(
                text(
                    """
                SELECT la.loan_application_id, la.application_number, la.member_id,
                       la.requested_amount, la.requested_term_months,
                       la.declared_monthly_income, la.loan_product_version_id,
                       m.joined_on,
                       COALESCE(lpv.maximum_savings_multiplier, 3.0) AS savings_multiplier
                FROM loan_applications la
                JOIN members m ON m.member_id = la.member_id
                LEFT JOIN loan_product_versions lpv
                  ON lpv.loan_product_version_id = la.loan_product_version_id
                WHERE la.application_number = :ref
                LIMIT 1
                """
                ),
                {"ref": app_ref},
            )
            .mappings()
            .first()
        )

    if not row:
        raise HTTPException(
            status_code=404, detail=f"Application '{app_ref}' not found."
        )
    return dict(row)


def _extract_non_pii_features(db: Session, app_row: dict) -> dict:
    member_id = int(app_row["member_id"])
    app_id = int(app_row["loan_application_id"])

    joined_on = app_row.get("joined_on")
    tenure_months: Optional[float] = None
    if joined_on:
        today = datetime.now(timezone.utc).date()
        tenure_months = max(0.0, round((today - joined_on).days / 30.44, 1))

    # Savings & share capital from v_member_account_balances
    balances = (
        db.execute(
            text(
                """
            SELECT sp.account_type, COALESCE(SUM(v.current_balance), 0) AS total_balance
            FROM v_member_account_balances v
            JOIN savings_products sp ON sp.savings_product_id = v.savings_product_id
            WHERE v.member_id = :member_id
            GROUP BY sp.account_type
            """
            ),
            {"member_id": member_id},
        )
        .mappings()
        .all()
    )

    savings_balance = 0.0
    share_capital = 0.0
    for b in balances:
        if b["account_type"] == "NORMAL_SAVINGS":
            savings_balance = float(b["total_balance"] or 0.0)
        elif b["account_type"] == "SHARE_CAPITAL":
            share_capital = float(b["total_balance"] or 0.0)

    # Average monthly contributions (last 180 days)
    contrib_total = (
        db.execute(
            text(
                """
            SELECT COALESCE(SUM(amount), 0)
            FROM financial_transactions
            WHERE member_id = :member_id
              AND status = 'POSTED'
              AND transaction_type = 'CONTRIBUTION'
              AND transaction_date >= DATE_SUB(NOW(), INTERVAL 180 DAY)
            """
            ),
            {"member_id": member_id},
        ).scalar()
        or 0.0
    )
    monthly_contribution_avg = (
        round(float(contrib_total) / 6.0, 2) if contrib_total else None
    )

    # Active matatu vehicles linked to member
    vehicle_count = (
        db.execute(
            text(
                """
            SELECT COUNT(DISTINCT vehicle_id)
            FROM member_vehicle_roles
            WHERE member_id = :member_id
              AND (valid_to IS NULL OR valid_to >= CURDATE())
            """
            ),
            {"member_id": member_id},
        ).scalar()
        or 0
    )

    # Missed vehicle daily dues in the last 90 days
    missed_days_90d = (
        db.execute(
            text(
                """
            SELECT COUNT(*)
            FROM vehicle_daily_dues d
            JOIN member_vehicle_roles mvr ON mvr.vehicle_id = d.vehicle_id
            WHERE mvr.member_id = :member_id
              AND (mvr.valid_to IS NULL OR mvr.valid_to >= CURDATE())
              AND d.due_date >= DATE_SUB(CURDATE(), INTERVAL 90 DAY)
              AND d.due_date < CURDATE()
              AND d.status IN ('DUE', 'PARTIALLY_PAID')
            """
            ),
            {"member_id": member_id},
        ).scalar()
        or 0
    )

    # Active loans & estimated remaining principal
    loan_stats = (
        db.execute(
            text(
                """
            SELECT
                COUNT(*) AS active_count,
                COALESCE(SUM(GREATEST(l.principal_approved - COALESCE(r.principal_repaid, 0), 0)), 0) AS existing_balance,
                COALESCE(SUM(CASE WHEN l.status IN ('IN_ARREARS', 'DEFAULTED')
                                  THEN GREATEST(l.principal_approved - COALESCE(r.principal_repaid, 0), 0)
                                  ELSE 0 END), 0) AS arrears_balance
            FROM loans l
            LEFT JOIN v_loan_repayment_totals r ON r.loan_id = l.loan_id
            WHERE l.member_id = :member_id
              AND l.status IN ('ACTIVE', 'IN_ARREARS', 'DEFAULTED')
            """
            ),
            {"member_id": member_id},
        )
        .mappings()
        .first()
    )

    max_dpd = (
        db.execute(
            text(
                """
            SELECT COALESCE(MAX(e.days_past_due), 0)
            FROM loan_default_events e
            JOIN loans l ON l.loan_id = e.loan_id
            WHERE l.member_id = :member_id
            """
            ),
            {"member_id": member_id},
        ).scalar()
        or 0
    )

    guarantor_count = (
        db.execute(
            text(
                """
            SELECT COUNT(*)
            FROM loan_application_guarantors
            WHERE loan_application_id = :app_id
              AND status IN ('PENDING', 'ACCEPTED')
            """
            ),
            {"app_id": app_id},
        ).scalar()
        or 0
    )

    return {
        "tenure_months": tenure_months,
        "savings_balance": round(savings_balance, 2),
        "share_capital": round(share_capital, 2),
        "monthly_contribution_avg": monthly_contribution_avg,
        "missed_contribution_days_90d": float(missed_days_90d),
        "vehicle_count": float(vehicle_count),
        "active_loans_count": float(loan_stats["active_count"] or 0),
        "existing_loan_balance": round(float(loan_stats["existing_balance"] or 0.0), 2),
        "current_arrears_amount": round(float(loan_stats["arrears_balance"] or 0.0), 2),
        "max_days_past_due_history": float(max_dpd),
        "requested_amount": float(app_row["requested_amount"]),
        "requested_term_months": float(app_row["requested_term_months"]),
        "declared_monthly_income": (
            float(app_row["declared_monthly_income"])
            if app_row.get("declared_monthly_income") is not None
            else None
        ),
        "guarantor_count": float(guarantor_count),
        "savings_multiplier": float(app_row.get("savings_multiplier") or 3.0),
    }


def _ensure_ml_model_row(db: Session, ml_resp: dict, user_id: int) -> int:
    model_name = ml_resp.get("model_name") or "utimo_default_pd"
    model_version = ml_resp.get("model_version") or "Utimo-PD-v1.0.0"

    existing_id = db.execute(
        text(
            """
            SELECT ml_model_id FROM ml_models
            WHERE model_name = :name AND model_version = :ver
            LIMIT 1
            """
        ),
        {"name": model_name, "ver": model_version},
    ).scalar()

    if existing_id:
        return int(existing_id)

    res = db.execute(
        text(
            """
            INSERT INTO ml_models (
                model_name, model_version, algorithm_name, feature_schema_version,
                artifact_uri, training_data_version, default_threshold, status,
                registered_by_user_id
            ) VALUES (
                :name, :ver, :algo, :fs, :uri, :data_ver, :thresh, 'ACTIVE', :uid
            )
            """
        ),
        {
            "name": model_name,
            "ver": model_version,
            "algo": ml_resp.get("algorithm_name") or "LogisticRegression",
            "fs": ml_resp.get("feature_schema_version") or "fs-v1.0",
            "uri": "ml_service/artifacts/model.joblib",
            "data_ver": "utimo-synth-v1.0",
            "thresh": 0.35,
            "uid": user_id,
        },
    )
    return int(res.lastrowid)


@router.post("/applications/{app_ref}/risk/refresh")
def refresh_risk_assessment(
    app_ref: str,
    db: Session = Depends(get_db),
    current_user: Any = Depends(get_current_user),
):
    user_id = _require_staff(current_user)
    app_row = _fetch_application(db, app_ref)
    app_id = int(app_row["loan_application_id"])
    features = _extract_non_pii_features(db, app_row)

    req_body = json.dumps(features).encode("utf-8")
    req = urllib.request.Request(
        url=f"{ML_SERVICE_URL}/predict",
        data=req_body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=ML_TIMEOUT_SECONDS) as resp:
            ml_resp = json.loads(resp.read().decode("utf-8"))
    except (
        urllib.error.URLError,
        urllib.error.HTTPError,
        TimeoutError,
        OSError,
    ) as exc:
        # Persist FAILED/UNAVAILABLE audit record instead of defaulting to low risk
        db.execute(
            text(
                """
                INSERT INTO risk_assessments (
                    loan_application_id, requested_by_user_id, assessment_status,
                    risk_tier, input_cutoff_at, error_code, error_message_safe,
                    features_snapshot
                ) VALUES (
                    :app_id, :uid, 'UNAVAILABLE', 'UNCLASSIFIED', NOW(3),
                    'ML_SERVICE_UNAVAILABLE', :err, :snap
                )
                """
            ),
            {
                "app_id": app_id,
                "uid": user_id,
                "err": f"ML scoring service unavailable: {type(exc).__name__}",
                "snap": json.dumps(features),
            },
        )

        notify_role(
            db,
            "ADMINISTRATOR",
            event_code="ML_SERVICE_UNAVAILABLE",
            title=f"ML Risk Service Unavailable ({app_row['application_number']})",
            message=f"Scoring failed for {app_row['application_number']}: {type(exc).__name__}. No risk score was assigned.",
            target_path="/admin/settings",
            entity_type="LOAN_APPLICATION",
            entity_id=app_id,
            notification_type="WARNING",
        )

        db.commit()
        raise HTTPException(
            status_code=503,
            detail="ML scoring service is currently unavailable. No risk score was assigned.",
        )

    ml_model_id = _ensure_ml_model_row(db, ml_resp, user_id)

    insert_res = db.execute(
        text(
            """
            INSERT INTO risk_assessments (
                loan_application_id, ml_model_id, requested_by_user_id,
                assessment_status, default_probability, risk_tier,
                suggested_amount, policy_cap_amount, input_cutoff_at,
                feature_schema_version, features_snapshot, raw_response
            ) VALUES (
                :app_id, :model_id, :uid, :status, :prob, :tier,
                :suggested, :cap, NOW(3), :fs, :snap, :raw
            )
            """
        ),
        {
            "app_id": app_id,
            "model_id": ml_model_id,
            "uid": user_id,
            "status": ml_resp.get("assessment_status") or "COMPLETE",
            "prob": ml_resp.get("default_probability"),
            "tier": ml_resp.get("risk_tier") or "UNCLASSIFIED",
            "suggested": ml_resp.get("suggested_amount"),
            "cap": ml_resp.get("policy_cap_amount"),
            "fs": ml_resp.get("feature_schema_version") or "fs-v1.0",
            "snap": json.dumps(ml_resp.get("features_snapshot") or features),
            "raw": json.dumps(ml_resp),
        },
    )
    risk_assessment_id = int(insert_res.lastrowid)

    for factor in ml_resp.get("factors") or []:
        db.execute(
            text(
                """
                INSERT INTO risk_assessment_factors (
                    risk_assessment_id, factor_code, display_label,
                    contribution_value, direction, rank_order, explanation_text
                ) VALUES (
                    :raid, :code, :label, :val, :dir, :rank, :expl
                )
                """
            ),
            {
                "raid": risk_assessment_id,
                "code": factor["factor_code"],
                "label": factor["label"],
                "val": factor["impact"],
                "dir": factor["direction"],
                "rank": factor["rank_order"],
                "expl": factor.get("explanation_text"),
            },
        )

    db.commit()

    return {
        "risk_assessment_id": risk_assessment_id,
        "requested_amount": float(app_row["requested_amount"]),
        "latest_assessment": {
            "risk_assessment_id": risk_assessment_id,
            "assessment_status": ml_resp.get("assessment_status"),
            "default_probability": ml_resp.get("default_probability"),
            "risk_tier": ml_resp.get("risk_tier"),
            "recommended_amount": ml_resp.get("suggested_amount"),
            "policy_cap_amount": ml_resp.get("policy_cap_amount"),
            "baseline_probability": ml_resp.get("baseline_probability"),
            "model_version": ml_resp.get("model_version"),
            "data_quality": ml_resp.get("data_quality"),
            "missing_fields": ml_resp.get("missing_fields") or [],
            "assessed_at": datetime.now(timezone.utc).isoformat(),
            "factors": ml_resp.get("factors") or [],
        },
    }
