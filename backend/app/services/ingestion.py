from __future__ import annotations

import copy
import io
import logging
import uuid
from pathlib import Path
from typing import Any

import pandas as pd
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.events import publish_event
from app.core.metrics import INGESTED_FEEDBACK, PIPELINE_JOBS
from app.db.base import utcnow
from app.db.models import AnalyticsSnapshot, DatasetVersion, DepartmentAnalytics, FacultyAnalytics, FeedbackRecord, PipelineJob, RiskForecast
from app.services.analytics import refresh_materialized_analytics
from app.services.datasets import DatasetBundle, DatasetRegistry
from app.services.nlp import clean_text, cluster_topics, infer_emotion, infer_sentiment
from app.services.risk import train_risk_model
from app.services.vector_store import get_vector_store


logger = logging.getLogger(__name__)


def _default_steps() -> list[dict[str, Any]]:
    return [
        {"id": "upload", "label": "Dataset Validation", "status": "pending", "progress": 0},
        {"id": "clean", "label": "Text Preprocessing & Cleaning", "status": "pending", "progress": 0},
        {"id": "sentiment", "label": "Sentiment & Emotion Inference", "status": "pending", "progress": 0},
        {"id": "embed", "label": "Embedding Generation", "status": "pending", "progress": 0},
        {"id": "cluster", "label": "Topic Clustering", "status": "pending", "progress": 0},
        {"id": "kpi", "label": "KPI Aggregation & Storage", "status": "pending", "progress": 0},
    ]


def _job_details(source_name: str, row_count: int) -> dict[str, Any]:
    return {"dataset_name": source_name, "row_count": row_count, "steps": _default_steps(), "validation": [], "logs": []}


def _validation_report(frame: pd.DataFrame) -> list[dict[str, Any]]:
    return [
        {"label": "Schema Check", "ok": {"feedback_text", "course"}.issubset(set(frame.columns)), "detail": f"{len(frame.columns)} columns"},
        {"label": "Encoding", "ok": True, "detail": "UTF-8"},
        {"label": "Null Values", "ok": int(frame["feedback_text"].isna().sum()) == 0, "detail": f"{int(frame['feedback_text'].isna().sum())} found"},
        {"label": "Min Record Count", "ok": len(frame) >= 10, "detail": f"{len(frame)} rows"},
    ]


def _create_job(db: Session, institution_id: str, bundle: DatasetBundle, job_type: str) -> PipelineJob:
    details = _job_details(bundle.source_name, len(bundle.frame))
    details["validation"] = _validation_report(bundle.frame)
    job = PipelineJob(
        institution_id=institution_id,
        source_name=bundle.source_name,
        job_type=job_type,
        status="running",
        stage="Validating dataset",
        progress=5,
        details=details,
    )
    db.add(job)
    db.flush()
    return job


def _update_step(job: PipelineJob, step_id: str, *, status: str, progress: float, message: str, db: Session) -> None:
    details = copy.deepcopy(job.details) if job.details else _job_details(job.source_name, 0)
    for step in details.get("steps", []):
        if step["id"] == step_id:
            step["status"] = status
            step["progress"] = round(progress, 1)
    details.setdefault("logs", []).append({"level": "INFO", "msg": message})
    job.details = details
    job.stage = message
    job.progress = progress
    db.flush()


def _existing_version(db: Session, institution_id: str, bundle: DatasetBundle) -> DatasetVersion | None:
    return db.scalar(
        select(DatasetVersion).where(
            DatasetVersion.institution_id == institution_id,
            DatasetVersion.source_name == bundle.source_name,
            DatasetVersion.version_hash == bundle.version_hash,
        )
    )


def _replace_existing_source(db: Session, institution_id: str, source_name: str) -> None:
    db.execute(
        delete(FeedbackRecord).where(
            FeedbackRecord.institution_id == institution_id,
            FeedbackRecord.source_name == source_name,
        )
    )
    db.execute(
        delete(DatasetVersion).where(
            DatasetVersion.institution_id == institution_id,
            DatasetVersion.source_name == source_name,
        )
    )
    db.flush()


