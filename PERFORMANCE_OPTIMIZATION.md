# Local Performance Notes

## What was optimized

### 1. Backend startup is lazy now
- Analytics, feedback, pipeline, copilot, report, and admin routes no longer pull heavyweight services into memory at app import time.
- Chroma is now optional for local use. If it is unavailable, the backend falls back to a lightweight JSON vector store so copilot and vector rebuilds still work.
- Report PDF generation loads `reportlab` only when a PDF is requested.

### 2. Local environment files now load correctly
- `backend/app/core/config.py` now reads both `.env` and `.env.local`.
- `CORS_ORIGINS` parsing now supports JSON-style arrays from `.env.local`, so the frontend can connect without hidden CORS issues.

### 3. Backend reloader no longer watches huge folders
- `backend/start_local.py` runs uvicorn with `reload_dirs=["app"]`.
- It excludes `venv`, `venv_clean`, database files, reports, and caches.
- This is the biggest fix for the “terminal makes the laptop freeze” problem.

### 4. Frontend development is lighter
- `npm run dev` now binds directly to `127.0.0.1`.
- Next dev ignores the heavy stitched HTML/asset folders and conversion scratch files during watch mode.
- Production build is pinned to webpack mode so it matches the verified config cleanly on Next 16.

### 5. Auth and local test/runtime dependencies were stabilized
- Registration now accepts the frontend payload shape directly.
- Local requirements now include `reportlab`, `httpx`, and a compatible `bcrypt==4.0.1`.

## Verified

- Frontend lint: passed
- Frontend production build: passed
- Backend pytest: passed

## Recommended local commands

### Backend
```powershell
cd backend
.\venv\Scripts\activate
python start_local.py
```

### Frontend
```powershell
cd frontend
npm run dev
```
