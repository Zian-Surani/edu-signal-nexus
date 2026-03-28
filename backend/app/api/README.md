# API Layer

The API layer exposes frontend-facing endpoints and depends on service modules for the heavy lifting.

Current route groups:

- `auth`
- `analytics`
- `feedback`
- `pipeline`
- `copilot`
- `report`
- `admin`
- `health`

Guideline: keep request validation and response shaping here, and keep domain logic inside `app/services/`.
