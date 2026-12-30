import json

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User

from .common import (
    _full_name,
    _iso,
    _require_officer,
    _resolve_application,
    _to_float,
)

router = APIRouter()

# ---------- Risk Assessments ----------
@router.get("/risk-assessments")
def list_risk_assessments(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)

    rows = (
        db.execute(
            text(
                """
            SELECT
                ra.risk_assessment_id,
                ra.loan_application_id,
                ra.assessment_status,
                ra.default_probability,
                ra.risk_tier,
                ra.suggested_amount,
                ra.policy_cap_amount,
                ra.error_message_safe,
                ra.assessed_at,
                la.application_number,
                la.requested_amount,
                la.status AS application_status,
                m.member_number,
                m.first_name,
                m.middle_name,
                m.last_name,
                lp.product_name,
                mm.model_name,
                mm.model_version,
                mm.algorithm_name
            FROM risk_assessments ra
            JOIN loan_applications la ON la.loan_application_id = ra.loan_application_id
            JOIN members m ON m.member_id = la.member_id
            JOIN loan_product_versions lpv ON lpv.loan_product_version_id = la.loan_product_version_id
            JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
            LEFT JOIN ml_models mm ON mm.ml_model_id = ra.ml_model_id
            ORDER BY ra.assessed_at DESC, ra.risk_assessment_id DESC
            LIMIT 200
            """
            )
        )
        .mappings()
        .all()
    )

    return {
        "items": [
            {
                "risk_assessment_id": r["risk_assessment_id"],
                "loan_application_id": r["loan_application_id"],
                "application_number": r["application_number"],
                "member_number": r["member_number"],
                "member_name": _full_name(
                    r["first_name"], r["middle_name"], r["last_name"]
                ),
                "product_name": r["product_name"],
                "requested_amount": _to_float(r["requested_amount"]),
                "application_status": r["application_status"],
                "assessment_status": r["assessment_status"],
                "default_probability": _to_float(r["default_probability"])
                if r["default_probability"] is not None
                else None,
                "risk_tier": r["risk_tier"],
                "suggested_amount": _to_float(r["suggested_amount"])
                if r["suggested_amount"] is not None
                else None,
                "policy_cap_amount": _to_float(r["policy_cap_amount"])
                if r["policy_cap_amount"] is not None
                else None,
                "model_name": r["model_name"],
                "model_version": r["model_version"],
                "algorithm_name": r["algorithm_name"],
                "error_message_safe": r["error_message_safe"],
                "assessed_at": _iso(r["assessed_at"]),
            }
            for r in rows
        ]
    }


@router.get("/applications/{app_ref}/risk")
def get_application_risk(
    app_ref: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_officer(current_user, db)
    app_row = _resolve_application(db, app_ref)
    app_id = int(app_row["loan_application_id"])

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
                ra.input_cutoff_at,
                ra.feature_schema_version,
                ra.error_code,
                ra.error_message_safe,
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

    if not ra:
        return {
            "application_number": app_row["application_number"],
            "requested_amount": _to_float(app_row["requested_amount"]),
            "assessment": None,
            "factors": [],
            "features": [],
        }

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

    features = (
        db.execute(
            text(
                """
            SELECT feature_code, feature_type, numeric_value, text_value, boolean_value, date_value
            FROM risk_assessment_features
            WHERE risk_assessment_id = :ra_id
            ORDER BY feature_code ASC
            """
            ),
            {"ra_id": ra["risk_assessment_id"]},
        )
        .mappings()
        .all()
    )

    return {
        "application_number": app_row["application_number"],
        "requested_amount": _to_float(app_row["requested_amount"]),
        "assessment": {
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
            "input_cutoff_at": _iso(ra["input_cutoff_at"]),
            "feature_schema_version": ra["feature_schema_version"],
            "error_code": ra["error_code"],
            "error_message_safe": ra["error_message_safe"],
            "assessed_at": _iso(ra["assessed_at"]),
            "model_name": ra["model_name"],
            "model_version": ra["model_version"],
            "algorithm_name": ra["algorithm_name"],
        },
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
        "features": [
            {
                "feature_code": ft["feature_code"],
                "feature_type": ft["feature_type"],
                "numeric_value": _to_float(ft["numeric_value"])
                if ft["numeric_value"] is not None
                else None,
                "text_value": ft["text_value"],
                "boolean_value": ft["boolean_value"],
                "date_value": _iso(ft["date_value"]),
            }
            for ft in features
        ],
    }


