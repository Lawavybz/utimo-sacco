import json
from pathlib import Path
from typing import Optional

import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
ARTIFACTS_DIR = BASE_DIR / "artifacts"
MODEL_PATH = ARTIFACTS_DIR / "model.joblib"
METADATA_PATH = ARTIFACTS_DIR / "metadata.json"

FEATURE_LABELS = {
    "tenure_months": "Membership Tenure (Months)",
    "savings_balance": "Savings Balance (KSh)",
    "share_capital": "Share Capital (KSh)",
    "monthly_contribution_avg": "Avg Monthly Contribution (KSh)",
    "missed_contribution_days_90d": "Missed Contribution Days (90d)",
    "vehicle_count": "Active Matatu Vehicles",
    "active_loans_count": "Concurrent Active Loans",
    "existing_loan_balance": "Existing Loan Balance (KSh)",
    "current_arrears_amount": "Current Arrears (KSh)",
    "max_days_past_due_history": "Max Days Past Due (History)",
    "requested_amount": "Requested Loan Amount (KSh)",
    "requested_term_months": "Requested Term (Months)",
    "declared_monthly_income": "Declared Monthly Income (KSh)",
    "guarantor_count": "Number of Guarantors",
    "loan_to_savings_ratio": "Loan-to-Savings Ratio",
    "debt_service_ratio": "Combined Debt-Service Ratio",
}

app = FastAPI(
    title="Utimo SACCO ML Scoring Service",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

model = None
metadata = {}


def load_artifacts() -> None:
    global model, metadata
    if not MODEL_PATH.exists() or not METADATA_PATH.exists():
        raise RuntimeError(
            "Model artifacts not found. Run `python train.py` inside ml_service/ first."
        )
    model = joblib.load(MODEL_PATH)
    metadata = json.loads(METADATA_PATH.read_text(encoding="utf-8"))


@app.on_event("startup")
def on_startup() -> None:
    load_artifacts()


class PredictionRequest(BaseModel):
    """Minimized, non-PII features only (never send names, phones, emails, or National IDs)."""

    tenure_months: Optional[float] = Field(default=None, ge=0)
    savings_balance: Optional[float] = Field(default=None, ge=0)
    share_capital: Optional[float] = Field(default=None, ge=0)
    monthly_contribution_avg: Optional[float] = Field(default=None, ge=0)
    missed_contribution_days_90d: Optional[float] = Field(default=None, ge=0)
    vehicle_count: Optional[float] = Field(default=None, ge=0)
    active_loans_count: Optional[float] = Field(default=None, ge=0)
    existing_loan_balance: Optional[float] = Field(default=None, ge=0)
    current_arrears_amount: Optional[float] = Field(default=None, ge=0)
    max_days_past_due_history: Optional[float] = Field(default=None, ge=0)
    requested_amount: float = Field(..., gt=0)
    requested_term_months: float = Field(..., gt=0)
    declared_monthly_income: Optional[float] = Field(default=None, ge=0)
    guarantor_count: Optional[float] = Field(default=None, ge=0)
    loan_to_savings_ratio: Optional[float] = Field(default=None, ge=0)
    debt_service_ratio: Optional[float] = Field(default=None, ge=0)
    # Optional policy parameter from loan_product_versions
    savings_multiplier: float = Field(default=3.0, gt=0)


def classify_risk_tier(prob: float) -> str:
    tiers = metadata.get("risk_tiers", {"LOW_MAX": 0.12, "MEDIUM_MAX": 0.25})
    if prob < float(tiers["LOW_MAX"]):
        return "LOW"
    if prob < float(tiers["MEDIUM_MAX"]):
        return "MEDIUM"
    return "HIGH"


def compute_policy_and_suggestion(
    requested_amount: float,
    savings_balance: float,
    multiplier: float,
    prob: float,
) -> tuple[float, float]:
    policy_cap = round(max(savings_balance * multiplier, 0.0), 2)
    capped_request = (
        min(requested_amount, policy_cap) if policy_cap > 0 else requested_amount
    )

    if prob < 0.12:
        suggested = capped_request
    elif prob < 0.25:
        suggested = round(capped_request * 0.90, -2)
    else:
        suggested = round(capped_request * 0.70, -2)

    return policy_cap, max(suggested, 0.0)


def explain_prediction(df_row: pd.DataFrame, prob: float) -> list[dict]:
    """Return top directional feature contributions aligned with risk_assessment_factors."""
    feature_cols = metadata["feature_columns"]
    clf = model.named_steps.get("clf")
    imputer = model.named_steps.get("imputer")
    scaler = model.named_steps.get("scaler")

    X_imp = (
        imputer.transform(df_row[feature_cols])
        if imputer is not None
        else df_row[feature_cols].to_numpy()
    )

    raw_impacts: Optional[np.ndarray] = None

    # Exact linear log-odds contribution mapped to probability delta around p
    if clf is not None and hasattr(clf, "coef_") and scaler is not None:
        X_scaled = scaler.transform(X_imp)
        logit_contrib = clf.coef_[0] * X_scaled[0]
        raw_impacts = prob * (1.0 - prob) * logit_contrib
    else:
        # Automatic fallback to SHAP TreeExplainer for RandomForest / Boosting models
        try:
            import shap

            explainer = shap.TreeExplainer(clf)
            shap_vals = explainer.shap_values(X_imp)
            if isinstance(shap_vals, list):
                raw_impacts = np.array(shap_vals[1][0], dtype=float)
            elif getattr(shap_vals, "ndim", 0) == 3:
                raw_impacts = np.array(shap_vals[0, :, 1], dtype=float)
            else:
                raw_impacts = np.array(shap_vals[0], dtype=float)
        except Exception:
            raw_impacts = None

    if raw_impacts is None:
        return []

    factors = []
    for idx, col in enumerate(feature_cols):
        val = float(df_row.iloc[0][col]) if pd.notna(df_row.iloc[0][col]) else None
        impact = float(raw_impacts[idx])
        if abs(impact) < 0.001:
            continue

        if col in ("loan_to_savings_ratio", "debt_service_ratio") and val is not None:
            label = f"{FEATURE_LABELS[col]} ({val:.2f})"
        elif val is not None and col in (
            "savings_balance",
            "share_capital",
            "existing_loan_balance",
            "current_arrears_amount",
            "requested_amount",
        ):
            label = f"{FEATURE_LABELS[col]} ({val:,.0f})"
        elif val is not None:
            label = f"{FEATURE_LABELS[col]} ({val:g})"
        else:
            label = FEATURE_LABELS.get(col, col)

        factors.append(
            {
                "factor_code": col,
                "label": label,
                "impact": round(impact, 6),
                "direction": "INCREASES_RISK" if impact > 0 else "REDUCES_RISK",
                "explanation_text": (
                    f"{label} pushed estimated default risk {'up' if impact > 0 else 'down'} "
                    f"by {abs(impact) * 100:.1f} percentage points."
                ),
            }
        )

    factors.sort(key=lambda f: abs(f["impact"]), reverse=True)
    top = factors[:6]
    for rank, item in enumerate(top, start=1):
        item["rank_order"] = rank
    return top


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "model_name": metadata.get("model_name"),
        "model_version": metadata.get("model_version"),
        "algorithm_name": metadata.get("algorithm_name"),
        "feature_schema_version": metadata.get("feature_schema_version"),
        "baseline_probability": metadata.get("baseline_probability"),
    }


