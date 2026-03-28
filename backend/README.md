# EduFeedback Backend

FastAPI backend for the EduFeedback Intelligence Platform. It ingests feedback data, materializes analytics snapshots, powers retrieval-backed copilot answers, and serves the frontend dashboards.

## Current Stack

- FastAPI + Pydantic + SQLAlchemy
- Local SQLite database for development
- Pandas + scikit-learn analytics and risk forecasting
- ChromaDB when available, JSON vector fallback otherwise
- Gemini or OpenAI for richer generation when keys are present

## Run Locally

From the repo root, the easiest path is:

```powershell
python start_local.py
```

Or, from `backend/` directly:

```powershell
.\venv\Scripts\python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Backend API: `http://127.0.0.1:8000`

OpenAPI docs: `http://127.0.0.1:8000/docs`

## Default Login

- Email: `admin@edu.ai`
- Password: `password123`

## Data Inputs

- Seeded public feedback datasets for demo/bootstrap.
- Manual live review submission from the feedback page.
- CSV upload from the audit page.
- Optional Google Sheets ingestion when credentials are configured.

## Main API Areas

- `auth`: login, registration, current-user profile.
- `analytics`: overview, trend, topics, departments, faculty, risk, intelligence hub, SSE updates.
- `feedback`: paginated feedback feed and live review analysis.
- `pipeline`: ingestion status and CSV upload.
- `copilot`: retrieval-backed questions and conversation history.
- `report`: markdown and PDF report generation.
- `admin`: bootstrap, retrain, and vector rebuild actions.

## Important Local Files

- `.env.example`: safe template for required configuration.
- `.env` / `.env.local`: local secrets and machine-specific paths.
- `edufeedback.db`: local development database.

## Notes

- Reddit is not part of the current active ingestion flow.
- Redis is optional and not required for local development.
- The backend is designed to stay usable even without external model keys.
