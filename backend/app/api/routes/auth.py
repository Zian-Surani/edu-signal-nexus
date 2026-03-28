from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.api.deps import get_current_user
from app.db.models import FeedbackRecord, User
from app.db.session import get_db
from app.schemas import LoginRequest, RegisterRequest, TokenResponse, UserOut
from app.services.auth import authenticate_user, build_token_response, register_tenant, serialize_user


router = APIRouter(prefix="/auth", tags=["auth"])
logger = logging.getLogger(__name__)


def _bootstrap_if_empty(db: Session, user: User) -> None:
    if not get_settings().bootstrap_on_startup:
        return
    feedback_exists = db.scalar(
        select(FeedbackRecord.id).where(FeedbackRecord.institution_id == user.institution_id).limit(1)
    )
    if feedback_exists is not None:
        return
    try:
        from app.services.ingestion import bootstrap_tenant

        bootstrap_tenant(db, user.institution_id, force=False)
    except Exception as exc:  # pragma: no cover - login safety
        logger.warning("Tenant bootstrap skipped for %s. %s", user.institution_id, exc)


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = authenticate_user(db, payload.email, payload.password)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")
    _bootstrap_if_empty(db, user)
    return build_token_response(user)


@router.post("/register", response_model=TokenResponse)
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> TokenResponse:
    try:
        user = register_tenant(db, payload)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    _bootstrap_if_empty(db, user)
    return build_token_response(user)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)) -> UserOut:
    return serialize_user(user)
