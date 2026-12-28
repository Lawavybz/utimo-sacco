import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
ARTIFACTS_DIR = BASE_DIR / "artifacts"
DATA_DIR.mkdir(parents=True, exist_ok=True)
ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

MODEL_NAME = "utimo_default_pd"
MODEL_VERSION = "Utimo-PD-v1.0.0"
FEATURE_SCHEMA_VERSION = "fs-v1.0"
TRAINING_DATA_VERSION = "utimo-synth-v1.0"

FEATURE_COLUMNS = [
    "tenure_months",
    "savings_balance",
    "share_capital",
    "monthly_contribution_avg",
    "missed_contribution_days_90d",
    "vehicle_count",
    "active_loans_count",
    "existing_loan_balance",
    "current_arrears_amount",
    "max_days_past_due_history",
    "requested_amount",
    "requested_term_months",
    "declared_monthly_income",
    "guarantor_count",
    "loan_to_savings_ratio",
    "debt_service_ratio",
]


def generate_synthetic_matatu_sacco_data(
    n_rows: int = 3000, seed: int = 42
) -> pd.DataFrame:
    rng = np.random.default_rng(seed)

    tenure_months = rng.integers(3, 96, size=n_rows)
    vehicle_count = rng.choice([1, 2, 3, 4], size=n_rows, p=[0.62, 0.25, 0.09, 0.04])

    # Daily matatu contributions ~KSh 1,000/day/vehicle (~22–26 active days/month minus garage days)
    missed_contribution_days_90d = np.clip(
        rng.poisson(lam=4.5, size=n_rows) + rng.integers(0, 6, size=n_rows), 0, 45
    )
    monthly_active_days = np.clip(26 - missed_contribution_days_90d / 3.0, 10, 26)
    daily_rate = rng.normal(1000, 120, size=n_rows).clip(700, 1400)
    monthly_contribution_avg = np.round(
        monthly_active_days * daily_rate * (0.65 + 0.35 * vehicle_count), 2
    )

    savings_balance = np.round(
        np.clip(
            monthly_contribution_avg
            * tenure_months
            * rng.uniform(0.25, 0.60, size=n_rows),
            15000,
            2500000,
        ),
        2,
    )
    share_capital = np.round(
        np.clip(savings_balance * rng.uniform(0.15, 0.38, size=n_rows), 5000, 600000), 2
    )

    active_loans_count = rng.choice([0, 1, 2], size=n_rows, p=[0.52, 0.38, 0.10])
    existing_loan_balance = np.where(
        active_loans_count > 0,
        np.round(savings_balance * rng.uniform(0.15, 1.35, size=n_rows), 2),
        0.0,
    )
    has_arrears = (active_loans_count > 0) & (rng.random(n_rows) < 0.24)
    current_arrears_amount = np.where(
        has_arrears,
        np.round(existing_loan_balance * rng.uniform(0.05, 0.35, size=n_rows), 2),
        0.0,
    )
    max_days_past_due_history = np.where(
        has_arrears,
        rng.integers(5, 75, size=n_rows),
        rng.choice([0, 0, 0, 3, 7, 14, 28], size=n_rows),
    )

    requested_amount = np.round(
        np.clip(savings_balance * rng.uniform(0.5, 3.4, size=n_rows), 20000, 1800000),
        -2,
    )
    requested_term_months = rng.choice(
        [6, 12, 18, 24, 36], size=n_rows, p=[0.10, 0.28, 0.24, 0.26, 0.12]
    )

    declared_monthly_income = np.round(
        np.clip(
            monthly_contribution_avg * rng.uniform(1.8, 3.6, size=n_rows), 25000, 450000
        ),
        -2,
    )
    guarantor_count = rng.choice([0, 1, 2, 3], size=n_rows, p=[0.06, 0.24, 0.56, 0.14])

    loan_to_savings_ratio = np.round(
        requested_amount / np.maximum(savings_balance, 1.0), 4
    )
    # Approximate monthly installment (12% p.a. reducing balance proxy)
    est_monthly_installment = (requested_amount / requested_term_months) * 1.12
    existing_installment = (existing_loan_balance / 12.0) * 1.08
    debt_service_ratio = np.round(
        (est_monthly_installment + existing_installment)
        / np.maximum(declared_monthly_income, 1.0),
        4,
    )

    # Realistic latent log-odds for 60+ days past due default
    logit = (
        -2.35
        + 0.045 * missed_contribution_days_90d
        + 0.040 * max_days_past_due_history
        + 0.000018 * current_arrears_amount
        + 1.65 * np.maximum(debt_service_ratio - 0.35, 0.0)
        + 0.42 * np.maximum(loan_to_savings_ratio - 2.0, 0.0)
        + 0.32 * active_loans_count
        - 0.018 * np.minimum(tenure_months, 60)
        - 0.22 * guarantor_count
        - 0.18 * np.minimum(vehicle_count, 3)
        + rng.normal(0, 0.45, size=n_rows)
    )
    prob = 1.0 / (1.0 + np.exp(-logit))
    is_defaulted = (rng.random(n_rows) < prob).astype(int)

    df = pd.DataFrame(
        {
            "tenure_months": tenure_months,
            "savings_balance": savings_balance,
            "share_capital": share_capital,
            "monthly_contribution_avg": monthly_contribution_avg,
            "missed_contribution_days_90d": missed_contribution_days_90d,
            "vehicle_count": vehicle_count,
            "active_loans_count": active_loans_count,
            "existing_loan_balance": existing_loan_balance,
            "current_arrears_amount": current_arrears_amount,
            "max_days_past_due_history": max_days_past_due_history,
            "requested_amount": requested_amount,
            "requested_term_months": requested_term_months,
            "declared_monthly_income": declared_monthly_income,
            "guarantor_count": guarantor_count,
            "loan_to_savings_ratio": loan_to_savings_ratio,
            "debt_service_ratio": debt_service_ratio,
            "is_defaulted": is_defaulted,
        }
    )
    return df