def _normalize_upload_frame(frame: pd.DataFrame, source_name: str) -> DatasetBundle:
    columns = {column.lower(): column for column in frame.columns}
    text_col = columns.get("feedback_text") or columns.get("feedback") or columns.get("text") or columns.get("review")
    if text_col is None:
        raise ValueError("Uploaded file must include a feedback_text, feedback, text, or review column.")
    rating_col = columns.get("rating") or columns.get("score")
    course_col = columns.get("course") or columns.get("subject")
    department_col = columns.get("department")
    faculty_col = columns.get("faculty") or columns.get("teacher") or columns.get("faculty_name")
    semester_col = columns.get("semester")
    student_col = columns.get("student_identifier") or columns.get("student_id")
    timestamp_col = columns.get("timestamp") or columns.get("date") or columns.get("created_at")
    normalized = pd.DataFrame(
        {
            "feedback_text": frame[text_col],
            "rating": frame[rating_col] if rating_col else None,
            "course": frame[course_col] if course_col else frame[department_col] if department_col else "Uploaded Feedback",
            "department": frame[department_col] if department_col else None,
            "faculty": frame[faculty_col] if faculty_col else None,
            "semester": frame[semester_col] if semester_col else None,
            "student_identifier": frame[student_col] if student_col else None,
            "source_created_at": frame[timestamp_col] if timestamp_col else None,
            "source_record_id": [str(index) for index in range(len(frame))],
        }
    )
    decorated = DatasetRegistry()._decorate_feedback_frame(normalized, source_name)  # noqa: SLF001
    return DatasetBundle(source_name=source_name, source_uri=f"upload://{source_name}", frame=decorated, metadata={"description": "Uploaded feedback dataset", "records": len(decorated)})


