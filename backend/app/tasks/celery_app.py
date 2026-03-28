from __future__ import annotations

from celery import Celery

from app.core.config import get_settings


settings = get_settings()
celery_app = Celery("edufeedback", broker=settings.redis_url, backend=settings.redis_url)
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    beat_schedule={
        "poll-reddit-feedback": {"task": "app.tasks.jobs.poll_live_sources", "schedule": 1800.0},
        "poll-google-sheets": {"task": "app.tasks.jobs.poll_live_sources", "schedule": 900.0},
    },
)