def evaluate_model(name: str, model, X_test, y_test, threshold: float = 0.35) -> dict:
    probs = model.predict_proba(X_test)[:, 1]
    preds = (probs >= threshold).astype(int)
    return {
        "algorithm": name,
        "roc_auc": round(float(roc_auc_score(y_test, probs)), 4),
        "pr_auc": round(float(average_precision_score(y_test, probs)), 4),
        "precision": round(float(precision_score(y_test, preds, zero_division=0)), 4),
        "recall": round(float(recall_score(y_test, preds, zero_division=0)), 4),
        "f1": round(float(f1_score(y_test, preds, zero_division=0)), 4),
        "brier_score": round(float(brier_score_loss(y_test, probs)), 4),
    }


def main():
    df = generate_synthetic_matatu_sacco_data()
    csv_path = DATA_DIR / "utimo_synthetic_loans.csv"
    df.to_csv(csv_path, index=False)

    X = df[FEATURE_COLUMNS]
    y = df["is_defaulted"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=42, stratify=y
    )

    candidates = {
        "LogisticRegression": Pipeline(
            steps=[
                ("imputer", SimpleImputer(strategy="median")),
                ("scaler", StandardScaler()),
                (
                    "clf",
                    LogisticRegression(
                        max_iter=1000, class_weight="balanced", random_state=42
                    ),
                ),
            ]
        ),
        "RandomForest": Pipeline(
            steps=[
                ("imputer", SimpleImputer(strategy="median")),
                (
                    "clf",
                    RandomForestClassifier(
                        n_estimators=250,
                        max_depth=8,
                        min_samples_leaf=10,
                        class_weight="balanced",
                        random_state=42,
                        n_jobs=-1,
                    ),
                ),
            ]
        ),
        "HistGradientBoosting": Pipeline(
            steps=[
                ("imputer", SimpleImputer(strategy="median")),
                (
                    "clf",
                    HistGradientBoostingClassifier(
                        max_iter=200,
                        learning_rate=0.05,
                        max_depth=5,
                        min_samples_leaf=20,
                        random_state=42,
                    ),
                ),
            ]
        ),
    }

    results = []
    fitted = {}
    for name, pipeline in candidates.items():
        pipeline.fit(X_train, y_train)
        metrics = evaluate_model(name, pipeline, X_test, y_test)
        results.append(metrics)
        fitted[name] = pipeline
        print(
            f"{name:22s} | AUC={metrics['roc_auc']:.4f} | PR-AUC={metrics['pr_auc']:.4f} | F1={metrics['f1']:.4f} | Brier={metrics['brier_score']:.4f}"
        )

    # Pick the best model by ROC-AUC
    best_result = max(results, key=lambda r: r["roc_auc"])
    best_name = best_result["algorithm"]
    best_model = fitted[best_name]

    model_path = ARTIFACTS_DIR / "model.joblib"
    joblib.dump(best_model, model_path)

    # Save a small background sample for SHAP / reference medians
    feature_medians = {
        col: round(float(X_train[col].median()), 4) for col in FEATURE_COLUMNS
    }
    baseline_probability = round(float(y_train.mean()), 4)

    metadata = {
        "model_name": MODEL_NAME,
        "model_version": MODEL_VERSION,
        "algorithm_name": best_name,
        "feature_schema_version": FEATURE_SCHEMA_VERSION,
        "training_data_version": TRAINING_DATA_VERSION,
        "target_definition": "is_defaulted = 1 if loan reached 60+ days past due",
        "default_threshold": 0.35,
        "risk_tiers": {
            "LOW_MAX": 0.12,
            "MEDIUM_MAX": 0.25,
        },
        "baseline_probability": baseline_probability,
        "feature_columns": FEATURE_COLUMNS,
        "feature_medians": feature_medians,
        "dataset_rows": int(len(df)),
        "default_rate": round(float(y.mean()), 4),
        "metrics": best_result,
        "all_candidates": results,
        "trained_at": datetime.now(timezone.utc).isoformat(),
    }

    metadata_path = ARTIFACTS_DIR / "metadata.json"
    metadata_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")

    print(f"\nSaved best model: {best_name} ({MODEL_VERSION}) -> {model_path}")
    print(f"Baseline default rate: {baseline_probability:.2%}")
    print(f"Saved metadata -> {metadata_path}")


if __name__ == "__main__":
    main()
