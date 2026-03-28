from __future__ import annotations

import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest
from sqlalchemy import select

from app.api.router import api_router
from app.core.config import get_settings
from app.core.logging import configure_logging
from app.core.metrics import HTTP_LATENCY, HTTP_REQUESTS
from app.db.models import FeedbackRecord
from app.db.session import SessionLocal, initialize_database
from app.services.auth import ensure_default_tenant
from app.services.ingestion import bootstrap_tenant


logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI):
    configure_logging()
    settings = get_settings()
    initialize_database()
    db = SessionLocal()
    try:
        admin = ensure_default_tenant(
            db,
            settings.default_institution_name,
            settings.default_admin_name,
            settings.default_admin_email,
            settings.default_admin_password,
        )
        feedback_exists = db.scalar(select(FeedbackRecord.id).where(FeedbackRecord.institution_id == admin.institution_id).limit(1))
        if settings.bootstrap_on_startup and feedback_exists is None:
            logger.info("Bootstrapping public datasets for institution %s", admin.institution_id)
            bootstrap_tenant(db, admin.institution_id, force=False)
    except Exception as exc:  # pragma: no cover - startup safety
        logger.exception("Startup bootstrap failed: %s", exc)
    finally:
        db.close()
    yield


settings = get_settings()
app = FastAPI(title=settings.project_name, version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def metrics_middleware(request: Request, call_next):
    started_at = time.perf_counter()
    response = await call_next(request)
    elapsed = time.perf_counter() - started_at
    path = request.url.path
    HTTP_REQUESTS.labels(request.method, path, response.status_code).inc()
    HTTP_LATENCY.labels(request.method, path).observe(elapsed)
    return response


@app.exception_handler(HTTPException)
async def http_exception_handler(_: Request, exc: HTTPException) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={"error": {"code": exc.status_code, "message": exc.detail}})


@app.exception_handler(Exception)
async def generic_exception_handler(_: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled exception: %s", exc)
    return JSONResponse(status_code=500, content={"error": {"code": 500, "message": "Internal server error"}})


@app.get("/metrics")
def metrics() -> Response:
    return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)


app.include_router(api_router, prefix=settings.api_v1_prefix)