@app.get("/metadata")
def get_metadata() -> dict:
    if not metadata:
        raise HTTPException(status_code=503, detail="Model metadata not loaded.")
    return metadata


@app.post("/predict")
def predict(payload: PredictionRequest) -> dict:
    if model is None:
        raise HTTPException(status_code=503, detail="Model not loaded.")

    feature_cols = metadata["feature_columns"]
    medians = metadata.get("feature_medians", {})

    raw_dict = payload.model_dump(exclude={"savings_multiplier"})
    missing_fields = [
        col
        for col in feature_cols
        if raw_dict.get(col) is None
        and col not in ("loan_to_savings_ratio", "debt_service_ratio")
    ]

    # Compute derived ratios automatically when source inputs are available
    savings = raw_dict.get("savings_balance")
    income = raw_dict.get("declared_monthly_income")
    existing_bal = raw_dict.get("existing_loan_balance") or 0.0

    if raw_dict.get("loan_to_savings_ratio") is None and savings and savings > 0:
        raw_dict["loan_to_savings_ratio"] = round(
            raw_dict["requested_amount"] / savings, 4
        )
    elif raw_dict.get("loan_to_savings_ratio") is None:
        missing_fields.append("loan_to_savings_ratio")

    if raw_dict.get("debt_service_ratio") is None and income and income > 0:
        est_installment = (
            raw_dict["requested_amount"] / raw_dict["requested_term_months"]
        ) * 1.12
        existing_installment = (existing_bal / 12.0) * 1.08
        raw_dict["debt_service_ratio"] = round(
            (est_installment + existing_installment) / income, 4
        )
    elif raw_dict.get("debt_service_ratio") is None:
        missing_fields.append("debt_service_ratio")

    # Prepare row with medians for imputation while flagging missing inputs transparently
    row = {
        col: (
            raw_dict[col] if raw_dict.get(col) is not None else medians.get(col, np.nan)
        )
        for col in feature_cols
    }
    df_row = pd.DataFrame([row], columns=feature_cols)

    prob = float(model.predict_proba(df_row)[0, 1])
    prob = max(0.0, min(1.0, prob))
    risk_tier = classify_risk_tier(prob)

    policy_cap, suggested_amount = compute_policy_and_suggestion(
        requested_amount=payload.requested_amount,
        savings_balance=float(
            savings if savings is not None else medians.get("savings_balance", 0.0)
        ),
        multiplier=payload.savings_multiplier,
        prob=prob,
    )

    factors = explain_prediction(df_row, prob)
    data_quality = "Incomplete" if missing_fields else "Complete"

    return {
        "assessment_status": "INCOMPLETE" if missing_fields else "COMPLETE",
        "default_probability": round(prob, 6),
        "risk_tier": risk_tier,
        "suggested_amount": suggested_amount,
        "policy_cap_amount": policy_cap,
        "baseline_probability": metadata.get("baseline_probability"),
        "model_name": metadata.get("model_name"),
        "model_version": metadata.get("model_version"),
        "algorithm_name": metadata.get("algorithm_name"),
        "feature_schema_version": metadata.get("feature_schema_version"),
        "data_quality": data_quality,
        "missing_fields": missing_fields,
        "factors": factors,
        "features_snapshot": {
            k: (None if pd.isna(v) else float(v)) for k, v in row.items()
        },
    }
