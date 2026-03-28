# Services Layer

This folder contains the main backend intelligence logic.

Key modules:

- `analytics.py`: overview, department, faculty, risk, and intelligence-hub payload generation.
- `ingestion.py`: bootstrap, CSV upload, pipeline status, and vector refresh flow.
- `reviews.py`: live review analysis and optional persistence.
- `risk.py`: risk-model training and forecast generation.
- `rag.py`: retrieval and answer-grounding helpers for copilot/report workflows.
- `vector_store.py`: ChromaDB or JSON fallback vector storage.
- `datasets.py`: local/public dataset loaders and optional connector adapters.

If a new API feature needs data transformation or model logic, this is usually the right place.
