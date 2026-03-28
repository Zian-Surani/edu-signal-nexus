# EduFeedback Frontend

Next.js frontend for the EduFeedback Intelligence Platform. It provides the landing page, login flow, dashboard analytics views, audit tools, archive/report UI, and retrieval copilot interface.

## Run Locally

```powershell
npm install
npm run dev
```

Open `http://localhost:3000`.

For a production check:

```powershell
npm run build
```

## App Sections

- `/`: landing page
- `/login`: themed authentication page
- `/dashboard`: executive pulse and intervention snapshot
- `/feedback`: feedback intelligence feed and live review intake
- `/sentiment`: department sentiment flow and inference cards
- `/faculty`: faculty leaderboard and scatter analytics
- `/risk`: institutional risk forecast
- `/audit`: ingestion, validation, health, and quality panels
- `/archive`: datasets and report history
- `/copilot`: RAG-style institutional question answering

## Implementation Notes

- Uses the App Router under `src/app/`.
- Shared shell/charts/cards live in `src/components/`.
- API/auth helpers live in `src/lib/` and `src/contexts/`.
- Requests proxy to the FastAPI backend via `next.config.ts`.
