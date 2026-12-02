import io
import json
import secrets
from contextlib import asynccontextmanager
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from fastapi import Depends, FastAPI, File, HTTPException, Security, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import APIKeyHeader
from pydantic_settings import BaseSettings

from .preprocessing import DISPLAY_COLUMNS, FEATURE_COLUMNS, validate_raw_features


class Settings(BaseSettings):
    api_key: str = ""
    frontend_origin: str = "http://localhost:5173"
    max_upload_size_mb: int = 10
    model_config = {"env_file": ".env"}


cfg = Settings()
MODELS = Path(__file__).resolve().parent.parent / "models"
SK = {"isolation-forest": "isolation_forest", "lof": "lof", "one-class-svm": "one_class_svm"}
NAMES = list(SK) + ["autoencoder"]
state: dict = {}


@asynccontextmanager
async def lifespan(app):
    for key, fname in SK.items():
        path = MODELS / f"{fname}.joblib"
        if path.exists():
            state[key] = joblib.load(path)
    autoencoder = MODELS / "autoencoder.keras"
    if autoencoder.exists():
        from tensorflow import keras
        state["autoencoder"] = keras.models.load_model(autoencoder)
    preprocessor_path = MODELS / "preprocessor.joblib"
    state["preprocessor"] = joblib.load(preprocessor_path) if preprocessor_path.exists() else None
    metrics_path = MODELS / "metrics.json"
    state["metrics"] = json.loads(metrics_path.read_text()) if metrics_path.exists() else {}
    state["features"] = list(state["preprocessor"].get_feature_names_out()) if state["preprocessor"] else None
    reference_path = MODELS / "reference_vector.npy"
    state["reference"] = np.load(reference_path) if reference_path.exists() else None
    state["feature_groups"] = {}
    if state["features"]:
        for raw_name in FEATURE_COLUMNS:
            group = [i for i, name in enumerate(state["features"]) if name.split("__", 1)[-1] == raw_name or name.split("__", 1)[-1].startswith(f"{raw_name}_")]
            if group:
                state["feature_groups"][raw_name] = group
    yield


app = FastAPI(title="SchemeAudit API", version="1.1", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=[cfg.frontend_origin], allow_methods=["*"], allow_headers=["*"])
_hdr = APIKeyHeader(name="X-API-Key", auto_error=False)


def require_key(k: str = Security(_hdr)):
    if not cfg.api_key or not k or not secrets.compare_digest(k, cfg.api_key):
        raise HTTPException(401, "Invalid or missing API key")


def tau() -> float:
    return state["metrics"].get("autoencoder_threshold", 0.1236)


def score(name: str, X: np.ndarray):
    if name not in state:
        raise HTTPException(503, f"model '{name}' not loaded")
    model = state[name]
    if name == "autoencoder":
        errors = np.mean((X - model.predict(X, verbose=0)) ** 2, axis=1)
        return errors > tau(), errors
    if name == "one-class-svm":
        return model.predict(X) == -1, -model.decision_function(X)
    return model.predict(X) == -1, -model.score_samples(X)


def preprocess_upload(file: UploadFile):
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(400, "Upload a .csv file")
    raw = file.file.read()
    if len(raw) > cfg.max_upload_size_mb * 1024 * 1024:
        raise HTTPException(413, "File too large")
    if state.get("preprocessor") is None:
        raise HTTPException(503, "Raw-data preprocessing is not trained yet. Run train.py with a raw CSV first.")
    try:
        source = pd.read_csv(io.BytesIO(raw))
        features = validate_raw_features(source)
        transformed = state["preprocessor"].transform(features)
        X = np.asarray(transformed, dtype=float)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    except Exception as error:
        raise HTTPException(422, f"Could not parse or preprocess CSV: {error}") from error
    if not np.isfinite(X).all():
        raise HTTPException(422, "Preprocessing produced missing or infinite values")
    return source, X


def display_metadata(row: pd.Series):
    metadata = {}
    for column in DISPLAY_COLUMNS:
        if column in row.index:
            value = row[column]
            metadata[column] = None if pd.isna(value) else value.item() if isinstance(value, np.generic) else value
    return metadata


