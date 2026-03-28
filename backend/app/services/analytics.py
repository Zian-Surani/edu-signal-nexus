from __future__ import annotations

import math
from datetime import datetime
from typing import Any

import pandas as pd
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.cache import cache_delete_pattern, cache_get_json, cache_set_json
from app.core.config import get_settings
from app.db.models import AnalyticsSnapshot, DepartmentAnalytics, FacultyAnalytics, FeedbackRecord
from app.services.nlp import map_topic_bucket


TOPIC_COLORS = ["#adc6ff", "#dcb8ff", "#4b8eff", "#353534", "#9ac7a0", "#ffb4ab"]
DISTRESS_EMOTIONS = {"Frustrated", "Anxious", "Sad", "Overwhelmed"}
DRIVER_PATTERNS = {
    "Teaching clarity": r"clear|clarity|explain|understand|concept|organized|structure|helped me learn",
    "Workload & pacing": r"workload|heavy|pace|rushed|overwhelming|too much|assignment load|deadline",
    "Support & empathy": r"support|helpful|kind|mentor|office hours|responsive|encourag",
    "Infrastructure & resources": r"lab|wifi|internet|resource|platform|portal|software|technical issue",
    "Career & placement": r"placement|career|internship|job|industry|resume|interview",
    "Curriculum fit": r"curriculum|syllabus|practical|relevant|outdated|updated|alignment",
}
DRIVER_COPY = {
    "Teaching clarity": {
        "positive": "Students explicitly connect clearer explanations and concept framing with stronger sentiment.",
        "negative": "Lower sentiment is clustering where reviews mention confusion, weak structure, or unclear explanations.",
    },
    "Workload & pacing": {
        "positive": "Pacing feels sustainable when workload and assignment spread stay balanced.",
        "negative": "Sentiment softens when students describe the pace as rushed or the workload as heavy.",
    },
    "Support & empathy": {
        "positive": "Supportive, accessible faculty behavior is a strong positive sentiment driver.",
        "negative": "Lower sentiment appears where students feel unsupported or unable to get help quickly.",
    },
    "Infrastructure & resources": {
        "positive": "Reliable digital tools and labs are contributing to smoother learning experiences.",
        "negative": "Infrastructure friction is still surfacing through mentions of labs, software, or platform issues.",
    },
    "Career & placement": {
        "positive": "Career readiness and placement confidence are reinforcing positive institutional trust.",
        "negative": "Placement uncertainty is appearing in lower-confidence student feedback pockets.",
    },
    "Curriculum fit": {
        "positive": "Students respond positively when curriculum feels practical, relevant, and aligned.",
        "negative": "Sentiment drops where students question curriculum relevance or practical alignment.",
    },
}


def _cache_key(institution_id: str, name: str) -> str:
    return f"analytics:{institution_id}:{name}"


def _empty_frame() -> pd.DataFrame:
    return pd.DataFrame(
        columns=[
            "id",
            "feedback_text",
            "rating",
            "course",
            "department",
            "faculty",
            "semester",
            "student_identifier",
            "source_created_at",
            "ingested_at",
            "sentiment_label",
            "emotion_label",
            "topics",
            "topic_cluster",
        ]
    )


def load_feedback_frame(
    db: Session,
    institution_id: str,
    *,
    department: str | None = None,
    faculty: str | None = None,
    semester: str | None = None,
    sentiment: str | None = None,
    search: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
) -> pd.DataFrame:
    query = select(
        FeedbackRecord.id,
        FeedbackRecord.feedback_text,
        FeedbackRecord.rating,
        FeedbackRecord.course,
        FeedbackRecord.department,
        FeedbackRecord.faculty,
        FeedbackRecord.semester,
        FeedbackRecord.student_identifier,
        FeedbackRecord.source_created_at,
        FeedbackRecord.ingested_at,
        FeedbackRecord.sentiment_label,
        FeedbackRecord.emotion_label,
        FeedbackRecord.topics,
        FeedbackRecord.topic_cluster,
    ).where(FeedbackRecord.institution_id == institution_id)

    if department:
        query = query.where(FeedbackRecord.department == department)
    if faculty:
        query = query.where(FeedbackRecord.faculty == faculty)
    if semester:
        query = query.where(FeedbackRecord.semester == semester)
    if sentiment and sentiment.lower() != "all":
        query = query.where(FeedbackRecord.sentiment_label == sentiment)
    if date_from:
        query = query.where(FeedbackRecord.ingested_at >= date_from)
    if date_to:
        query = query.where(FeedbackRecord.ingested_at <= date_to)

    rows = db.execute(query).all()
    if not rows:
        return _empty_frame()

    frame = pd.DataFrame(rows, columns=query.selected_columns.keys())
    if search:
        lowered = search.lower()
        topics_text = frame["topics"].apply(
            lambda topics: " ".join(str(topic) for topic in (topics or [])) if isinstance(topics, list) else str(topics),
        )
        frame = frame[
            frame["feedback_text"].astype(str).str.lower().str.contains(lowered, regex=False)
            | frame["faculty"].astype(str).str.lower().str.contains(lowered, regex=False)
            | frame["department"].astype(str).str.lower().str.contains(lowered, regex=False)
            | frame["course"].astype(str).str.lower().str.contains(lowered, regex=False)
            | frame["student_identifier"].astype(str).str.lower().str.contains(lowered, regex=False)
            | topics_text.str.lower().str.contains(lowered, regex=False)
        ]
    return frame.reset_index(drop=True)


def _snapshot(db: Session, institution_id: str, snapshot_type: str) -> AnalyticsSnapshot | None:
    return db.scalar(
        select(AnalyticsSnapshot).where(
            AnalyticsSnapshot.institution_id == institution_id,
            AnalyticsSnapshot.snapshot_type == snapshot_type,
            AnalyticsSnapshot.scope_key == "default",
        )
    )


def _store_snapshot(db: Session, institution_id: str, snapshot_type: str, payload: dict[str, Any]) -> None:
    snapshot = _snapshot(db, institution_id, snapshot_type)
    if snapshot is None:
        snapshot = AnalyticsSnapshot(
            institution_id=institution_id,
            snapshot_type=snapshot_type,
            scope_key="default",
            payload=payload,
        )
        db.add(snapshot)
    else:
        snapshot.payload = payload


def _normalize_rating_series(frame: pd.DataFrame) -> pd.Series:
    rating = pd.to_numeric(frame["rating"], errors="coerce")
    fallback = frame["sentiment_label"].map({"Positive": 4.3, "Neutral": 3.1, "Negative": 2.0}).fillna(3.0)
    return rating.fillna(fallback)


