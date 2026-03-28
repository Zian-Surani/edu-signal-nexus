from __future__ import annotations

import json
import logging
from functools import lru_cache
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.models import FeedbackRecord
from app.services.llm import ModelGateway, cosine_similarity


logger = logging.getLogger(__name__)


class VectorStore:
    def __init__(self) -> None:
        self.settings = get_settings()
        self.gateway = ModelGateway(self.settings)
        self.client: Any | None = None
        self._fallback_dir = Path(self.settings.chroma_path) / "_json_store"
        self._fallback_dir.mkdir(parents=True, exist_ok=True)

        try:  # pragma: no cover - optional local dependency
            import chromadb

            self.client = chromadb.PersistentClient(path=self.settings.chroma_path)
        except Exception as exc:  # pragma: no cover - import/runtime safety
            logger.warning("ChromaDB unavailable, using lightweight JSON vector store. %s", exc)

    @staticmethod
    def _collection_name(institution_id: str) -> str:
        return f"feedback_{institution_id.replace('-', '_')}"

    def _collection(self, institution_id: str):
        if self.client is None:
            raise RuntimeError("ChromaDB client is not available.")
        return self.client.get_or_create_collection(name=self._collection_name(institution_id))

    def _fallback_path(self, institution_id: str) -> Path:
        return self._fallback_dir / f"{self._collection_name(institution_id)}.json"

    def _load_fallback_records(self, institution_id: str) -> list[dict[str, Any]]:
        path = self._fallback_path(institution_id)
        if not path.exists():
            return []
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            logger.warning("Vector fallback store %s was invalid JSON. Resetting it.", path)
            return []

    def _write_fallback_records(self, institution_id: str, records: list[dict[str, Any]]) -> None:
        path = self._fallback_path(institution_id)
        path.write_text(json.dumps(records, ensure_ascii=True), encoding="utf-8")

    @staticmethod
    def _sanitize_metadata(metadata: dict[str, Any]) -> dict[str, Any]:
        clean: dict[str, Any] = {}
        for key, value in metadata.items():
            if value is None:
                clean[key] = ""
            elif isinstance(value, (str, int, float, bool)):
                clean[key] = value
            else:
                clean[key] = str(value)
        return clean

    def upsert_feedback(
        self,
        institution_id: str,
        ids: list[str],
        documents: list[str],
        metadatas: list[dict[str, Any]],
        embeddings: list[list[float]],
    ) -> None:
        if self.client is not None:
            collection = self._collection(institution_id)
            collection.upsert(
                ids=ids,
                documents=documents,
                metadatas=[self._sanitize_metadata(item) for item in metadatas],
                embeddings=embeddings,
            )
            return

        records = {item["id"]: item for item in self._load_fallback_records(institution_id)}
        for item_id, document, metadata, embedding in zip(ids, documents, metadatas, embeddings, strict=False):
            records[item_id] = {
                "id": item_id,
                "document": document,
                "metadata": self._sanitize_metadata(metadata),
                "embedding": embedding,
            }
        self._write_fallback_records(institution_id, list(records.values()))

    def query(self, institution_id: str, question: str, top_k: int | None = None) -> dict[str, Any]:
        if self.client is not None:
            embedding = self.gateway.embed_texts([question])[0]
            collection = self._collection(institution_id)
            return collection.query(
                query_embeddings=[embedding],
                n_results=top_k or self.settings.vector_top_k,
                include=["documents", "metadatas", "distances"],
            )

        records = self._load_fallback_records(institution_id)
        if not records:
            return {"documents": [[]], "metadatas": [[]], "distances": [[]]}

        query_embedding = self.gateway.embed_texts([question])[0]
        scored = []
        for record in records:
            similarity = cosine_similarity(query_embedding, record.get("embedding", []))
            distance = max(0.0, 1 - similarity)
            scored.append((distance, record))
        scored.sort(key=lambda item: item[0])
        selected = scored[: top_k or self.settings.vector_top_k]
        return {
            "documents": [[record.get("document", "") for _, record in selected]],
            "metadatas": [[record.get("metadata", {}) for _, record in selected]],
            "distances": [[round(distance, 6) for distance, _ in selected]],
        }

    def reset(self, institution_id: str) -> None:
        name = self._collection_name(institution_id)
        if self.client is not None:
            try:
                self.client.delete_collection(name)
            except Exception:
                logger.info("Vector collection %s did not exist.", name)
            return

        path = self._fallback_path(institution_id)
        if path.exists():
            path.unlink()

    def rebuild_from_database(self, db: Session, institution_id: str) -> int:
        self.reset(institution_id)
        rows = db.scalars(select(FeedbackRecord).where(FeedbackRecord.institution_id == institution_id)).all()
        if not rows:
            return 0
        ids = [row.id for row in rows]
        documents = [row.feedback_text for row in rows]
        metadatas = [
            {
                "feedback_id": row.id,
                "course": row.course or "",
                "department": row.department or "",
                "faculty": row.faculty or "",
                "sentiment": row.sentiment_label,
                "rating": row.rating or 0.0,
            }
            for row in rows
        ]
        embeddings = self.gateway.embed_texts([row.cleaned_text or row.feedback_text for row in rows])
        self.upsert_feedback(institution_id, ids, documents, metadatas, embeddings)
        return len(rows)


@lru_cache(maxsize=1)
def get_vector_store() -> VectorStore:
    return VectorStore()
