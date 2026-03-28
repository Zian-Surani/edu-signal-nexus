from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.db.models import DatasetVersion, User
from app.db.session import get_db


router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/datasets")
def dataset_versions(db: Session = Depends(get_db), user: User = Depends(require_roles("admin", "analyst"))) -> list[dict]:
    rows = db.scalars(
        select(DatasetVersion).where(DatasetVersion.institution_id == user.institution_id).order_by(DatasetVersion.fetched_at.desc())
    ).all()
    return [
        {
            "id": row.id,
            "source_name": row.source_name,
            "source_uri": row.source_uri,
            "version_hash": row.version_hash,
            "record_count": row.record_count,
            "status": row.status,
            "fetched_at": row.fetched_at,
        }
        for row in rows
    ]


@router.post("/bootstrap")
def bootstrap(db: Session = Depends(get_db), user: User = Depends(require_roles("admin"))) -> dict:
    from app.services.ingestion import bootstrap_tenant

    return bootstrap_tenant(db, user.institution_id, force=True)


@router.post("/retrain-models")
def retrain_models(db: Session = Depends(get_db), user: User = Depends(require_roles("admin", "analyst"))) -> dict:
    from app.services.datasets import DatasetRegistry
    from app.services.risk import train_risk_model

    bundle = train_risk_model(student_frame=DatasetRegistry().load_student_performance(), force=True)
    return {"status": "complete", "model_version": bundle.get("version"), "metrics": bundle.get("metrics")}


@router.post("/rebuild-vector-index")
def rebuild_index(db: Session = Depends(get_db), user: User = Depends(require_roles("admin", "analyst"))) -> dict:
    from app.services.ingestion import rebuild_vector_index

    count = rebuild_vector_index(db, user.institution_id)
    return {"status": "complete", "indexed_records": count}