def _event_timeline(frame: pd.DataFrame) -> pd.Series:
    timeline = pd.to_datetime(frame["source_created_at"].fillna(frame["ingested_at"]), utc=True, errors="coerce")
    return timeline.dt.tz_convert(None)


def _recent_month_keys(frame: pd.DataFrame, limit: int = 6) -> list[str]:
    if frame.empty:
        return []
    return sorted(_event_timeline(frame).dt.to_period("M").astype(str).dropna().unique().tolist())[-limit:]


def _build_overview(frame: pd.DataFrame, risk_payload: dict[str, Any]) -> dict[str, Any]:
    if frame.empty:
        return {
            "feedback_volume": 0,
            "risk_score": 0,
            "kpis": {},
            "narrative": "No feedback has been ingested yet.",
        }

    rating = _normalize_rating_series(frame)
    positive_ratio = float((frame["sentiment_label"] == "Positive").mean())
    negative_ratio = float((frame["sentiment_label"] == "Negative").mean())
    distress_rate = float(frame["emotion_label"].isin(DISTRESS_EMOTIONS).mean())
    satisfaction_index = round(((rating.mean() / 5.0) * 0.62 + positive_ratio * 0.38) * 100, 1)
    teaching_quality = round((rating.mean() / 5.0) * 10, 1)

    infra_mask = frame["topics"].apply(
        lambda topics: any("resource" in str(topic).lower() or "digital" in str(topic).lower() or "lab" in str(topic).lower() for topic in topics or [])
    )
    infrastructure = round(((1 - float(((frame[infra_mask]["sentiment_label"] == "Negative").mean()) if infra_mask.any() else negative_ratio)) * 100), 1)
    placement_card = next((item for item in risk_payload["cards"] if item["id"] == "placement"), {"risk": 25.0})
    placement_confidence = round(100 - float(placement_card["risk"]), 1)
    max_risk = max((float(item["risk"]) for item in risk_payload["cards"]), default=0.0)
    risk_score = max(1, min(10, math.ceil(max_risk / 12))) if max_risk else 1
    distress_label = "Low" if distress_rate < 0.18 else "Moderate" if distress_rate < 0.35 else "High"
    top_department = (
        frame.groupby("department")
        .apply(lambda group: (_normalize_rating_series(group).mean() / 5.0) * 100)
        .sort_values(ascending=False)
        .head(1)
    )
    top_department_name = top_department.index[0] if not top_department.empty else "the institution"

    return {
        "feedback_volume": int(len(frame)),
        "risk_score": int(risk_score),
        "kpis": {
            "satisfactionIndex": {"value": satisfaction_index, "change": round((positive_ratio - negative_ratio) * 10, 1), "label": "Satisfaction Index", "status": "positive"},
            "teachingQuality": {"value": teaching_quality, "change": round((teaching_quality - 8.0), 1), "label": "Teaching Quality", "status": "elite" if teaching_quality >= 8.5 else "good"},
            "emotionalDistress": {"value": distress_label, "change": round(-distress_rate * 10, 1), "label": "Emotional Distress", "status": "nominal" if distress_rate < 0.25 else "watch"},
            "infrastructure": {"value": infrastructure, "change": round(infrastructure - 75, 1), "label": "Infrastructure", "status": "stable"},
            "placementConf": {"value": placement_confidence, "change": round(placement_confidence - 80, 1), "label": "Placement Conf.", "status": "high" if placement_confidence > 75 else "watch"},
        },
        "narrative": f"{len(frame):,} feedback vectors processed. {top_department_name} leads institutional satisfaction while the current risk engine keeps the overall portfolio in a monitored-but-stable band.",
    }


def _build_sentiment_trend(frame: pd.DataFrame) -> list[dict[str, Any]]:
    if frame.empty:
        return []
    timeline = _event_timeline(frame)
    working = frame.copy()
    working["month_key"] = timeline.dt.to_period("M").astype(str)
    grouped = working.groupby("month_key")
    result = []
    for month_key, group in grouped:
        total = max(len(group), 1)
        result.append(
            {
                "month_key": month_key,
                "month": pd.Period(month_key).strftime("%b"),
                "positive": round(float((group["sentiment_label"] == "Positive").sum()) / total * 100, 1),
                "negative": round(float((group["sentiment_label"] == "Negative").sum()) / total * 100, 1),
                "neutral": round(float((group["sentiment_label"] == "Neutral").sum()) / total * 100, 1),
            }
        )
    return sorted(result, key=lambda item: item["month_key"])[-8:]


def _build_topic_distribution(frame: pd.DataFrame) -> list[dict[str, Any]]:
    if frame.empty:
        return []
    exploded = frame["topics"].explode().dropna()
    if exploded.empty:
        return []
    counts = exploded.astype(str).value_counts().head(4)
    total = counts.sum()
    result = []
    for idx, (name, count) in enumerate(counts.items()):
        result.append({"name": name, "value": round(count / total * 100, 1), "color": TOPIC_COLORS[idx % len(TOPIC_COLORS)]})
    return result


def _build_department_payloads(frame: pd.DataFrame) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    if frame.empty:
        return [], [], []

    rating = _normalize_rating_series(frame)
    working = frame.copy()
    working["rating_norm"] = rating
    summaries: list[dict[str, Any]] = []
    heatmap: list[dict[str, Any]] = []
    topic_volume: list[dict[str, Any]] = []
    for department, group in working.groupby("department"):
        satisfaction = round(float(group["rating_norm"].mean()) / 5.0 * 100, 1)
        risk = round(float((group["sentiment_label"] == "Negative").mean()) * 55 + float(group["emotion_label"].isin(DISTRESS_EMOTIONS).mean()) * 45, 1)
        positive_ratio = float((group["sentiment_label"] == "Positive").mean())
        digital_topic_ratio = float(group["topics"].apply(lambda topics: any(map_topic_bucket(str(topic)) == "digital" for topic in topics or [])).mean())
        summaries.append({"dept": department, "satisfaction": satisfaction, "risk": risk, "volume": int(len(group))})
        heatmap.append(
            {
                "name": department,
                "q1Growth": round(satisfaction / 100.0, 2),
                "emotionalLoad": round(float(group["emotion_label"].isin(DISTRESS_EMOTIONS).mean()), 2),
                "peerImpact": round(positive_ratio, 2),
                "techAdoption": round(max(0.15, 1 - digital_topic_ratio * 0.35), 2),
                "stability": round(max(0.05, 1 - risk / 100.0), 2),
            }
        )
        bucket_counts = {"curriculum": 0, "staff": 0, "digital": 0, "other": 0}
        for topics in group["topics"].tolist():
            for topic in topics or []:
                bucket_counts[map_topic_bucket(str(topic))] += 1
        topic_volume.append(
            {
                "dept": "".join(token[0] for token in department.split()).upper()[:2] or department[:2].upper(),
                "curriculum": bucket_counts["curriculum"],
                "staff": bucket_counts["staff"],
                "digital": bucket_counts["digital"],
                "other": bucket_counts["other"],
            }
        )
    return summaries, heatmap, topic_volume


