from __future__ import annotations

from sqlalchemy import select

from app.core.config import get_settings
from app.db.models import FeedbackRecord, Institution
from app.db.session import SessionLocal
from app.services.auth import ensure_default_tenant
from app.services.datasets import DatasetRegistry
from app.services.ingestion import bootstrap_tenant
from app.services.risk import train_risk_model
from app.services.vector_store import get_vector_store
from app.tasks.celery_app import celery_app


@celery_app.task(name="app.tasks.jobs.bootstrap_public_data")
def bootstrap_public_data() -> dict:
    settings = get_settings()
    db = SessionLocal()
    try:
        admin = ensure_default_tenant(
            db,
            settings.default_institution_name,
            settings.default_admin_name,
            settings.default_admin_email,
            settings.default_admin_password,
        )
        return bootstrap_tenant(db, admin.institution_id)
    finally:
        db.close()


@celery_app.task(name="app.tasks.jobs.poll_live_sources")
def poll_live_sources() -> dict:
    db = SessionLocal()
    try:
        settings = get_settings()
        institution = db.scalar(select(Institution).where(Institution.name == settings.default_institution_name))
        if institution is None:
            return {"status": "skipped", "reason": "institution_missing"}
        return bootstrap_tenant(db, institution.id, force=False)
    finally:
        db.close()


@celery_app.task(name="app.tasks.jobs.retrain_risk_model")
def retrain_risk_model() -> dict:
    bundle = train_risk_model(student_frame=DatasetRegistry().load_student_performance(), force=True)
    return {"status": "complete", "version": bundle.get("version"), "metrics": bundle.get("metrics")}


@celery_app.task(name="app.tasks.jobs.rebuild_default_vector_index")
def rebuild_default_vector_index() -> dict:
    db = SessionLocal()
    try:
        settings = get_settings()
        institution = db.scalar(select(Institution).where(Institution.name == settings.default_institution_name))
        if institution is None:
            return {"status": "skipped", "reason": "institution_missing"}
        count = get_vector_store().rebuild_from_database(db, institution.id)
        return {"status": "complete", "indexed_records": count}
    finally:
        db.close()
