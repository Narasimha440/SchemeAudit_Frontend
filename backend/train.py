"""Fit the raw-data preprocessing pipeline and train the four SchemeAudit models.

Usage: python train.py --data path/to/raw_funds.csv
The raw CSV must contain the feature columns in app/preprocessing.py. Optional
project metadata columns are preserved for the analyze API but are not model inputs.
"""
import argparse
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import tensorflow as tf
from sklearn.ensemble import IsolationForest
from sklearn.metrics import f1_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.neighbors import LocalOutlierFactor
from sklearn.svm import OneClassSVM
from tensorflow import keras

from app.preprocessing import CATEGORICAL_COLUMNS, FEATURE_COLUMNS, NUMERIC_COLUMNS, make_preprocessor, validate_raw_features

parser = argparse.ArgumentParser()
parser.add_argument("--data", required=True, help="Raw MPLADS CSV")
parser.add_argument("--out", default="models")
args = parser.parse_args()
out = Path(args.out)
out.mkdir(parents=True, exist_ok=True)

source = pd.read_csv(args.data)
raw = validate_raw_features(source)
if len(raw) < 20:
    raise ValueError("Provide at least 20 raw records to create a train/test split")
train_idx, test_idx = train_test_split(np.arange(len(raw)), test_size=0.20, random_state=42)
preprocessor = make_preprocessor()
Xtr = np.asarray(preprocessor.fit_transform(raw.iloc[train_idx]), dtype=np.float32)
Xte = np.asarray(preprocessor.transform(raw.iloc[test_idx]), dtype=np.float32)
feature_names = list(preprocessor.get_feature_names_out())
joblib.dump(preprocessor, out / "preprocessor.joblib")
joblib.dump(feature_names, out / "feature_names.joblib")
reference_record = {}
training_raw = raw.iloc[train_idx]
for column in NUMERIC_COLUMNS:
    reference_record[column] = float(training_raw[column].median())
for column in CATEGORICAL_COLUMNS:
    reference_record[column] = str(training_raw[column].mode().iloc[0])
reference_frame = pd.DataFrame([reference_record], columns=FEATURE_COLUMNS)
reference_vector = np.asarray(preprocessor.transform(reference_frame), dtype=np.float32)[0]
np.save(out / "reference_vector.npy", reference_vector)
print(f"train: {Xtr.shape}; test: {Xte.shape}; transformed features: {len(feature_names)}")

iso = IsolationForest(n_estimators=200, contamination=0.05, random_state=42).fit(Xtr)
lof = LocalOutlierFactor(n_neighbors=min(20, len(Xtr) - 1), contamination=0.05, novelty=True).fit(Xtr)
svm = OneClassSVM(kernel="rbf", gamma="scale", nu=0.05).fit(Xtr)
for name, model in [("isolation_forest", iso), ("lof", lof), ("one_class_svm", svm)]:
    joblib.dump(model, out / f"{name}.joblib")

tf.keras.utils.set_random_seed(42)
width = Xtr.shape[1]
ae = keras.Sequential([
    keras.layers.Input((width,)),
    *[keras.layers.Dense(units, activation="relu") for units in (32, 16, 8, 16, 32)],
    keras.layers.Dense(width, activation="linear"),
])
ae.compile(optimizer="adam", loss="mse")
ae.fit(Xtr, Xtr, epochs=50, batch_size=32, validation_split=0.2, verbose=2,
       callbacks=[keras.callbacks.EarlyStopping(patience=5, restore_best_weights=True)])
ae.save(out / "autoencoder.keras")

reconstruction_error = lambda matrix: np.mean((matrix - ae.predict(matrix, verbose=0)) ** 2, axis=1)
threshold = float(np.percentile(reconstruction_error(Xtr), 95))
predictions = {
    "isolation_forest": iso.predict(Xte) == -1,
    "lof": lof.predict(Xte) == -1,
    "one_class_svm": svm.predict(Xte) == -1,
    "autoencoder": reconstruction_error(Xte) > threshold,
}
scores = {
    "isolation_forest": -iso.score_samples(Xte),
    "lof": -lof.score_samples(Xte),
    "one_class_svm": -svm.decision_function(Xte),
    "autoencoder": reconstruction_error(Xte),
}
pseudo_labels = (sum(value.astype(int) for value in predictions.values()) >= 2).astype(int)
metrics = {"autoencoder_threshold": threshold, "pseudo_positives": int(pseudo_labels.sum()), "models": {}}
for name, flags in predictions.items():
    auc = roc_auc_score(pseudo_labels, scores[name]) if np.unique(pseudo_labels).size == 2 else None
    metrics["models"][name] = {"flagged": int(flags.sum()), "f1": round(f1_score(pseudo_labels, flags), 3), "roc_auc": round(auc, 3) if auc is not None else None}
(out / "metrics.json").write_text(json.dumps(metrics, indent=2))
print(json.dumps(metrics, indent=2))