def _build_department_sentiment_matrix(frame: pd.DataFrame) -> dict[str, Any]:
    if frame.empty:
        return {"months": [], "rows": []}

    working = frame.copy()
    working["event_date"] = _event_timeline(frame)
    working["month_key"] = working["event_date"].dt.to_period("M").astype(str)
    months = _recent_month_keys(frame)
    month_lookup = {month_key: pd.Period(month_key).strftime("%b") for month_key in months}
    rows: list[dict[str, Any]] = []

    for department, group in working.groupby("department"):
        values: list[dict[str, Any]] = []
        for month_key in months:
            month_group = group[group["month_key"] == month_key]
            if month_group.empty:
                values.append({"month_key": month_key, "month": month_lookup[month_key], "value": 0.0, "volume": 0})
                continue
            rating_norm = _normalize_rating_series(month_group)
            score = round((((rating_norm.mean() / 5.0) * 0.55) + float((month_group["sentiment_label"] == "Positive").mean()) * 0.45) * 100, 1)
            values.append({"month_key": month_key, "month": month_lookup[month_key], "value": score, "volume": int(len(month_group))})

        trend_delta = round(values[-1]["value"] - values[0]["value"], 1) if len(values) > 1 else 0.0
        rows.append({"department": department, "trend_delta": trend_delta, "values": values})

    rows.sort(key=lambda row: (sum(value["value"] for value in row["values"]) / max(len(row["values"]), 1)), reverse=True)
    return {
        "months": [{"month_key": month_key, "month": month_lookup[month_key]} for month_key in months],
        "rows": rows,
    }


def _build_topic_drift(frame: pd.DataFrame) -> list[dict[str, Any]]:
    if frame.empty:
        return []

    working = frame.copy()
    working["event_date"] = _event_timeline(frame)
    working["month_key"] = working["event_date"].dt.to_period("M").astype(str)
    months = _recent_month_keys(frame)
    current_window = months[-3:] if len(months) >= 3 else months
    previous_window = months[:-len(current_window)] if len(months) > len(current_window) else months[:-1]

    items: list[dict[str, Any]] = []
    for department, group in working.groupby("department"):
        exploded = group["topics"].explode().dropna().astype(str)
        if exploded.empty:
            continue

        overall_counts = exploded.value_counts()
        latest_exploded = group[group["month_key"].isin(current_window)]["topics"].explode().dropna().astype(str)
        previous_exploded = group[group["month_key"].isin(previous_window)]["topics"].explode().dropna().astype(str)
        latest_counts = latest_exploded.value_counts()
        previous_counts = previous_exploded.value_counts()
        mix = [
            {"topic": name, "value": round(count / max(int(overall_counts.sum()), 1) * 100, 1)}
            for name, count in overall_counts.head(3).items()
        ]
        dominant_topic = str(overall_counts.index[0])
        latest_share = round(latest_counts.get(dominant_topic, 0) / max(int(latest_counts.sum()), 1) * 100, 1) if not latest_counts.empty else 0.0
        previous_share = round(previous_counts.get(dominant_topic, 0) / max(int(previous_counts.sum()), 1) * 100, 1) if not previous_counts.empty else latest_share
        items.append(
            {
                "department": department,
                "dominant_topic": dominant_topic,
                "share": latest_share,
                "delta": round(latest_share - previous_share, 1),
                "volume": int(len(group)),
                "mix": mix,
            }
        )

    return sorted(items, key=lambda item: item["share"], reverse=True)


def _intervention_copy(focus: str, risk_before: float) -> tuple[str, str]:
    focus_lower = focus.lower()
    if "workload" in focus_lower or "pace" in focus_lower:
        return ("Adjust pacing and assignment spread", "2-week pacing reset")
    if "placement" in focus_lower or "career" in focus_lower:
        return ("Run placement readiness lab", "3-week coaching sprint")
    if "faculty" in focus_lower or "support" in focus_lower:
        return ("Start faculty mentorship office hours", "10-day support cycle")
    if "curriculum" in focus_lower or "quality" in focus_lower:
        return ("Review curriculum alignment with student feedback", "3-week syllabus tune-up")
    if risk_before >= 45:
        return ("Launch department recovery huddle", "Immediate action")
    return ("Monitor and reinforce the strongest teaching pattern", "Next review cycle")


def _build_intervention_tracker(frame: pd.DataFrame) -> list[dict[str, Any]]:
    if frame.empty:
        return []

    working = frame.copy()
    working["rating_norm"] = _normalize_rating_series(frame)
    items: list[dict[str, Any]] = []
    for department, group in working.groupby("department"):
        positive_sentiment = float((group["sentiment_label"] == "Positive").mean()) * 100
        negative_sentiment = float((group["sentiment_label"] == "Negative").mean())
        distress_rate = float(group["emotion_label"].isin(DISTRESS_EMOTIONS).mean())
        risk_before = round(negative_sentiment * 62 + distress_rate * 38, 1)
        projected_lift = round(max(2.5, 8.5 - min(risk_before, 60) * 0.08), 1)
        projected_sentiment = round(min(98.0, positive_sentiment + projected_lift), 1)
        projected_risk = round(max(4.0, risk_before - projected_lift * 0.9), 1)
        topic_counts = group["topics"].explode().dropna().astype(str).value_counts()
        focus = str(topic_counts.index[0]) if not topic_counts.empty else "General Feedback"
        action, timeline = _intervention_copy(focus, risk_before)
        items.append(
            {
                "department": department,
                "focus": focus,
                "current_sentiment": round(positive_sentiment, 1),
                "projected_sentiment": projected_sentiment,
                "risk_before": risk_before,
                "risk_after": projected_risk,
                "timeline": timeline,
                "action": action,
                "status": "Immediate" if risk_before >= 45 else "Queued" if risk_before >= 25 else "Monitor",
            }
        )

    return sorted(items, key=lambda item: item["risk_before"], reverse=True)[:5]


def _weekday_counts(series: pd.Series) -> dict[str, int]:
    if series.empty:
        return {day: 0 for day in ["Mon", "Tue", "Wed", "Thu", "Fri"]}
    counts = series.dt.day_name().map(lambda value: value[:3]).value_counts()
    return {day: int(counts.get(day, 0)) for day in ["Mon", "Tue", "Wed", "Thu", "Fri"]}


