from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.events import publish_event
from app.db.base import utcnow
from app.db.models import DepartmentAnalytics, FacultyAnalytics, FeedbackRecord
from app.schemas import ReviewAnalysisRequest
from app.services.analytics import get_overview, refresh_materialized_analytics
from app.services.nlp import clean_text, extract_document_keywords, infer_emotion, infer_sentiment
from app.services.vector_store import get_vector_store


def _clamp(value: float, minimum: float, maximum: float) -> float:
    return max(minimum, min(maximum, value))


def _emotion_adjustment(emotion_label: str) -> float:
    return {
        "Satisfied": 0.6,
        "Excited": 0.7,
        "Grateful": 0.5,
        "Neutral": 0.0,
        "Anxious": -0.9,
        "Frustrated": -1.2,
    }.get(emotion_label, 0.0)


def _sentiment_anchor(sentiment_label: str, sentiment_score: float) -> float:
    base = {
        "Positive": 8.1,
        "Neutral": 6.3,
        "Negative": 4.1,
    }.get(sentiment_label, 6.0)
    return base + (sentiment_score - 0.5) * 1.8


def _risk_flag(sentiment_label: str, emotion_label: str, teacher_rating: float) -> str:
    if sentiment_label == "Negative" or emotion_label in {"Frustrated", "Anxious"} or teacher_rating < 5.5:
        return "Intervene"
    if sentiment_label == "Neutral" or teacher_rating < 7.0:
        return "Monitor"
    return "Healthy"


def _similar_reviews(institution_id: str, cleaned_text: str) -> list[dict]:
    query = get_vector_store().query(institution_id, cleaned_text, top_k=3)
    documents = query.get("documents", [[]])[0]
    metadatas = query.get("metadatas", [[]])[0]
    distances = query.get("distances", [[]])[0]
    items: list[dict] = []
    for document, metadata, distance in zip(documents, metadatas, distances, strict=False):
        snippet = " ".join(str(document).split())
        similarity_score = round(1 / (1 + max(float(distance), 0.0)), 3)
        items.append(
            {
                "feedback_id": str(metadata.get("feedback_id", "")),
                "score": similarity_score,
                "snippet": snippet[:220],
                "course": metadata.get("course") or None,
                "department": metadata.get("department") or None,
                "faculty": metadata.get("faculty") or None,
            }
        )
    return items


