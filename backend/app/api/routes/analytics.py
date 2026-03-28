from __future__ import annotations

import asyncio
import json

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sse_starlette.sse import EventSourceResponse
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_user_from_token
from app.core.events import event_broker
from app.db.models import User
from app.db.session import get_db


router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/overview")
def overview(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    from app.services.analytics import get_overview

    return get_overview(db, user.institution_id)


@router.get("/sentiment-trend")
def sentiment_trend(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[dict]:
    from app.services.analytics import get_sentiment_trend

    return get_sentiment_trend(db, user.institution_id)


@router.get("/topics")
def topics(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    from app.services.analytics import get_topics

    return get_topics(db, user.institution_id)


@router.get("/departments")
def departments(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    from app.services.analytics import get_departments

    return get_departments(db, user.institution_id)


@router.get("/faculty")
def faculty(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    from app.services.analytics import get_faculty

    return get_faculty(db, user.institution_id)


@router.get("/risk-forecast")
def risk_forecast(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    from app.services.analytics import get_risk_forecast

    return get_risk_forecast(db, user.institution_id)


@router.get("/intelligence")
def intelligence(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    from app.services.analytics import get_intelligence_hub

    return get_intelligence_hub(db, user.institution_id)


@router.get("/stream")
async def stream_updates(
    token: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> EventSourceResponse:
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token query parameter is required for SSE.")
    user = get_user_from_token(token, db)
    queue = event_broker.subscribe()

    async def event_generator():
        try:
            while True:
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=15)
                    if event.get("institution_id") != user.institution_id:
                        continue
                    yield {"event": "analytics", "data": json.dumps(event, default=str)}
                except asyncio.TimeoutError:
                    yield {"event": "ping", "data": json.dumps({"institution_id": user.institution_id})}
        finally:
            event_broker.unsubscribe(queue)

    return EventSourceResponse(event_generator())