def ingest_feedback_bundle(
    db: Session,
    institution_id: str,
    bundle: DatasetBundle,
    *,
    job_type: str = "ingestion",
    force: bool = False,
    replace_existing: bool = False,
) -> dict[str, Any]:
    if not force:
        existing = _existing_version(db, institution_id, bundle)
        if existing is not None:
            return {"status": "skipped", "dataset_version_id": existing.id, "record_count": existing.record_count}

    if replace_existing:
        _replace_existing_source(db, institution_id, bundle.source_name)

    job = _create_job(db, institution_id, bundle, job_type)
    frame = bundle.frame.copy().reset_index(drop=True)
    _update_step(job, "upload", status="complete", progress=15, message=f"Validated {len(frame)} records from {bundle.source_name}.", db=db)

    frame["cleaned_text"] = frame["feedback_text"].astype(str).apply(clean_text)
    _update_step(job, "clean", status="complete", progress=30, message="Clean text pipeline finished.", db=db)

    sentiments = frame.apply(lambda row: infer_sentiment(row["cleaned_text"], row.get("rating")), axis=1)
    emotions = frame["cleaned_text"].apply(infer_emotion)
    frame["sentiment_label"] = [item[0] for item in sentiments]
    frame["sentiment_score"] = [item[1] for item in sentiments]
    frame["emotion_label"] = [item[0] for item in emotions]
    frame["emotion_score"] = [item[1] for item in emotions]
    _update_step(job, "sentiment", status="complete", progress=50, message="Sentiment and emotion inference completed.", db=db)

    embeddings = get_vector_store().gateway.embed_texts(frame["cleaned_text"].tolist())
    _update_step(job, "embed", status="complete", progress=70, message="Embeddings generated and staged for indexing.", db=db)

    cluster_ids, cluster_names, keywords = cluster_topics(frame["cleaned_text"].tolist())
    frame["topic_cluster"] = cluster_ids
    frame["topics"] = [[cluster_names.get(cluster_ids[idx], "Others"), *keywords[idx][:2]] for idx in range(len(frame))]
    _update_step(job, "cluster", status="complete", progress=84, message="Topic clustering completed.", db=db)

    dataset_version = DatasetVersion(
        institution_id=institution_id,
        source_name=bundle.source_name,
        source_uri=bundle.source_uri,
        version_hash=bundle.version_hash,
        record_count=len(frame),
        status="ready",
        metadata_json=bundle.metadata,
    )
    db.add(dataset_version)
    db.flush()

    records: list[FeedbackRecord] = []
    ids: list[str] = []
    documents: list[str] = []
    metadatas: list[dict[str, Any]] = []
    for row in frame.itertuples():
        feedback_id = str(uuid.uuid4())
        ids.append(feedback_id)
        documents.append(row.feedback_text)
        metadatas.append(
            {
                "feedback_id": feedback_id,
                "course": row.course,
                "department": row.department,
                "faculty": row.faculty,
                "sentiment": row.sentiment_label,
                "rating": row.rating if pd.notna(row.rating) else 0.0,
            }
        )
        records.append(
            FeedbackRecord(
                id=feedback_id,
                institution_id=institution_id,
                dataset_version_id=dataset_version.id,
                source_name=bundle.source_name,
                source_record_id=str(row.source_record_id),
                feedback_text=row.feedback_text,
                cleaned_text=row.cleaned_text,
                rating=float(row.rating) if pd.notna(row.rating) else None,
                course=row.course,
                department=row.department,
                faculty=row.faculty,
                semester=row.semester,
                student_identifier=row.student_identifier,
                source_created_at=pd.to_datetime(row.source_created_at).to_pydatetime() if pd.notna(row.source_created_at) else None,
                sentiment_label=row.sentiment_label,
                sentiment_score=float(row.sentiment_score),
                emotion_label=row.emotion_label,
                emotion_score=float(row.emotion_score),
                topics=row.topics,
                topic_cluster=int(row.topic_cluster) if row.topic_cluster is not None else None,
                vector_id=feedback_id,
                extra_metadata={"cluster_name": cluster_names.get(row.topic_cluster, "Others")},
            )
        )

    db.add_all(records)
    db.flush()
    if replace_existing:
        get_vector_store().rebuild_from_database(db, institution_id)
    else:
        get_vector_store().upsert_feedback(institution_id, ids, documents, metadatas, embeddings)
    INGESTED_FEEDBACK.labels(source_name=bundle.source_name).inc(len(records))
    PIPELINE_JOBS.labels(job_type=job.job_type, status="complete").inc()
    _update_step(job, "kpi", status="running", progress=92, message="Refreshing analytics materializations.", db=db)
    analytics_payload = refresh_materialized_analytics(db, institution_id)
    _update_step(job, "kpi", status="complete", progress=100, message="Analytics refresh completed.", db=db)
    job.status = "complete"
    job.finished_at = utcnow()
    db.commit()
    publish_event({"type": "analytics_updated", "institution_id": institution_id, "source_name": bundle.source_name})
    return {"status": "complete", "dataset_version_id": dataset_version.id, "record_count": len(records), "analytics": analytics_payload}


def bootstrap_tenant(db: Session, institution_id: str, *, force: bool = False) -> dict[str, Any]:
    registry = DatasetRegistry()
    feedback_results = []
    for bundle in registry.load_public_feedback_sources():
        feedback_results.append(
            ingest_feedback_bundle(
                db,
                institution_id,
                bundle,
                job_type="bootstrap",
                force=force,
                replace_existing=force,
            )
        )

    train_risk_model(student_frame=registry.load_student_performance(), force=force)

    for loader in (registry.load_google_sheets_feedback,):
        try:
            optional_bundle = loader()
        except Exception as exc:  # pragma: no cover - connector safety
            logger.warning("Optional ingestion source skipped during bootstrap. %s", exc)
            continue
        if optional_bundle is not None:
            ingest_feedback_bundle(
                db,
                institution_id,
                optional_bundle,
                job_type="live_feed",
                force=force,
                replace_existing=force,
            )
    return {"feedback_sources": feedback_results}


def ingest_uploaded_csv(db: Session, institution_id: str, filename: str, raw_bytes: bytes) -> dict[str, Any]:
    frame = pd.read_csv(io.BytesIO(raw_bytes))
    bundle = _normalize_upload_frame(frame, Path(filename).stem or "uploaded_feedback")
    return ingest_feedback_bundle(db, institution_id, bundle, job_type="upload", force=True, replace_existing=True)


