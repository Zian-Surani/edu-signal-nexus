# EduFeedback Intelligence Platform

EduFeedback is a full-stack institutional intelligence web app for analyzing student feedback, surfacing faculty and department trends, forecasting risk, and supporting RAG-style copilot queries over the feedback corpus.

## What The Project Includes

- A branded landing page and themed login flow.
- Dashboard, sentiment, faculty, risk, audit, archive, feedback, and copilot pages.
- FastAPI analytics APIs backed by SQLite, vector search, and cached materialized snapshots.
- Manual live-review analysis with optional save-to-dataset flow.
- CSV ingestion, optional Google Sheets ingestion, and seeded public demo data.
- Markdown report generation plus retrieval-backed chat answers.

## Interface Gallery

| Preview 01 | Preview 02 |
| --- | --- |
| ![Preview 01](images/Screenshot%202026-03-28%20120646.png) | ![Preview 02](images/Screenshot%202026-03-28%20120700.png) |

| Preview 03 | Preview 04 |
| --- | --- |
| ![Preview 03](images/Screenshot%202026-03-28%20120706.png) | ![Preview 04](images/Screenshot%202026-03-28%20120717.png) |

| Preview 05 | Preview 06 |
| --- | --- |
| ![Preview 05](images/Screenshot%202026-03-28%20120725.png) | ![Preview 06](images/Screenshot%202026-03-28%20120731.png) |

| Preview 07 | Preview 08 |
| --- | --- |
| ![Preview 07](images/Screenshot%202026-03-28%20120738.png) | ![Preview 08](images/Screenshot%202026-03-28%20120745.png) |

| Preview 09 | Preview 10 |
| --- | --- |
| ![Preview 09](images/Screenshot%202026-03-28%20120756.png) | ![Preview 10](images/Screenshot%202026-03-28%20120805.png) |

| Preview 11 | Preview 12 |
| --- | --- |
| ![Preview 11](images/Screenshot%202026-03-28%20120816.png) | ![Preview 12](images/Screenshot%202026-03-28%20120824.png) |

| Preview 13 |
| --- |
| ![Preview 13](images/Screenshot%202026-03-28%20120832.png) |

## Repo Layout

- `backend/`: FastAPI app, analytics services, ingestion pipeline, tests, and local startup helpers.
- `frontend/`: Next.js app router UI and shared components.
- `RUN_BOTH.txt`: quick local run notes.
- `start_local.py`: root helper that launches the backend with the project environment.

## Local Run

1. Start the backend from the repo root:

```powershell
python start_local.py
```

2. Start the frontend in a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

3. Open `http://localhost:3000`.

Default seeded login:

- Email: `admin@edu.ai`
- Password: `password123`

## Environment Notes

- `backend/.env` and `backend/.env.local` are local-only and should not be committed.
- `backend/.env.example` is the safe public template for GitHub.
- Gemini or OpenAI keys improve report and copilot generation quality.
- Google Sheets ingestion requires a service-account JSON path and a shared sheet.
- The backend works without Redis and without Reddit.

## GitHub Notes

- Local databases, virtual environments, `.next`, and `node_modules` are ignored by the root `.gitignore`.
- The repo keeps only the app code, docs, and reproducible configuration that matter for collaboration.