def analyze_review(db: Session, institution_id: str, payload: ReviewAnalysisRequest) -> dict:
    raw_text = payload.feedback_text.strip()
    cleaned_text = clean_text(raw_text)
    if len(cleaned_text) < 3 and len(raw_text) < 3:
        raise ValueError("Review text must contain at least 3 characters to analyze.")

    sentiment_label, sentiment_score = infer_sentiment(cleaned_text, payload.rating)
    emotion_label, emotion_score = infer_emotion(cleaned_text)
    topics = extract_document_keywords(cleaned_text, top_n=4)

    overview = get_overview(db, institution_id)
    faculty_baseline = None
    department_baseline = None
    if payload.faculty:
        faculty_baseline = db.scalar(
            select(FacultyAnalytics).where(
                FacultyAnalytics.institution_id == institution_id,
                FacultyAnalytics.name == payload.faculty,
            )
        )
    if payload.department:
        department_baseline = db.scalar(
            select(DepartmentAnalytics).where(
                DepartmentAnalytics.institution_id == institution_id,
                DepartmentAnalytics.name == payload.department,
            )
        )

    baseline_score = faculty_baseline.score if faculty_baseline is not None else None
    department_score = department_baseline.satisfaction_score if department_baseline is not None else None
    teacher_rating = _sentiment_anchor(sentiment_label, sentiment_score) + _emotion_adjustment(emotion_label)
    if payload.rating is not None:
        teacher_rating = teacher_rating * 0.45 + payload.rating * 2 * 0.55
    if baseline_score is not None:
        teacher_rating = teacher_rating * 0.6 + baseline_score * 0.4
    if department_score is not None:
        teacher_rating = teacher_rating * 0.7 + (department_score / 10.0) * 0.3
    teacher_rating = round(_clamp(teacher_rating, 1.0, 10.0), 1)
    faculty_delta = round(teacher_rating - baseline_score, 1) if baseline_score is not None else 0.0
    risk_flag = _risk_flag(sentiment_label, emotion_label, teacher_rating)
    projected_faculty_score = round((baseline_score * 0.82 + teacher_rating * 0.18), 1) if baseline_score is not None else teacher_rating
    projected_department_score = (
        round((department_score * 0.9) + ((teacher_rating / 10.0) * 100) * 0.1, 1) if department_score is not None else None
    )
    overview_risk = float(overview.get("risk_score", 0))
    risk_delta = -0.4 if sentiment_label == "Positive" else 0.15 if sentiment_label == "Neutral" else 0.6
    projected_risk_score = round(_clamp(overview_risk + risk_delta, 1.0, 10.0), 1)
    similar_reviews = _similar_reviews(institution_id, cleaned_text)

    primary_topic = topics[0] if topics else "General Feedback"
    narrative = (
        f"The review reads as {sentiment_label.lower()} with a {emotion_label.lower()} emotional tone. "
        f"The strongest signal is around {primary_topic.lower()}, producing an estimated teaching rating of {teacher_rating}/10. "
        f"Recommended action: {'immediate faculty follow-up' if risk_flag == 'Intervene' else 'monitor the next feedback cycle' if risk_flag == 'Monitor' else 'maintain current teaching pattern'}."
    )

    result = {
        "sentiment_label": sentiment_label,
        "sentiment_score": round(sentiment_score, 3),
        "emotion_label": emotion_label,
        "emotion_score": round(emotion_score, 3),
        "topics": topics,
        "estimated_teacher_rating": teacher_rating,
        "faculty_baseline_score": round(baseline_score, 1) if baseline_score is not None else None,
        "faculty_delta": faculty_delta,
        "department_satisfaction": round(department_score, 1) if department_score is not None else None,
        "risk_flag": risk_flag,
        "saved": False,
        "feedback_id": None,
        "updated_overview": overview,
        "simulation": {
            "faculty_after": projected_faculty_score,
            "faculty_shift": round(projected_faculty_score - baseline_score, 1) if baseline_score is not None else 0.0,
            "department_after": projected_department_score,
            "department_shift": round(projected_department_score - department_score, 1) if department_score is not None else 0.0,
            "risk_after": projected_risk_score,
            "risk_shift": round(projected_risk_score - overview_risk, 1),
        },
        "narrative": narrative,
        "similar_reviews": similar_reviews,
    }

    if not payload.submit:
        return result

    feedback_id = str(uuid.uuid4())
    source_created_at = utcnow()
    feedback = FeedbackRecord(
        id=feedback_id,
        institution_id=institution_id,
        dataset_version_id=None,
        source_name="manual_review",
        source_record_id=feedback_id,
        feedback_text=payload.feedback_text.strip(),
        cleaned_text=cleaned_text,
        rating=payload.rating,
        course=payload.course or payload.department or "Live Review Intake",
        department=payload.department or "General",
        faculty=payload.faculty or "Unassigned Faculty",
        semester="Live",
        student_identifier=payload.student_identifier or f"LIVE-{feedback_id[:8].upper()}",
        source_created_at=source_created_at,
        sentiment_label=sentiment_label,
        sentiment_score=float(sentiment_score),
        emotion_label=emotion_label,
        emotion_score=float(emotion_score),
        topics=topics,
        topic_cluster=0,
        vector_id=feedback_id,
        extra_metadata={"entry_mode": "manual_review", "risk_flag": risk_flag},
    )
    db.add(feedback)
    db.flush()

    embeddings = get_vector_store().gateway.embed_texts([cleaned_text])
    get_vector_store().upsert_feedback(
        institution_id,
        [feedback_id],
        [payload.feedback_text.strip()],
        [
            {
                "feedback_id": feedback_id,
                "course": feedback.course or "",
                "department": feedback.department or "",
                "faculty": feedback.faculty or "",
                "sentiment": sentiment_label,
                "rating": payload.rating or 0.0,
            }
        ],
        embeddings,
    )
    analytics = refresh_materialized_analytics(db, institution_id)
    publish_event({"type": "manual_review_saved", "institution_id": institution_id, "source_name": "manual_review"})
    result["saved"] = True
    result["feedback_id"] = feedback_id
    result["updated_overview"] = analytics["overview"]
    return result
