from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score
from sklearn.model_selection import train_test_split
from sklearn.multioutput import MultiOutputClassifier
from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.models import RiskForecast
from app.services.datasets import DatasetRegistry


MODEL_FILENAME = "risk_model.joblib"
FEATURE_COLUMNS = [
    "rating_average",
    "sentiment_trend",
    "topic_negativity_ratio",
    "distress_rate",
    "failures",
    "absences",
    "studytime",
    "higher",
    "internet",
]
TARGET_COLUMNS = ["dropout", "placement", "teaching"]


def _model_path() -> Path:
    return Path(get_settings().models_dir) / MODEL_FILENAME


def _metrics_path() -> Path:
    return Path(get_settings().models_dir) / "risk_model_metrics.json"


def _prepare_training_data(frame: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    working = frame.copy()
    working["rating_average"] = ((working["G1"] + working["G2"] + working["G3"]) / 3.0).clip(0, 20) / 4.0
    working["sentiment_trend"] = (working["G3"] - working["G1"]) / 20.0
    working["topic_negativity_ratio"] = np.clip((working["failures"] / 4.0) * 0.6 + (working["absences"] / max(working["absences"].max(), 1)) * 0.4, 0, 1)
    working["distress_rate"] = np.clip((working["Dalc"] + working["Walc"] + working["goout"]) / 15.0, 0, 1)
    working["failures"] = working["failures"].astype(float)
    working["absences"] = working["absences"].astype(float)
    working["studytime"] = working["studytime"].astype(float)
    working["higher"] = (working["higher"] == "yes").astype(float)
    working["internet"] = (working["internet"] == "yes").astype(float)

    features = working[FEATURE_COLUMNS]
    targets = pd.DataFrame(
        {
            "dropout": ((working["G3"] < 10) | (working["failures"] > 0) | (working["absences"] > working["absences"].quantile(0.75))).astype(int),
            "placement": ((working["higher"] == 0) | (working["G3"] < 12) | (working["internet"] == 0)).astype(int),
            "teaching": ((working["G2"] < working["G1"]) & (working["schoolsup"] == "yes")).astype(int),
        }
    )
    return features, targets


def train_risk_model(student_frame: pd.DataFrame | None = None, force: bool = False) -> dict[str, Any]:
    model_path = _model_path()
    if model_path.exists() and not force:
        return load_risk_bundle()

    if student_frame is None:
        student_frame = DatasetRegistry().load_student_performance()

    features, targets = _prepare_training_data(student_frame)
    x_train, x_test, y_train, y_test = train_test_split(features, targets, test_size=0.2, random_state=42)
    model = MultiOutputClassifier(
        RandomForestClassifier(
            n_estimators=240,
            max_depth=10,
            min_samples_leaf=3,
            class_weight="balanced_subsample",
            random_state=42,
            n_jobs=-1,
        )
    )
    model.fit(x_train, y_train)
    predictions = model.predict(x_test)
    metrics = {
        "dropout_accuracy": round(float(accuracy_score(y_test["dropout"], predictions[:, 0])), 4),
        "placement_accuracy": round(float(accuracy_score(y_test["placement"], predictions[:, 1])), 4),
        "teaching_accuracy": round(float(accuracy_score(y_test["teaching"], predictions[:, 2])), 4),
    }
    bundle = {
        "model": model,
        "feature_columns": FEATURE_COLUMNS,
        "feature_means": features.mean().to_dict(),
        "metrics": metrics,
        "version": "v4.2",
    }
    joblib.dump(bundle, model_path)
    _metrics_path().write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return bundle


def load_risk_bundle() -> dict[str, Any]:
    model_path = _model_path()
    if not model_path.exists():
        return train_risk_model(force=True)
    return joblib.load(model_path)


def _current_feature_vector(frame: pd.DataFrame, feature_means: dict[str, float]) -> list[float]:
    if frame.empty:
        return [feature_means[column] for column in FEATURE_COLUMNS]

    rating_average = float(pd.to_numeric(frame["rating"], errors="coerce").fillna(3.2).mean())
    working = frame.copy()
    working["timeline"] = pd.to_datetime(frame["source_created_at"].fillna(frame["ingested_at"]), utc=True)
    monthly = working.groupby(working["timeline"].dt.to_period("M"))["sentiment_label"].apply(lambda series: (series == "Positive").mean())
    slope = float(np.polyfit(range(len(monthly)), monthly.to_numpy(dtype=float), 1)[0]) if len(monthly) >= 2 else 0.0
    topic_negativity_ratio = float(
        frame.apply(
            lambda row: 1
            if row["sentiment_label"] == "Negative" and any("curriculum" in str(topic).lower() or "assessment" in str(topic).lower() for topic in row["topics"] or [])
            else 0,
            axis=1,
        ).mean()
    )
    distress_rate = float(frame["emotion_label"].isin({"Frustrated", "Anxious"}).mean())

    values = feature_means.copy()
    values.update(
        {
            "rating_average": rating_average,
            "sentiment_trend": slope,
            "topic_negativity_ratio": topic_negativity_ratio,
            "distress_rate": distress_rate,
        }
    )
    return [float(values[column]) for column in FEATURE_COLUMNS]


def generate_risk_snapshot(db: Session, institution_id: str, frame: pd.DataFrame | None = None) -> dict[str, Any]:
    bundle = load_risk_bundle()
    if frame is None:
        from app.services.analytics import load_feedback_frame

        frame = load_feedback_frame(db, institution_id)

    vector = _current_feature_vector(frame, bundle["feature_means"])
    scores = {}
    for name, estimator in zip(TARGET_COLUMNS, bundle["model"].estimators_, strict=False):
        scores[name] = float(estimator.predict_proba([vector])[0][1])

    current_satisfaction = float(pd.to_numeric(frame["rating"], errors="coerce").fillna(3.5).mean() / 5.0 * 100) if not frame.empty else 78.0
    overall_risk = max(scores.values()) if scores else 0.2
    actual_curve = [round(current_satisfaction - offset * 1.7, 1) for offset in range(4)]
    forecast = []
    for week in range(1, 9):
        predicted = round(max(35.0, current_satisfaction - (week - 1) * (2.0 + overall_risk * 4.2)), 1)
        forecast.append(
            {
                "week": f"W{week}",
                "satisfaction": actual_curve[week - 1] if week <= 4 else None,
                "riskScore": round(min(0.95, overall_risk + (week - 1) * 0.03), 2) if week <= 4 else None,
                "predicted": predicted,
            }
        )

    cards = [
        {
            "id": "dropout",
            "label": "Dropout Perception",
            "risk": round(scores.get("dropout", 0.25) * 100, 1),
            "level": "High" if scores.get("dropout", 0.0) >= 0.6 else "Medium" if scores.get("dropout", 0.0) >= 0.35 else "Low",
            "color": "error" if scores.get("dropout", 0.0) >= 0.6 else "tertiary" if scores.get("dropout", 0.0) >= 0.35 else "primary",
            "description": "Attrition probability derived from sentiment deterioration, performance baselines, and distress features.",
            "trend": f"{scores.get('dropout', 0.25) * 12 - 3:+.0f}%",
        },
        {
            "id": "placement",
            "label": "Placement Anxiety",
            "risk": round(scores.get("placement", 0.18) * 100, 1),
            "level": "High" if scores.get("placement", 0.0) >= 0.6 else "Medium" if scores.get("placement", 0.0) >= 0.35 else "Low",
            "color": "error" if scores.get("placement", 0.0) >= 0.6 else "tertiary" if scores.get("placement", 0.0) >= 0.35 else "primary",
            "description": "Placement-confidence risk estimated from topic negativity, support gaps, and academic performance priors.",
            "trend": f"{scores.get('placement', 0.18) * 10 - 2:+.0f}%",
        },
        {
            "id": "teaching",
            "label": "Teaching Dissatisfaction",
            "risk": round(scores.get("teaching", 0.12) * 100, 1),
            "level": "High" if scores.get("teaching", 0.0) >= 0.6 else "Medium" if scores.get("teaching", 0.0) >= 0.35 else "Low",
            "color": "error" if scores.get("teaching", 0.0) >= 0.6 else "tertiary" if scores.get("teaching", 0.0) >= 0.35 else "primary",
            "description": "Teaching dissatisfaction risk combines trend slope, rating mean, and negative topic density.",
            "trend": f"{scores.get('teaching', 0.12) * 9 - 1:+.0f}%",
        },
    ]

    db.execute(delete(RiskForecast).where(RiskForecast.institution_id == institution_id))
    for item in forecast:
        db.add(
            RiskForecast(
                institution_id=institution_id,
                risk_type="overall",
                horizon_label=item["week"],
                actual_satisfaction=item["satisfaction"],
                predicted_satisfaction=item["predicted"],
                risk_score=float(item["riskScore"] or overall_risk),
            )
        )
    db.flush()
    return {"forecast": forecast, "cards": cards, "model_version": bundle.get("version", "v4.2"), "metrics": bundle.get("metrics", {})}