def _best_month_label(group: pd.DataFrame) -> str:
    if group.empty:
        return "Current cycle"

    working = group.copy()
    working["month_key"] = working["event_date"].dt.to_period("M").astype(str)
    scores: dict[str, float] = {}
    for month_key, month_group in working.groupby("month_key"):
        rating_norm = _normalize_rating_series(month_group)
        positive_ratio = float((month_group["sentiment_label"] == "Positive").mean())
        scores[month_key] = ((float(rating_norm.mean()) / 5.0) * 0.58 + positive_ratio * 0.42) * 100

    if not scores:
        return "Current cycle"
    best_key = max(scores, key=scores.get)
    return pd.Period(best_key).strftime("%b %Y")


def _best_weekday_label(group: pd.DataFrame) -> str:
    if group.empty:
        return "Weekdays"

    weekday_scores: dict[str, float] = {}
    for weekday, weekday_group in group.groupby(group["event_date"].dt.day_name()):
        rating_norm = _normalize_rating_series(weekday_group)
        positive_ratio = float((weekday_group["sentiment_label"] == "Positive").mean())
        weekday_scores[str(weekday)] = ((float(rating_norm.mean()) / 5.0) * 0.6 + positive_ratio * 0.4) * 100

    if not weekday_scores:
        return "Weekdays"
    return max(weekday_scores, key=weekday_scores.get)


def _best_time_window(group: pd.DataFrame) -> str:
    hours = group["event_date"].dt.hour.dropna()
    if hours.empty or (hours == 0).all():
        weekday = _best_weekday_label(group)
        return f"{weekday} daytime"

    bucket_map = {
        "Morning": [6, 7, 8, 9, 10, 11],
        "Afternoon": [12, 13, 14, 15, 16],
        "Evening": [17, 18, 19, 20, 21],
        "Late": [22, 23, 0, 1, 2, 3, 4, 5],
    }
    bucket_scores: dict[str, float] = {}
    for bucket, bucket_hours in bucket_map.items():
        bucket_group = group[group["event_date"].dt.hour.isin(bucket_hours)]
        if bucket_group.empty:
            continue
        rating_norm = _normalize_rating_series(bucket_group)
        positive_ratio = float((bucket_group["sentiment_label"] == "Positive").mean())
        bucket_scores[bucket] = ((float(rating_norm.mean()) / 5.0) * 0.55 + positive_ratio * 0.45) * 100

    if not bucket_scores:
        weekday = _best_weekday_label(group)
        return f"{weekday} daytime"
    return max(bucket_scores, key=bucket_scores.get)


def _learning_score(group: pd.DataFrame, score: float, sentiment: float) -> float:
    learning_hits = group["feedback_text"].astype(str).str.contains(
        "learn|understand|clarity|clear|concept|explain|helpful|improve|score|marks|grade|practical",
        case=False,
        regex=True,
    ).mean()
    score_value = 52 + learning_hits * 28 + score * 2.6 + sentiment * 0.12
    return round(min(99.0, score_value), 1)


def _build_faculty_payload(frame: pd.DataFrame) -> list[dict[str, Any]]:
    if frame.empty:
        return []
    working = frame.copy()
    working["event_date"] = _event_timeline(frame)
    working["rating_norm"] = _normalize_rating_series(frame)
    items: list[dict[str, Any]] = []
    for faculty, group in working.groupby("faculty"):
        score = round(float(group["rating_norm"].mean()) / 5.0 * 10, 1)
        sentiment = round(float((group["sentiment_label"] == "Positive").mean()) * 100, 1)
        clarity_hits = group["feedback_text"].astype(str).str.contains("clear|clarity|explain", case=False, regex=True).mean()
        empathy_hits = group["feedback_text"].astype(str).str.contains("support|helpful|kind|mentor", case=False, regex=True).mean()
        innovation_hits = group["feedback_text"].astype(str).str.contains("innovative|interesting|creative|modern", case=False, regex=True).mean()
        pacing_pressure = group["feedback_text"].astype(str).str.contains("rushed|fast|pace|overlap", case=False, regex=True).mean()
        complaints = _weekday_counts(group.loc[group["sentiment_label"] == "Negative", "event_date"])
        complaint_density = round(float((group["sentiment_label"] == "Negative").mean()) * 100, 1)
        empathy = round(min(99.0, 58 + empathy_hits * 38 + sentiment * 0.12), 1)
        clarity = round(min(99.0, 56 + clarity_hits * 40 + score * 3.2), 1)
        speed = round(max(45.0, 90 - pacing_pressure * 28), 1)
        rigor = round(min(99.0, 64 + score * 2.8), 1)
        innovation = round(min(99.0, 54 + innovation_hits * 40 + sentiment * 0.08), 1)
        support = round(min(99.0, 58 + empathy_hits * 42), 1)
        best_month = _best_month_label(group)
        best_weekday = _best_weekday_label(group)
        best_window = _best_time_window(group)
        learning_score = _learning_score(group, score, sentiment)
        items.append(
            {
                "id": str(faculty),
                "name": faculty,
                "department": group["department"].dropna().iloc[0] if group["department"].notna().any() else "",
                "score": score,
                "sentiment": sentiment,
                "empathy": empathy,
                "clarity": clarity,
                "speed": speed,
                "rigor": rigor,
                "innovation": innovation,
                "support": support,
                "complaints": complaints,
                "volume": int(len(group)),
                "complaintDensity": complaint_density,
                "learningScore": learning_score,
                "bestMonth": best_month,
                "bestWeekday": best_weekday,
                "bestWindow": best_window,
                "narrative": f"{faculty} maintains a {sentiment:.1f}% positive sentiment profile with strongest signals in clarity and support.",
            }
        )
    return sorted(items, key=lambda item: item["score"], reverse=True)


def _build_faculty_scatter(faculty_items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            "id": item["id"],
            "name": item["name"],
            "department": item["department"],
            "teacher_rating": item["score"],
            "complaint_density": item["complaintDensity"],
            "sentiment": item["sentiment"],
            "volume": item["volume"],
            "support": item["support"],
            "learning_score": item["learningScore"],
            "best_month": item["bestMonth"],
            "best_window": item["bestWindow"],
        }
        for item in faculty_items
    ]


def _build_word_cloud(frame: pd.DataFrame) -> list[dict[str, Any]]:
    exploded = frame["topics"].explode().dropna()
    counts = exploded.astype(str).value_counts().head(15)
    return [{"text": str(name), "size": int(18 + count * 3)} for name, count in counts.items()]


