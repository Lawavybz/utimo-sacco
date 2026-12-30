import json
import os
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path
from typing import Any, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db

router = APIRouter(prefix="/api/ml-service", tags=["ML Service Monitoring"])

ML_SERVICE_URL = os.getenv("ML_SERVICE_URL", "http://127.0.0.1:8001").rstrip("/")
ML_TIMEOUT_SECONDS = float(os.getenv("ML_TIMEOUT_SECONDS", "5"))
ML_MONITOR_KEY = os.getenv("ML_MONITOR_KEY", "").strip()
LOCAL_METADATA_PATH = (
    Path(__file__).resolve().parents[3] / "ml_service" / "artifacts" / "metadata.json"
)


def _check_monitor_key(x_ml_monitor_key: Optional[str] = Header(default=None)) -> None:
    """Optional API key gate when ML_MONITOR_KEY is configured in .env."""
    if ML_MONITOR_KEY and x_ml_monitor_key != ML_MONITOR_KEY:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing ML monitor access key.",
        )


def _iso(val) -> Optional[str]:
    if val is None:
        return None
    return val.isoformat() if hasattr(val, "isoformat") else str(val)


def _to_float(val) -> float:
    return float(val) if val is not None else 0.0


def _fetch_json(url: str, timeout: float = ML_TIMEOUT_SECONDS) -> Optional[dict]:
    try:
        req = urllib.request.Request(url=url, method="GET")
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except (
        urllib.error.URLError,
        urllib.error.HTTPError,
        TimeoutError,
        OSError,
        json.JSONDecodeError,
    ):
        return None


def _load_metadata() -> tuple[Optional[dict], str]:
    live_meta = _fetch_json(f"{ML_SERVICE_URL}/metadata")
    if isinstance(live_meta, dict) and live_meta.get("model_name"):
        return live_meta, "live_service"

    if LOCAL_METADATA_PATH.exists():
        try:
            data = json.loads(LOCAL_METADATA_PATH.read_text(encoding="utf-8"))
            if isinstance(data, dict) and data.get("model_name"):
                return data, "local_artifact"
        except Exception:
            pass
    return None, "unavailable"


