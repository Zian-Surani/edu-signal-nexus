from __future__ import annotations

import json

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.models import User
from app.db.session import get_db
from app.schemas import CopilotQueryRequest


router = APIRouter(prefix="/copilot", tags=["copilot"])


@router.post("/query")
def query(request: CopilotQueryRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    from app.services.llm import ModelGateway
    from app.services.rag import query_copilot

    payload = query_copilot(db, user, request.question, conversation_id=request.conversation_id)
    if not request.stream:
        return payload

    chunks = ModelGateway.chunk_text(payload["answer"], size=120)

    async def generator():
        yield f"data: {json.dumps({'type': 'meta', 'conversation_id': payload['conversation_id'], 'confidence': payload['confidence']})}\n\n"
        for chunk in chunks:
            yield f"data: {json.dumps({'type': 'chunk', 'content': chunk})}\n\n"
        yield f"data: {json.dumps({'type': 'done', 'sources': payload['sources'], 'cache_hit': payload['cache_hit']})}\n\n"

    return StreamingResponse(generator(), media_type="text/event-stream")


@router.get("/history/{conversation_id}")
def history(conversation_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    from app.services.rag import get_history

    return get_history(db, user, conversation_id)
