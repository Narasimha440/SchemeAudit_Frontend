"""Raw MPLADS field validation and fitted feature preparation."""
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler

NUMERIC_COLUMNS = [
    "mp_allocated_limit_inr",
    "project_age_days",
    "sanctioned_amount_inr",
    "funds_released_inr",
    "funds_utilized_inr",
    "unspent_balance_inr",
    "utilization_pct_of_sanction",
    "utilization_pct_of_release",
    "completion_pct",
    "days_since_last_release",
    "vendor_concentration_pct",
    "contractor_projects_in_constituency_12m",
    "same_vendor_project_share_12m_pct",
    "project_cost_vs_category_median_multiple",
    "sanction_to_release_days",
    "quarter_end_release_flag",
    "sanction_year",
    "sanction_month",
]
CATEGORICAL_COLUMNS = ["state", "project_category", "procurement_method"]
FEATURE_COLUMNS = NUMERIC_COLUMNS + CATEGORICAL_COLUMNS
DISPLAY_COLUMNS = [
    "project_id", "project_title", "district", "state", "constituency",
    "mp_name", "project_category", "sanctioned_amount_inr",
    "funds_released_inr", "funds_utilized_inr", "completion_pct",
]


def validate_raw_features(frame: pd.DataFrame) -> pd.DataFrame:
    missing = [column for column in FEATURE_COLUMNS if column not in frame.columns]
    if missing:
        raise ValueError(f"Raw CSV is missing required feature columns: {missing}")

    data = frame.loc[:, FEATURE_COLUMNS].copy()
    for column in NUMERIC_COLUMNS:
        data[column] = pd.to_numeric(data[column], errors="coerce")
    for column in CATEGORICAL_COLUMNS:
        data[column] = data[column].astype("string").str.strip()

    invalid_numeric = data[NUMERIC_COLUMNS].isna().any() | ~np.isfinite(data[NUMERIC_COLUMNS]).all()
    if invalid_numeric.any():
        columns = invalid_numeric[invalid_numeric].index.tolist()
        raise ValueError(f"Numeric fields contain missing, invalid, or infinite values: {columns}")
    invalid_categories = data[CATEGORICAL_COLUMNS].isna().any() | data[CATEGORICAL_COLUMNS].eq("").any()
    if invalid_categories.any():
        columns = invalid_categories[invalid_categories].index.tolist()
        raise ValueError(f"Categorical fields contain missing values: {columns}")
    return data


def make_preprocessor() -> ColumnTransformer:
    return ColumnTransformer(
        transformers=[
            ("numerical", StandardScaler(), NUMERIC_COLUMNS),
            ("categorical", OneHotEncoder(handle_unknown="ignore", sparse_output=False), CATEGORICAL_COLUMNS),
        ],
        remainder="drop",
        verbose_feature_names_out=True,
    )
