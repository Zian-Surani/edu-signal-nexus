from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.models import User
from app.db.session import get_db
from app.schemas import ReviewAnalysisRequest, ReviewAnalysisResponse


router = APIRouter(prefix="/feedback", tags=["feedback"])


@router.get("")
def list_feedback(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    sentiment: str | None = Query(default=None),
    department: str | None = Query(default=None),
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    from app.services.analytics import build_feedback_payload

    return build_feedback_payload(
        db,
        user.institution_id,
        page=page,
        page_size=page_size,
        sentiment=sentiment,
        department=department if department and department != "All" else None,
        search=search,
    )


@router.post("/analyze", response_model=ReviewAnalysisResponse)
def analyze_feedback(
    payload: ReviewAnalysisRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    from app.services.reviews import analyze_review

    try:
        return analyze_review(db, user.institution_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