def _parse_iso_dt(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return dt.replace(tzinfo=None)
    except Exception:
        return None


@router.get("/overview")
def get_ml_service_overview(
    db: Session = Depends(get_db),
    _: None = Depends(_check_monitor_key),
):
    health = _fetch_json(f"{ML_SERVICE_URL}/health", timeout=2.5)
    metadata, metadata_source = _load_metadata()

    models_rows = (
        db.execute(
            text(
                """
                SELECT
                    ml_model_id,
                    model_name,
                    model_version,
                    algorithm_name,
                    feature_schema_version,
                    artifact_uri,
                    training_data_version,
                    default_threshold,
                    status,
                    registered_at
                FROM ml_models
                ORDER BY
                    CASE status
                        WHEN 'ACTIVE' THEN 0
                        WHEN 'VALIDATED' THEN 1
                        WHEN 'CANDIDATE' THEN 2
                        ELSE 3
                    END,
                    registered_at DESC,
                    ml_model_id DESC
                """
            )
        )
        .mappings()
        .all()
    )

    runs_rows = (
        db.execute(
            text(
                """
                SELECT
                    r.ml_training_run_id,
                    r.ml_model_id,
                    r.dataset_reference,
                    r.target_definition,
                    r.class_balance,
                    r.run_status,
                    r.started_at,
                    r.completed_at,
                    r.run_notes,
                    r.created_at,
                    m.model_name,
                    m.model_version,
                    m.algorithm_name
                FROM ml_training_runs r
                LEFT JOIN ml_models m ON m.ml_model_id = r.ml_model_id
                ORDER BY r.created_at DESC, r.ml_training_run_id DESC
                LIMIT 20
                """
            )
        )
        .mappings()
        .all()
    )

    metrics_rows = (
        db.execute(
            text(
                """
                SELECT
                    ml_training_run_id,
                    metric_name,
                    metric_value,
                    data_split
                FROM ml_training_metrics
                ORDER BY ml_training_run_id DESC, data_split ASC, metric_name ASC
                """
            )
        )
        .mappings()
        .all()
    )

    metrics_by_run: dict[int, list[dict[str, Any]]] = {}
    for mt in metrics_rows:
        rid = int(mt["ml_training_run_id"])
        metrics_by_run.setdefault(rid, []).append(
            {
                "metric_name": mt["metric_name"],
                "metric_value": float(mt["metric_value"]),
                "data_split": mt["data_split"],
            }
        )

    status_rows = (
        db.execute(
            text(
                """
                SELECT assessment_status, COUNT(*) AS cnt
                FROM risk_assessments
                GROUP BY assessment_status
                """
            )
        )
        .mappings()
        .all()
    )
    by_status = {r["assessment_status"]: int(r["cnt"]) for r in status_rows}

    tier_rows = (
        db.execute(
            text(
                """
                SELECT risk_tier, COUNT(*) AS cnt
                FROM risk_assessments
                GROUP BY risk_tier
                """
            )
        )
        .mappings()
        .all()
    )
    by_tier = {r["risk_tier"]: int(r["cnt"]) for r in tier_rows}

    agg_row = (
        db.execute(
            text(
                """
                SELECT
                    COUNT(*) AS total_assessments,
                    AVG(default_probability) AS avg_pd,
                    MAX(assessed_at) AS last_assessed_at
                FROM risk_assessments
                """
            )
        )
        .mappings()
        .first()
    )

    recent_rows = (
        db.execute(
            text(
                """
                SELECT
                    ra.risk_assessment_id,
                    la.application_number,
                    ra.assessment_status,
                    ra.default_probability,
                    ra.risk_tier,
                    ra.suggested_amount,
                    ra.policy_cap_amount,
                    ra.error_message_safe,
                    ra.assessed_at,
                    mm.algorithm_name,
                    mm.model_version
                FROM risk_assessments ra
                JOIN loan_applications la ON la.loan_application_id = ra.loan_application_id
                LEFT JOIN ml_models mm ON mm.ml_model_id = ra.ml_model_id
                ORDER BY ra.assessed_at DESC, ra.risk_assessment_id DESC
                LIMIT 25
                """
            )
        )
        .mappings()
        .all()
    )

    training_runs = []
    for r in runs_rows:
        cb = r["class_balance"]
        if isinstance(cb, str):
            try:
                cb = json.loads(cb)
            except Exception:
                cb = None
        training_runs.append(
            {
                "ml_training_run_id": r["ml_training_run_id"],
                "ml_model_id": r["ml_model_id"],
                "model_name": r["model_name"],
                "model_version": r["model_version"],
                "algorithm_name": r["algorithm_name"],
                "dataset_reference": r["dataset_reference"],
                "target_definition": r["target_definition"],
                "class_balance": cb,
                "run_status": r["run_status"],
                "started_at": _iso(r["started_at"]),
                "completed_at": _iso(r["completed_at"]),
                "run_notes": r["run_notes"],
                "created_at": _iso(r["created_at"]),
                "metrics": metrics_by_run.get(int(r["ml_training_run_id"]), []),
            }
        )

    return {
        "service": {
            "url": ML_SERVICE_URL,
            "online": health is not None,
            "health": health,
            "metadata_source": metadata_source,
        },
        "active_metadata": metadata,
        "registered_models": [
            {
                "ml_model_id": m["ml_model_id"],
                "model_name": m["model_name"],
                "model_version": m["model_version"],
                "algorithm_name": m["algorithm_name"],
                "feature_schema_version": m["feature_schema_version"],
                "artifact_uri": m["artifact_uri"],
                "training_data_version": m["training_data_version"],
                "default_threshold": (
                    float(m["default_threshold"])
                    if m["default_threshold"] is not None
                    else None
                ),
                "status": m["status"],
                "registered_at": _iso(m["registered_at"]),
            }
            for m in models_rows
        ],
        "training_runs": training_runs,
        "monitoring": {
            "total_assessments": int(agg_row["total_assessments"] or 0),
            "avg_default_probability": (
                round(float(agg_row["avg_pd"]), 6)
                if agg_row["avg_pd"] is not None
                else None
            ),
            "last_assessed_at": _iso(agg_row["last_assessed_at"]),
            "by_status": by_status,
            "by_tier": by_tier,
            "recent_assessments": [
                {
                    "risk_assessment_id": r["risk_assessment_id"],
                    "application_number": r["application_number"],
                    "assessment_status": r["assessment_status"],
                    "default_probability": (
                        _to_float(r["default_probability"])
                        if r["default_probability"] is not None
                        else None
                    ),
                    "risk_tier": r["risk_tier"],
                    "suggested_amount": (
                        _to_float(r["suggested_amount"])
                        if r["suggested_amount"] is not None
                        else None
                    ),
                    "policy_cap_amount": (
                        _to_float(r["policy_cap_amount"])
                        if r["policy_cap_amount"] is not None
                        else None
                    ),
                    "algorithm_name": r["algorithm_name"],
                    "model_version": r["model_version"],
                    "error_message_safe": r["error_message_safe"],
                    "assessed_at": _iso(r["assessed_at"]),
                }
                for r in recent_rows
            ],
        },
    }


@router.post("/sync-metadata")
def sync_ml_metadata_to_db(
    db: Session = Depends(get_db),
    _: None = Depends(_check_monitor_key),
):
    metadata, source = _load_metadata()
    if not metadata:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Could not read metadata from ML service or local ml_service/artifacts/metadata.json.",
        )

    base_model_name = metadata.get("model_name") or "utimo_default_pd"
    model_version = metadata.get("model_version") or "Utimo-PD-v1.0.0"
    winner_algo = metadata.get("algorithm_name") or "LogisticRegression"
    feature_schema = metadata.get("feature_schema_version") or "fs-v1.0"
    data_version = metadata.get("training_data_version") or "utimo-synth-v1.0"
    threshold = float(metadata.get("default_threshold", 0.35))
    dataset_rows = int(metadata.get("dataset_rows") or 0)
    default_rate = float(metadata.get("default_rate") or 0.0)
    target_def = (
        metadata.get("target_definition")
        or "is_defaulted = 1 if loan reached 60+ days past due"
    )
    trained_dt = _parse_iso_dt(metadata.get("trained_at")) or datetime.utcnow()

    candidates = metadata.get("all_candidates") or []
    if not candidates and metadata.get("metrics"):
        candidates = [metadata["metrics"]]

    synced_models = 0
    synced_metrics = 0
    winner_model_id: Optional[int] = None

    for cand in candidates:
        algo = cand.get("algorithm") or winner_algo
        is_winner = algo == winner_algo
        row_name = base_model_name if is_winner else f"{base_model_name}_{algo.lower()}"
        row_status = "ACTIVE" if is_winner else "VALIDATED"

        existing_id = db.execute(
            text(
                """
                SELECT ml_model_id
                FROM ml_models
                WHERE model_name = :name AND model_version = :ver
                LIMIT 1
                """
            ),
            {"name": row_name, "ver": model_version},
        ).scalar()

        if existing_id:
            model_id = int(existing_id)
            db.execute(
                text(
                    """
                    UPDATE ml_models
                    SET algorithm_name = :algo,
                        feature_schema_version = :fs,
                        training_data_version = :dv,
                        default_threshold = :thresh,
                        status = :st
                    WHERE ml_model_id = :mid
                    """
                ),
                {
                    "algo": algo,
                    "fs": feature_schema,
                    "dv": data_version,
                    "thresh": threshold,
                    "st": row_status,
                    "mid": model_id,
                },
            )
        else:
            res = db.execute(
                text(
                    """
                    INSERT INTO ml_models (
                        model_name, model_version, algorithm_name, feature_schema_version,
                        artifact_uri, training_data_version, default_threshold, status,
                        registered_by_user_id
                    ) VALUES (
                        :name, :ver, :algo, :fs, :uri, :dv, :thresh, :st, NULL
                    )
                    """
                ),
                {
                    "name": row_name,
                    "ver": model_version,
                    "algo": algo,
                    "fs": feature_schema,
                    "uri": "ml_service/artifacts/model.joblib" if is_winner else None,
                    "dv": data_version,
                    "thresh": threshold,
                    "st": row_status,
                },
            )
            model_id = int(res.lastrowid)

        synced_models += 1
        if is_winner:
            winner_model_id = model_id

        existing_run_id = db.execute(
            text(
                """
                SELECT ml_training_run_id
                FROM ml_training_runs
                WHERE ml_model_id = :mid AND dataset_reference = :ds
                LIMIT 1
                """
            ),
            {"mid": model_id, "ds": data_version},
        ).scalar()

        class_balance_json = json.dumps(
            {
                "dataset_rows": dataset_rows,
                "train_rows": int(round(dataset_rows * 0.80)) if dataset_rows else None,
                "test_rows": int(round(dataset_rows * 0.20)) if dataset_rows else None,
                "default_rate": default_rate,
                "non_default_rate": round(1.0 - default_rate, 4),
            }
        )
        notes = (
            f"Selected winning algorithm by highest ROC-AUC ({cand.get('roc_auc')})."
            if is_winner
            else f"Candidate benchmark run ({algo}) evaluated on identical 80/20 stratified split."
        )

        if existing_run_id:
            run_id = int(existing_run_id)
            db.execute(
                text(
                    """
                    UPDATE ml_training_runs
                    SET target_definition = :td,
                        class_balance = :cb,
                        run_status = 'COMPLETED',
                        completed_at = :cat,
                        run_notes = :notes
                    WHERE ml_training_run_id = :rid
                    """
                ),
                {
                    "td": target_def,
                    "cb": class_balance_json,
                    "cat": trained_dt,
                    "notes": notes,
                    "rid": run_id,
                },
            )
        else:
            r_res = db.execute(
                text(
                    """
                    INSERT INTO ml_training_runs (
                        ml_model_id, dataset_reference, target_definition,
                        class_balance, run_status, started_at, completed_at,
                        run_notes, created_by_user_id
                    ) VALUES (
                        :mid, :ds, :td, :cb, 'COMPLETED', :sat, :cat, :notes, NULL
                    )
                    """
                ),
                {
                    "mid": model_id,
                    "ds": data_version,
                    "td": target_def,
                    "cb": class_balance_json,
                    "sat": trained_dt,
                    "cat": trained_dt,
                    "notes": notes,
                },
            )
            run_id = int(r_res.lastrowid)

        for metric_key in ("roc_auc", "pr_auc", "precision", "recall", "f1", "brier_score"):
            if cand.get(metric_key) is None:
                continue
            db.execute(
                text(
                    """
                    INSERT INTO ml_training_metrics (
                        ml_training_run_id, metric_name, metric_value, data_split
                    ) VALUES (
                        :rid, :mname, :mval, 'TEST'
                    )
                    ON DUPLICATE KEY UPDATE metric_value = VALUES(metric_value)
                    """
                ),
                {
                    "rid": run_id,
                    "mname": metric_key,
                    "mval": float(cand[metric_key]),
                },
            )
            synced_metrics += 1

    db.commit()
    return {
        "status": "ok",
        "source": source,
        "winner_algorithm": winner_algo,
        "winner_model_id": winner_model_id,
        "synced_models": synced_models,
        "synced_metrics": synced_metrics,
    }
