from __future__ import annotations

import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


TEST_DB = Path("backend-test.db").resolve()
os.environ.setdefault("DATABASE_URL", f"sqlite:///{TEST_DB}")
os.environ.setdefault("BOOTSTRAP_ON_STARTUP", "false")
os.environ.setdefault("SECRET_KEY", "test-secret")

from app.main import app  # noqa: E402
from app.db.session import initialize_database  # noqa: E402
from app.db.base import engine  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def setup_database():
    if TEST_DB.exists():
        TEST_DB.unlink()
    initialize_database()
    yield
    engine.dispose()
    if TEST_DB.exists():
        TEST_DB.unlink()


@pytest.fixture()
def client() -> TestClient:
    with TestClient(app) as test_client:
        yield test_client