def _build_clusters(frame: pd.DataFrame) -> list[dict[str, Any]]:
    exploded = frame["topics"].explode().dropna()
    if exploded.empty:
        return []
    counts = exploded.astype(str).value_counts().head(5)
    total = max(int(counts.sum()), 1)
    return [{"label": str(name), "count": round(count / total * 100, 1), "color": TOPIC_COLORS[idx % len(TOPIC_COLORS)]} for idx, (name, count) in enumerate(counts.items())]


def _driver_items(frame: pd.DataFrame, *, positive: bool) -> list[dict[str, Any]]:
    if frame.empty:
        return []

    sentiment_label = "Positive" if positive else "Negative"
    working = frame[frame["sentiment_label"] == sentiment_label]
    if working.empty:
        return []

    text = working["feedback_text"].astype(str)
    total = max(len(working), 1)
    detail_key = "positive" if positive else "negative"
    items: list[dict[str, Any]] = []
    for label, pattern in DRIVER_PATTERNS.items():
        hits = int(text.str.contains(pattern, case=False, regex=True).sum())
        if hits <= 0:
            continue
        items.append(
            {
                "label": label,
                "share": round(hits / total * 100, 1),
                "detail": DRIVER_COPY[label][detail_key],
            }
        )
    return sorted(items, key=lambda item: item["share"], reverse=True)[:3]


def _build_explainability(frame: pd.DataFrame, faculty_items: list[dict[str, Any]]) -> dict[str, Any]:
    positive_drivers = _driver_items(frame, positive=True)
    negative_drivers = _driver_items(frame, positive=False)
    best_moments = [
        {
            "faculty": item["name"],
            "department": item["department"],
            "best_month": item["bestMonth"],
            "best_window": item["bestWindow"],
            "learning_score": item["learningScore"],
        }
        for item in sorted(faculty_items, key=lambda current: current["learningScore"], reverse=True)[:3]
    ]

    strongest = positive_drivers[0]["label"] if positive_drivers else "Teaching clarity"
    friction = negative_drivers[0]["label"] if negative_drivers else "Workload & pacing"
    return {
        "positive_drivers": positive_drivers,
        "negative_drivers": negative_drivers,
        "best_moments": best_moments,
        "narrative": (
            f"Positive sentiment is being reinforced most strongly by {strongest.lower()}, "
            f"while the clearest drag on sentiment still traces back to {friction.lower()}."
        ),
    }


def _build_alerts(
    frame: pd.DataFrame,
    departments: list[dict[str, Any]],
    interventions: list[dict[str, Any]],
    faculty_items: list[dict[str, Any]],
    risk_payload: dict[str, Any],
) -> list[dict[str, Any]]:
    alerts: list[dict[str, Any]] = []

    if interventions:
        hottest = max(interventions, key=lambda item: item["risk_before"])
        alerts.append(
            {
                "id": "dept-recovery",
                "title": f"{hottest['department']} needs the next intervention sprint",
                "detail": f"{hottest['focus']} is the current pressure point. Projected action can move risk from {hottest['risk_before']}% to {hottest['risk_after']}%.",
                "severity": "critical" if hottest["risk_before"] >= 45 else "watch",
                "metric": f"{hottest['risk_before']}% risk",
            }
        )

    if faculty_items:
        faculty_watch = max(faculty_items, key=lambda item: item["complaintDensity"])
        if faculty_watch["complaintDensity"] >= 16:
            alerts.append(
                {
                    "id": "faculty-friction",
                    "title": f"{faculty_watch['name']} is drawing the densest complaint load",
                    "detail": f"Complaint density is at {faculty_watch['complaintDensity']}% in {faculty_watch['department'] or 'General'}, suggesting a focused coaching review could help.",
                    "severity": "watch" if faculty_watch["complaintDensity"] < 28 else "critical",
                    "metric": f"{faculty_watch['complaintDensity']}% complaint density",
                }
            )

    if risk_payload.get("cards"):
        top_card = max(risk_payload["cards"], key=lambda item: item["risk"])
        alerts.append(
            {
                "id": f"risk-{top_card['id']}",
                "title": f"{top_card['label']} is the top forecasted institutional risk",
                "detail": top_card["description"],
                "severity": "critical" if top_card["risk"] >= 55 else "watch" if top_card["risk"] >= 30 else "stable",
                "metric": f"{top_card['risk']}%",
            }
        )

    if not frame.empty:
        latest_months = _recent_month_keys(frame, limit=2)
        if latest_months:
            working = frame.copy()
            working["month_key"] = _event_timeline(frame).dt.to_period("M").astype(str)
            latest_month = latest_months[-1]
            latest_group = working[working["month_key"] == latest_month]
            latest_negative = round(float((latest_group["sentiment_label"] == "Negative").mean()) * 100, 1) if not latest_group.empty else 0.0
            if latest_negative >= 18:
                alerts.append(
                    {
                        "id": "latest-negative-share",
                        "title": f"Negative sentiment rose to {latest_negative}% in {pd.Period(latest_month).strftime('%b %Y')}",
                        "detail": "The latest review cycle should be reviewed for workload, clarity, and support-related friction.",
                        "severity": "watch" if latest_negative < 28 else "critical",
                        "metric": f"{latest_negative}% negative",
                    }
                )

    if not alerts:
        alerts.append(
            {
                "id": "stable-pulse",
                "title": "Institutional pulse is stable",
                "detail": "No major alert threshold is being exceeded right now. Focus on keeping the strongest teaching patterns consistent.",
                "severity": "stable",
                "metric": "Nominal",
            }
        )

    deduped: list[dict[str, Any]] = []
    seen_titles: set[str] = set()
    for alert in alerts:
        if alert["title"] in seen_titles:
            continue
        seen_titles.add(alert["title"])
        deduped.append(alert)
    return deduped[:4]


