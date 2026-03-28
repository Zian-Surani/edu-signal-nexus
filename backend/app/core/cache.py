from __future__ import annotations

import json
import logging
from functools import lru_cache
from typing import Any

from app.core.config import get_settings


logger = logging.getLogger(__name__)

try:  # pragma: no cover - optional local dependency
    import redis
except Exception:  # pragma: no cover - import safety
    redis = None


@lru_cache(maxsize=1)
def get_redis_client() -> "redis.Redis | None":
    if redis is None:
        logger.info("Redis package is not installed; continuing without cache.")
        return None
    settings = get_settings()
    try:
        client = redis.Redis.from_url(settings.redis_url, decode_responses=True)
        client.ping()
        return client
    except Exception as exc:  # pragma: no cover - network dependent
        logger.info("Redis unavailable, continuing without cache. %s", exc)
        return None


def cache_get_json(key: str) -> dict[str, Any] | list[Any] | None:
    client = get_redis_client()
    if client is None:
        return None
    raw = client.get(key)
    if not raw:
        return None
    return json.loads(raw)


def cache_set_json(key: str, value: dict[str, Any] | list[Any], ttl: int) -> None:
    client = get_redis_client()
    if client is None:
        return
    client.setex(key, ttl, json.dumps(value, default=str))


def cache_delete_pattern(pattern: str) -> None:
    client = get_redis_client()
    if client is None:
        return
    for key in client.scan_iter(match=pattern):
        client.delete(key)