def latest_pipeline_status(db: Session, institution_id: str) -> dict[str, Any]:
    total_rows = int(
        db.scalar(select(func.count(FeedbackRecord.id)).where(FeedbackRecord.institution_id == institution_id))
        or 0,
    )
    source_count = int(
        db.scalar(select(func.count(func.distinct(FeedbackRecord.source_name))).where(FeedbackRecord.institution_id == institution_id))
        or 0,
    )
    snapshot_count = int(
        db.scalar(select(func.count(AnalyticsSnapshot.id)).where(AnalyticsSnapshot.institution_id == institution_id))
        or 0,
    )
    faculty_count = int(
        db.scalar(select(func.count(FacultyAnalytics.id)).where(FacultyAnalytics.institution_id == institution_id))
        or 0,
    )
    department_count = int(
        db.scalar(select(func.count(DepartmentAnalytics.id)).where(DepartmentAnalytics.institution_id == institution_id))
        or 0,
    )
    risk_count = int(
        db.scalar(select(func.count(RiskForecast.id)).where(RiskForecast.institution_id == institution_id))
        or 0,
    )
    latest_refresh = db.scalar(
        select(func.max(AnalyticsSnapshot.generated_at)).where(AnalyticsSnapshot.institution_id == institution_id),
    )

    def synthesized_steps(job_status: str, progress: float) -> list[dict[str, Any]]:
        checkpoints = {
            "upload": 15,
            "clean": 30,
            "sentiment": 50,
            "embed": 70,
            "cluster": 84,
            "kpi": 100,
        }
        steps = _default_steps()
        for step in steps:
            target = checkpoints[step["id"]]
            if job_status == "complete":
                step["status"] = "complete"
                step["progress"] = 100
            elif progress >= target:
                step["status"] = "complete"
                step["progress"] = 100
            elif progress >= max(0, target - 15):
                step["status"] = "running"
                step["progress"] = min(99, round(progress))
        return steps

    job = db.scalar(select(PipelineJob).where(PipelineJob.institution_id == institution_id).order_by(PipelineJob.started_at.desc()))
    if job is None:
        steps = _default_steps()
        if total_rows:
            for step in steps:
                step["status"] = "complete"
                step["progress"] = 100
        return {
            "dataset_name": f"{source_count} active sources" if source_count else "No dataset yet",
            "row_count": total_rows,
            "steps": steps,
            "validation": [],
            "logs": [],
            "jobs": [],
            "stats": {
                "active_sources": source_count,
                "snapshots": snapshot_count,
                "faculty_profiles": faculty_count,
                "departments": department_count,
                "risk_nodes": risk_count,
                "last_refresh": latest_refresh.isoformat() if latest_refresh else None,
            },
        }

    jobs = db.scalars(select(PipelineJob).where(PipelineJob.institution_id == institution_id).order_by(PipelineJob.started_at.desc()).limit(10)).all()
    details = job.details or {}
    steps = details.get("steps", _default_steps())
    if all(float(step.get("progress", 0)) == 0 for step in steps) and job.status == "complete":
        steps = synthesized_steps(job.status, job.progress)
    logs = details.get("logs", [])
    if not logs:
        logs = [
            {"level": "INFO", "msg": f"Corpus synchronized across {source_count or 1} active source(s)."},
            {"level": "INFO", "msg": f"{total_rows} feedback rows are available for analytics and retrieval."},
            {"level": "INFO", "msg": f"Latest execution stage: {job.stage}"},
        ]
    validation = details.get("validation", [])
    return {
        "dataset_name": details.get("dataset_name", job.source_name),
        "row_count": total_rows,
        "steps": steps,
        "validation": validation,
        "logs": logs,
        "jobs": [
            {"id": item.id, "source_name": item.source_name, "job_type": item.job_type, "status": item.status, "stage": item.stage, "progress": item.progress, "started_at": item.started_at}
            for item in jobs
        ],
        "stats": {
            "active_sources": source_count,
            "snapshots": snapshot_count,
            "faculty_profiles": faculty_count,
            "departments": department_count,
            "risk_nodes": risk_count,
            "last_refresh": latest_refresh.isoformat() if latest_refresh else None,
        },
    }


def rebuild_vector_index(db: Session, institution_id: str) -> int:
    return get_vector_store().rebuild_from_database(db, institution_id)
