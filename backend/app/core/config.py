from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    project_name: str = "EduFeedback - Cyber-Auditor Intelligence System"
    api_v1_prefix: str = "/api/v1"
    secret_key: str = "change-me-before-production"
    access_token_expire_minutes: int = 60 * 24

    database_url: str = "sqlite:///./edufeedback.db"
    redis_url: str = "redis://redis:6379/0"
    chroma_path: str = "/app/data/chroma"
    datasets_dir: str = "/app/data/datasets"
    models_dir: str = "/app/data/models"
    reports_dir: str = "/app/data/reports"

    cors_origins: list[str] = ["http://localhost:3000"]
    bootstrap_on_startup: bool = False  # Disabled by default, enabled in local env when needed
    bootstrap_max_feedback_rows: int = 800  # Large enough for richer charts and stronger retrieval locally
    topic_model_sample_size: int = 50  # Reduced from 1500 for lighter processing
    analytics_cache_ttl_seconds: int = 300
    copilot_cache_ttl_seconds: int = 900
    vector_top_k: int = 5
    feedback_page_size: int = 20

    default_institution_name: str = "Sovereign Intelligence Institute"
    default_admin_name: str = "Chief Auditor"
    default_admin_email: str = "admin@edu.ai"
    default_admin_password: str = "password123"

    openai_api_key: str | None = None
    openai_chat_model: str = "gpt-4o-mini"
    openai_embedding_model: str = "text-embedding-3-small"
    gemini_api_key: str | None = None
    gemini_chat_model: str = "models/gemini-2.5-flash"
    gemini_embedding_model: str = "models/gemini-embedding-001"

    reddit_client_id: str | None = None
    reddit_client_secret: str | None = None
    reddit_user_agent: str = "EduFeedback/1.0"
    reddit_subreddit: str = "education"

    google_sheet_id: str | None = None
    google_sheets_worksheet: str = "Sheet1"
    google_service_account_file: str | None = None
    local_feedback_zip: str | None = None

    model_config = SettingsConfigDict(
        env_file=(".env", ".env.local"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
        env_ignore_empty=True,
    )

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, list):
            return value
        if isinstance(value, str):
            stripped = value.strip()
            if stripped.startswith("["):
                try:
                    parsed = json.loads(stripped)
                except json.JSONDecodeError:
                    parsed = None
                if isinstance(parsed, list):
                    return [str(item).strip() for item in parsed if str(item).strip()]
            return [item.strip() for item in value.split(",") if item.strip()]
        return ["http://localhost:3000"]

    def ensure_dirs(self) -> None:
        for raw_path in (self.chroma_path, self.datasets_dir, self.models_dir, self.reports_dir):
            Path(raw_path).mkdir(parents=True, exist_ok=True)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    settings = Settings()
    settings.ensure_dirs()
    return settings
