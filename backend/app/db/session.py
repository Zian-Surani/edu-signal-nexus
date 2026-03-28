from __future__ import annotations

from collections.abc import Generator

from sqlalchemy.orm import Session

from app.db.base import Base, SessionLocal, engine


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def initialize_database() -> None:
    from app.db import models  # noqa: F401

    Base.metadata.create_all(bind=engine)