def _build_data_quality(frame: pd.DataFrame) -> dict[str, Any]:
    if frame.empty:
        return {
            "score": 0.0,
            "checks": [
                {
                    "label": "Corpus coverage",
                    "value": "0 rows",
                    "status": "critical",
                    "detail": "No feedback has been ingested yet.",
                }
            ],
        }

    text = frame["feedback_text"].fillna("").astype(str).str.strip()
    rating_series = pd.to_numeric(frame["rating"], errors="coerce")
    faculty_missing = frame["faculty"].fillna("").astype(str).str.strip().eq("")
    duplicate_ratio = round(text.str.lower().duplicated().mean() * 100, 1)
    missing_rating = round(rating_series.isna().mean() * 100, 1)
    missing_faculty = round(faculty_missing.mean() * 100, 1)
    avg_length = round(text.str.len().mean(), 1)
    timeline = _event_timeline(frame)
    latest_timestamp = timeline.dropna().max()
    recent_ratio = 0.0
    if latest_timestamp is not None and pd.notna(latest_timestamp):
        recent_ratio = round((timeline >= latest_timestamp - pd.Timedelta(days=180)).mean() * 100, 1)
    quality_score = round(
        max(55.0, min(99.0, 100 - duplicate_ratio * 0.7 - missing_rating * 0.25 - missing_faculty * 0.2 + recent_ratio * 0.08)),
        1,
    )
    return {
        "score": quality_score,
        "checks": [
            {
                "label": "Corpus coverage",
                "value": f"{len(frame):,} rows",
                "status": "good" if len(frame) >= 250 else "watch",
                "detail": "Enough records are present to support trend, faculty, and risk views.",
            },
            {
                "label": "Duplicate pressure",
                "value": f"{duplicate_ratio}%",
                "status": "good" if duplicate_ratio <= 8 else "watch" if duplicate_ratio <= 15 else "critical",
                "detail": "Lower duplicate pressure keeps trend and retrieval outputs more reliable.",
            },
            {
                "label": "Faculty attribution",
                "value": f"{100 - missing_faculty:.1f}% coverage",
                "status": "good" if missing_faculty <= 18 else "watch" if missing_faculty <= 35 else "critical",
                "detail": "Named faculty records improve cohort-level comparisons and learning leaderboards.",
            },
            {
                "label": "Recent signal freshness",
                "value": f"{recent_ratio}%",
                "status": "good" if recent_ratio >= 35 else "watch",
                "detail": "Share of reviews coming from the latest 180-day window.",
            },
            {
                "label": "Average review depth",
                "value": f"{avg_length:.0f} chars",
                "status": "good" if avg_length >= 45 else "watch",
                "detail": "Longer reviews generally provide better topical and sentiment evidence.",
            },
        ],
    }


def _build_model_quality(frame: pd.DataFrame, faculty_items: list[dict[str, Any]], risk_payload: dict[str, Any]) -> dict[str, Any]:
    settings = get_settings()
    row_count = len(frame)
    faculty_coverage = round(
        100 - frame["faculty"].fillna("").astype(str).str.strip().eq("").mean() * 100,
        1,
    ) if row_count else 0.0
    risk_metrics = risk_payload.get("metrics", {})
    risk_accuracy = round(
        sum(float(value) for value in risk_metrics.values()) / max(len(risk_metrics), 1) * 100,
        1,
    ) if risk_metrics else 0.0
    retrieval_readiness = round(min(99.0, 56 + min(row_count, 1200) / 18), 1) if row_count else 0.0
    volume_component = min(row_count, 900) / 9 if row_count else 0.0
    confidence = round(min(99.0, risk_accuracy * 0.5 + faculty_coverage * 0.25 + volume_component * 0.25), 1) if row_count else 0.0
    provider = "Gemini" if settings.gemini_api_key else "OpenAI" if settings.openai_api_key else "Local"
    return {
        "confidence": confidence,
        "uncertainty": round(max(1.0, 100 - confidence), 1),
        "provider": provider,
        "checks": [
            {
                "label": "Risk model validation",
                "value": f"{risk_accuracy:.1f}%",
                "status": "good" if risk_accuracy >= 75 else "watch" if risk_accuracy >= 65 else "critical",
                "detail": "Average held-out accuracy across dropout, placement, and teaching dissatisfaction targets.",
            },
            {
                "label": "Retrieval readiness",
                "value": f"{retrieval_readiness:.1f}%",
                "status": "good" if retrieval_readiness >= 80 else "watch",
                "detail": "Vector index coverage supported by current corpus size.",
            },
            {
                "label": "Faculty coverage",
                "value": f"{faculty_coverage:.1f}%",
                "status": "good" if faculty_coverage >= 75 else "watch",
                "detail": "Named faculty support richer comparisons and more grounded copilot answers.",
            },
            {
                "label": "Generation mode",
                "value": provider,
                "status": "good" if provider != "Local" else "watch",
                "detail": "Current answer/report generation provider available to the app.",
            },
        ],
    }


def _build_fairness_checks(departments: list[dict[str, Any]]) -> dict[str, Any]:
    if not departments:
        return {
            "summary": "Fairness checks will activate once department analytics are available.",
            "checks": [],
        }

    avg_risk = sum(item["risk"] for item in departments) / max(len(departments), 1)
    avg_volume = sum(item["volume"] for item in departments) / max(len(departments), 1)
    top_risk = max(departments, key=lambda item: item["risk"])
    top_satisfaction = max(departments, key=lambda item: item["satisfaction"])
    bottom_satisfaction = min(departments, key=lambda item: item["satisfaction"])
    risk_spread = round(max(item["risk"] for item in departments) - min(item["risk"] for item in departments), 1)
    satisfaction_spread = round(top_satisfaction["satisfaction"] - bottom_satisfaction["satisfaction"], 1)
    exposure_ratio = round(top_risk["volume"] / max(avg_volume, 1), 1)
    return {
        "summary": (
            f"{top_risk['dept']} is the main watch department at {top_risk['risk']}% risk, "
            f"while {top_satisfaction['dept']} currently leads on satisfaction."
        ),
        "checks": [
            {
                "label": "Risk spread",
                "value": f"{risk_spread} pts",
                "status": "good" if risk_spread <= 20 else "watch" if risk_spread <= 35 else "critical",
                "detail": "Difference between the lowest and highest department risk bands.",
            },
            {
                "label": "Volume balance",
                "value": f"{exposure_ratio}x",
                "status": "good" if exposure_ratio <= 1.8 else "watch",
                "detail": "Relative review volume concentration in the most represented department.",
            },
            {
                "label": "Watch department",
                "value": top_risk["dept"],
                "status": "watch" if top_risk["risk"] >= avg_risk + 8 else "stable",
                "detail": "Department currently sitting furthest above the institutional risk average.",
            },
            {
                "label": "Satisfaction spread",
                "value": f"{satisfaction_spread} pts",
                "status": "good" if satisfaction_spread <= 18 else "watch",
                "detail": "Gap between the strongest and weakest department satisfaction scores.",
            },
        ],
    }


