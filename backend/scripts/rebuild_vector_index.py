from sqlalchemy import select

from app.core.config import get_settings
from app.db.models import Institution
from app.db.session import SessionLocal, initialize_database
from app.services.vector_store import get_vector_store


if __name__ == "__main__":
    initialize_database()
    settings = get_settings()
    db = SessionLocal()
    try:
        institution = db.scalar(select(Institution).where(Institution.name == settings.default_institution_name))
        if institution is None:
            raise SystemExit("Default institution not found.")
        count = get_vector_store().rebuild_from_database(db, institution.id)
        print({"status": "complete", "indexed_records": count})
    finally:
        db.close()
