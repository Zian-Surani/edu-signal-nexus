from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.db.models import User
from app.db.session import get_db
from app.schemas import ReportRequest


router = APIRouter(prefix="/report", tags=["report"])


@router.get("/history")
def history(db: Session = Depends(get_db), user: User = Depends(require_roles("admin", "analyst"))) -> list[dict]:
    from app.services.reporting import list_reports

    return list_reports(db, user)


@router.post("/generate")
def create_report(request: ReportRequest, db: Session = Depends(get_db), user: User = Depends(require_roles("admin", "analyst"))) -> dict:
    from app.services.reporting import generate_report

    return generate_report(db, user, request.modules, request.format)


@router.get("/download/{report_id}")
def download_report(report_id: str, db: Session = Depends(get_db), user: User = Depends(require_roles("admin", "analyst"))) -> FileResponse:
    from app.services.reporting import get_report_file_path

    path = get_report_file_path(db, user, report_id)
    if path is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report PDF not found.")
    return FileResponse(path, media_type="application/pdf", filename=path.name)