def _build_anomalies(frame: pd.DataFrame) -> list[dict[str, Any]]:
    if frame.empty:
        return []

    working = frame.copy()
    working["event_date"] = _event_timeline(frame)
    working["month_key"] = working["event_date"].dt.to_period("M").astype(str)
    items: list[dict[str, Any]] = []
    for department, group in working.groupby("department"):
        monthly_negative = group.groupby("month_key")["sentiment_label"].apply(lambda series: float((series == "Negative").mean()) * 100)
        monthly_volume = group.groupby("month_key").size()
        if len(monthly_negative) < 2:
            continue
        latest_key = sorted(monthly_negative.index)[-1]
        historical_negative = monthly_negative.drop(latest_key)
        historical_volume = monthly_volume.drop(latest_key)
        if historical_negative.empty:
            continue
        latest_negative = round(float(monthly_negative.loc[latest_key]), 1)
        baseline_negative = round(float(historical_negative.mean()), 1)
        negative_delta = round(latest_negative - baseline_negative, 1)
        latest_volume = int(monthly_volume.loc[latest_key])
        baseline_volume = float(historical_volume.mean()) if not historical_volume.empty else float(latest_volume)
        if abs(negative_delta) >= 8:
            items.append(
                {
                    "title": f"{department} sentiment deviation",
                    "detail": f"Negative share moved to {latest_negative}% in {pd.Period(latest_key).strftime('%b %Y')} against a {baseline_negative}% baseline.",
                    "severity": "critical" if negative_delta >= 15 else "watch" if negative_delta > 0 else "opportunity",
                    "metric": f"{negative_delta:+.1f} pts",
                }
            )
        elif baseline_volume and latest_volume >= baseline_volume * 1.6:
            items.append(
                {
                    "title": f"{department} review-volume surge",
                    "detail": f"Review activity reached {latest_volume} in {pd.Period(latest_key).strftime('%b %Y')}, well above the normal monthly baseline of {baseline_volume:.0f}.",
                    "severity": "watch",
                    "metric": f"{latest_volume / max(baseline_volume, 1):.1f}x volume",
                }
            )

    severity_order = {"critical": 0, "watch": 1, "opportunity": 2, "stable": 3}
    return sorted(items, key=lambda item: (severity_order.get(item["severity"], 4), item["metric"]), reverse=False)[:4]


def _build_weekly_brief(
    overview: dict[str, Any],
    alerts: list[dict[str, Any]],
    explainability: dict[str, Any],
    interventions: list[dict[str, Any]],
) -> str:
    top_alert = alerts[0] if alerts else None
    positive_drivers = explainability.get("positive_drivers") or []
    negative_drivers = explainability.get("negative_drivers") or []
    best_moments = explainability.get("best_moments") or []
    strongest_driver = positive_drivers[0] if positive_drivers else None
    weakest_driver = negative_drivers[0] if negative_drivers else None
    best_moment = best_moments[0] if best_moments else None
    next_move = interventions[0] if interventions else None
    lines = [
        "## Weekly Intelligence Brief",
        "",
        f"- **Institutional volume:** {overview.get('feedback_volume', 0):,} feedback records are currently available for analysis.",
    ]
    if top_alert:
        lines.append(f"- **Top watch item:** {top_alert['title']} ({top_alert['metric']}).")
    if strongest_driver:
        lines.append(f"- **What is helping sentiment:** {strongest_driver.get('label', 'Teaching clarity')} remains the strongest positive driver.")
    if weakest_driver:
        lines.append(f"- **What is dragging sentiment:** {weakest_driver.get('label', 'Workload & pacing')} is the main friction area.")
    if best_moment:
        lines.append(
            f"- **Best teaching window:** {best_moment.get('faculty', 'Top faculty')} performs best around {best_moment.get('best_month', 'the current cycle')} during {best_moment.get('best_window', 'weekday daytime')}."
        )
    if next_move:
        lines.append(f"- **Recommended next action:** {next_move['action']} for {next_move['department']} over {next_move['timeline']}.")
    return "\n".join(lines)


def _build_intelligence_hub(
    frame: pd.DataFrame,
    overview: dict[str, Any],
    departments: list[dict[str, Any]],
    faculty_items: list[dict[str, Any]],
    interventions: list[dict[str, Any]],
    risk_payload: dict[str, Any],
) -> dict[str, Any]:
    alerts = _build_alerts(frame, departments, interventions, faculty_items, risk_payload)
    explainability = _build_explainability(frame, faculty_items)
    data_quality = _build_data_quality(frame)
    model_quality = _build_model_quality(frame, faculty_items, risk_payload)
    fairness = _build_fairness_checks(departments)
    anomalies = _build_anomalies(frame)
    weekly_brief = _build_weekly_brief(overview, alerts, explainability, interventions)
    return {
        "alerts": alerts,
        "explainability": explainability,
        "data_quality": data_quality,
        "model_quality": model_quality,
        "fairness": fairness,
        "anomalies": anomalies,
        "weekly_brief": weekly_brief,
    }


def refresh_materialized_analytics(db: Session, institution_id: str) -> dict[str, Any]:
    frame = load_feedback_frame(db, institution_id)
    from app.services.risk import generate_risk_snapshot

    risk_payload = generate_risk_snapshot(db, institution_id, frame=frame)
    overview = _build_overview(frame, risk_payload)
    sentiment_trend = _build_sentiment_trend(frame)
    topics = _build_topic_distribution(frame)
    departments, heatmap, topic_volume = _build_department_payloads(frame)
    faculty = _build_faculty_payload(frame)
    sentiment_matrix = _build_department_sentiment_matrix(frame)
    topic_drift = _build_topic_drift(frame)
    interventions = _build_intervention_tracker(frame)
    faculty_scatter = _build_faculty_scatter(faculty)
    intelligence = _build_intelligence_hub(frame, overview, departments, faculty, interventions, risk_payload)

    _store_snapshot(db, institution_id, "overview", overview)
    _store_snapshot(db, institution_id, "sentiment_trend", {"items": sentiment_trend})
    _store_snapshot(db, institution_id, "topics", {"distribution": topics})
    _store_snapshot(
        db,
        institution_id,
        "departments",
        {
            "summary": departments,
            "heatmap": heatmap,
            "topic_volume": topic_volume,
            "sentiment_matrix": sentiment_matrix,
            "topic_drift": topic_drift,
            "interventions": interventions,
        },
    )
    _store_snapshot(db, institution_id, "faculty", {"items": faculty, "scatter": faculty_scatter})
    _store_snapshot(db, institution_id, "risk_forecast", risk_payload)
    _store_snapshot(db, institution_id, "intelligence_hub", intelligence)

    db.execute(delete(DepartmentAnalytics).where(DepartmentAnalytics.institution_id == institution_id))
    db.execute(delete(FacultyAnalytics).where(FacultyAnalytics.institution_id == institution_id))
    db.flush()

    for item in departments:
        db.add(
            DepartmentAnalytics(
                institution_id=institution_id,
                name=item["dept"],
                satisfaction_score=item["satisfaction"],
                risk_score=item["risk"],
                feedback_volume=item["volume"],
                metrics=item,
            )
        )
    for item in faculty:
        db.add(
            FacultyAnalytics(
                institution_id=institution_id,
                name=item["name"],
                department=item["department"],
                score=item["score"],
                sentiment=item["sentiment"],
                empathy=item["empathy"],
                clarity=item["clarity"],
                speed=item["speed"],
                rigor=item["rigor"],
                innovation=item["innovation"],
                support=item["support"],
                complaints_by_day=item["complaints"],
                narrative=item["narrative"],
            )
        )

    db.commit()
    cache_delete_pattern(_cache_key(institution_id, "*"))
    return {
        "overview": overview,
        "sentiment_trend": sentiment_trend,
        "topics": topics,
        "departments": departments,
        "heatmap": heatmap,
        "topic_volume": topic_volume,
        "sentiment_matrix": sentiment_matrix,
        "topic_drift": topic_drift,
        "interventions": interventions,
        "faculty": faculty,
        "faculty_scatter": faculty_scatter,
        "risk": risk_payload,
        "intelligence": intelligence,
    }


