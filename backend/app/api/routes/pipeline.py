from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.db.models import User
from app.db.session import get_db


router = APIRouter(prefix="/pipeline", tags=["pipeline"])


@router.get("/status")
def status_view(db: Session = Depends(get_db), user: User = Depends(require_roles("admin", "analyst", "viewer"))) -> dict:
    from app.services.ingestion import latest_pipeline_status

    return latest_pipeline_status(db, user.institution_id)


@router.post("/upload")
async def upload_dataset(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "analyst")),
) -> dict:
    from app.services.ingestion import ingest_uploaded_csv

    if not file.filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Filename is required.")
    payload = await file.read()
    return ingest_uploaded_csv(db, user.institution_id, file.filename, payload)
