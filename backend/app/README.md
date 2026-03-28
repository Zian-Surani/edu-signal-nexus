# Backend App Structure

`app/` contains the runtime backend code.

- `api/`: FastAPI route registration and request handlers.
- `core/`: settings, auth, caching, events, and cross-cutting runtime utilities.
- `db/`: ORM models, sessions, and base helpers.
- `services/`: analytics, ingestion, NLP, risk, RAG, reports, and review-analysis logic.
- `tasks/`: background-task helpers and async orchestration code.
- `utils/`: smaller shared helpers used across modules.

When adding new backend features, prefer putting business logic in `services/` and keeping route handlers thin.