def get_overview(db: Session, institution_id: str) -> dict[str, Any]:
    key = _cache_key(institution_id, "overview")
    cached = cache_get_json(key)
    if cached:
        return cached
    snapshot = _snapshot(db, institution_id, "overview")
    payload = snapshot.payload if snapshot else refresh_materialized_analytics(db, institution_id)["overview"]
    cache_set_json(key, payload, get_settings().analytics_cache_ttl_seconds)
    return payload


def get_sentiment_trend(db: Session, institution_id: str) -> list[dict[str, Any]]:
    key = _cache_key(institution_id, "sentiment_trend")
    cached = cache_get_json(key)
    if cached:
        return cached["items"]
    snapshot = _snapshot(db, institution_id, "sentiment_trend")
    payload = snapshot.payload if snapshot else {"items": refresh_materialized_analytics(db, institution_id)["sentiment_trend"]}
    cache_set_json(key, payload, get_settings().analytics_cache_ttl_seconds)
    return payload["items"]


def get_topics(db: Session, institution_id: str) -> dict[str, Any]:
    key = _cache_key(institution_id, "topics")
    cached = cache_get_json(key)
    if cached:
        return cached
    snapshot = _snapshot(db, institution_id, "topics")
    payload = snapshot.payload if snapshot else {"distribution": refresh_materialized_analytics(db, institution_id)["topics"]}
    cache_set_json(key, payload, get_settings().analytics_cache_ttl_seconds)
    return payload


def get_departments(db: Session, institution_id: str) -> dict[str, Any]:
    key = _cache_key(institution_id, "departments")
    cached = cache_get_json(key)
    if cached:
        return cached
    snapshot = _snapshot(db, institution_id, "departments")
    if snapshot:
        payload = snapshot.payload
    else:
        refreshed = refresh_materialized_analytics(db, institution_id)
        payload = {
            "summary": refreshed["departments"],
            "heatmap": refreshed["heatmap"],
            "topic_volume": refreshed["topic_volume"],
            "sentiment_matrix": refreshed["sentiment_matrix"],
            "topic_drift": refreshed["topic_drift"],
            "interventions": refreshed["interventions"],
        }
    cache_set_json(key, payload, get_settings().analytics_cache_ttl_seconds)
    return payload


def get_faculty(db: Session, institution_id: str) -> dict[str, Any]:
    key = _cache_key(institution_id, "faculty")
    cached = cache_get_json(key)
    if cached:
        return cached
    snapshot = _snapshot(db, institution_id, "faculty")
    if snapshot:
        payload = snapshot.payload
    else:
        refreshed = refresh_materialized_analytics(db, institution_id)
        payload = {"items": refreshed["faculty"], "scatter": refreshed["faculty_scatter"]}
    cache_set_json(key, payload, get_settings().analytics_cache_ttl_seconds)
    return payload


def get_risk_forecast(db: Session, institution_id: str) -> dict[str, Any]:
    key = _cache_key(institution_id, "risk_forecast")
    cached = cache_get_json(key)
    if cached:
        return cached
    snapshot = _snapshot(db, institution_id, "risk_forecast")
    payload = snapshot.payload if snapshot else refresh_materialized_analytics(db, institution_id)["risk"]
    cache_set_json(key, payload, get_settings().analytics_cache_ttl_seconds)
    return payload


def get_intelligence_hub(db: Session, institution_id: str) -> dict[str, Any]:
    key = _cache_key(institution_id, "intelligence_hub")
    cached = cache_get_json(key)
    if cached:
        return cached
    snapshot = _snapshot(db, institution_id, "intelligence_hub")
    payload = snapshot.payload if snapshot else refresh_materialized_analytics(db, institution_id)["intelligence"]
    cache_set_json(key, payload, get_settings().analytics_cache_ttl_seconds)
    return payload


def build_feedback_payload(
    db: Session,
    institution_id: str,
    *,
    page: int,
    page_size: int,
    sentiment: str | None = None,
    department: str | None = None,
    search: str | None = None,
) -> dict[str, Any]:
    frame = load_feedback_frame(db, institution_id, sentiment=sentiment, department=department, search=search)
    total = len(frame)
    frame = frame.sort_values(by="ingested_at", ascending=False)
    start = max(0, (page - 1) * page_size)
    end = start + page_size
    sliced = frame.iloc[start:end]

    items = [
        {
            "id": row.id,
            "student": row.student_identifier,
            "faculty": row.faculty,
            "department": row.department,
            "sentiment": row.sentiment_label,
            "emotion": row.emotion_label,
            "score": round(float(row.rating), 1) if pd.notna(row.rating) else None,
            "date": pd.to_datetime(row.source_created_at or row.ingested_at, utc=True).date().isoformat(),
            "text": row.feedback_text,
            "topics": row.topics or [],
        }
        for row in sliced.itertuples()
    ]
    stats = {
        "totalRecords": total,
        "avgScore": round(float(_normalize_rating_series(frame).mean()), 1) if not frame.empty else 0.0,
        "positive": int((frame["sentiment_label"] == "Positive").sum()) if not frame.empty else 0,
        "negative": int((frame["sentiment_label"] == "Negative").sum()) if not frame.empty else 0,
    }
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "sentiment_options": ["All", "Positive", "Negative", "Neutral"],
        "department_options": ["All"] + sorted([item for item in frame["department"].dropna().unique().tolist()]),
        "word_cloud": _build_word_cloud(frame),
        "clusters": _build_clusters(frame),
        "stats": stats,
    }