def explain_features(row: pd.Series, transformed_row: np.ndarray, votes: dict, full_scores: dict):
    """Estimate per-field score impact by replacing each field with its training reference."""
    reference = state.get("reference")
    groups = state.get("feature_groups", {})
    if reference is None or not groups:
        return []
    explanations = []
    for model_name, flagged in votes.items():
        if not flagged:
            continue
        feature_names = list(groups)
        counterfactual = np.repeat(transformed_row.reshape(1, -1), len(feature_names), axis=0)
        for field_index, feature_name in enumerate(feature_names):
            counterfactual[field_index, groups[feature_name]] = reference[groups[feature_name]]
        _, counterfactual_scores = score(model_name, counterfactual)
        model_values = []
        for field_index, (feature_name, _) in enumerate(groups.items()):
            delta = float(full_scores[model_name] - counterfactual_scores[field_index])
            if np.isfinite(delta):
                raw_value = row.get(feature_name)
                value = None if pd.isna(raw_value) else raw_value.item() if isinstance(raw_value, np.generic) else raw_value
                model_values.append({"feature": feature_name, "value": value, "score_delta": delta, "model": model_name})
        positive = sorted((item for item in model_values if item["score_delta"] > 0), key=lambda item: item["score_delta"], reverse=True)
        ranked = positive if positive else sorted(model_values, key=lambda item: abs(item["score_delta"]), reverse=True)
        explanations.extend(ranked[:3])
    return explanations


def predict_rows(source: pd.DataFrame, X: np.ndarray, names: list[str], anomaly_threshold: int = 2):
    if not names:
        raise HTTPException(503, "No anomaly models are loaded")
    results = {name: score(name, X) for name in names}
    output = []
    for index in range(len(source)):
        votes = {name: bool(results[name][0][index]) for name in names}
        flag_count = sum(votes.values())
        is_anomaly = flag_count >= anomaly_threshold
        explanations = explain_features(source.iloc[index], X[index], votes, {name: float(results[name][1][index]) for name in names})
        output.append({
            "row": index,
            "metadata": display_metadata(source.iloc[index]),
            "votes": votes,
            "flag_count": flag_count,
            "is_anomaly": is_anomaly,
            "label": "Anomaly" if is_anomaly else "Non-anomaly",
            "scores": {name: float(results[name][1][index]) for name in names},
            "explanations": explanations,
        })
    return output


def model_summary(records: list[dict], names: list[str]):
    anomalous = sum(record["is_anomaly"] for record in records)
    return {
        "total": len(records),
        "anomaly_count": anomalous,
        "non_anomaly_count": len(records) - anomalous,
        "per_model": {name: sum(record["votes"][name] for record in records) for name in names},
    }


@app.get("/health")
def health():
    missing = [name for name in NAMES if name not in state]
    preprocessing_ready = state.get("preprocessor") is not None
    return {"status": "ok" if not missing and preprocessing_ready else "degraded", "loaded": [n for n in NAMES if n in state], "missing": missing, "preprocessing_ready": preprocessing_ready}


@app.get("/api/models")
def models():
    return {"models": {name: {"available": name in state} for name in NAMES}, "preprocessor_available": state.get("preprocessor") is not None, "metrics": state["metrics"], "note": "F1 / ROC-AUC measure agreement with a consensus pseudo-label, not accuracy."}


@app.post("/api/analyze", dependencies=[Depends(require_key)])
def analyze(file: UploadFile = File(...)):
    source, X = preprocess_upload(file)
    names = [name for name in NAMES if name in state]
    records = predict_rows(source, X, names, anomaly_threshold=2 if len(names) > 1 else 1)
    return {**model_summary(records, names), "records": records}


@app.post("/api/compare", dependencies=[Depends(require_key)])
def compare(file: UploadFile = File(...)):
    source, X = preprocess_upload(file)
    names = [name for name in NAMES if name in state]
    records = predict_rows(source, X, names, anomaly_threshold=2 if len(names) > 1 else 1)
    summary = model_summary(records, names)
    return {**summary, "majority_flagged": summary["anomaly_count"], "flagged_by_2_plus": summary["anomaly_count"], "records": [r for r in records if r["is_anomaly"]]}


@app.post("/api/predict/{model}", dependencies=[Depends(require_key)])
def predict(model: str, file: UploadFile = File(...)):
    if model not in NAMES:
        raise HTTPException(404, f"model must be one of {NAMES}")
    source, X = preprocess_upload(file)
    records = predict_rows(source, X, [model], anomaly_threshold=1)
    flagged = sum(record["votes"][model] for record in records)
    return {"model": model, "total": len(records), "anomalies": flagged, "non_anomalies": len(records) - flagged, "anomaly_pct": round(100 * flagged / max(len(records), 1), 2), "records": records}
