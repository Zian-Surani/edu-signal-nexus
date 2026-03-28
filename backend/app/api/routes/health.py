from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter
from sqlalchemy import text

from app.core.config import get_settings
from app.db.base import engine


router = APIRouter(tags=["health"])


@router.get("/health")
def health_check() -> dict[str, object]:
    settings = get_settings()
    database_ok = False
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        database_ok = True
    except Exception:
        database_ok = False

    llm_provider = "local"
    if settings.gemini_api_key:
        llm_provider = "gemini"
    elif settings.openai_api_key:
        llm_provider = "openai"

    return {
        "status": "ok" if database_ok else "degraded",
        "services": {
            "database": database_ok,
            "vector_store": Path(settings.chroma_path).exists(),
            "risk_model": (Path(settings.models_dir) / "risk_model.joblib").exists(),
            "reports_dir": Path(settings.reports_dir).exists(),
            "llm_provider": llm_provider,
        },
    }
