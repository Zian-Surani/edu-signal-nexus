from __future__ import annotations

import logging
from functools import lru_cache

import numpy as np
from sklearn.feature_extraction.text import HashingVectorizer

from app.core.config import Settings, get_settings


logger = logging.getLogger(__name__)


@lru_cache(maxsize=1)
def _hashing_vectorizer() -> HashingVectorizer:
    return HashingVectorizer(
        n_features=384,
        alternate_sign=False,
        norm="l2",
        ngram_range=(1, 2),
        stop_words="english",
    )


class ModelGateway:
    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()

    def _local_embeddings(self, texts: list[str]) -> list[list[float]]:
        vectors = _hashing_vectorizer().transform(texts)
        return vectors.toarray().astype(float).tolist()

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        return self._local_embeddings(texts)

    def generate_text(self, prompt: str, system_prompt: str) -> str:
        if self.settings.gemini_api_key:
            try:
                import google.generativeai as genai

                genai.configure(api_key=self.settings.gemini_api_key)
                model = genai.GenerativeModel(model_name=self.settings.gemini_chat_model)
                response = model.generate_content(f"{system_prompt}\n\n{prompt}")
                return getattr(response, "text", "") or ""
            except Exception as exc:  # pragma: no cover - network dependent
                logger.warning("Gemini generation failed, falling back to secondary providers. %s", exc)

        if self.settings.openai_api_key:
            try:
                from openai import OpenAI

                client = OpenAI(api_key=self.settings.openai_api_key)
                response = client.chat.completions.create(
                    model=self.settings.openai_chat_model,
                    temperature=0.2,
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": prompt},
                    ],
                )
                return response.choices[0].message.content or ""
            except Exception as exc:  # pragma: no cover - network dependent
                logger.warning("OpenAI generation failed, falling back to local response. %s", exc)

        return ""

    @staticmethod
    def chunk_text(text: str, size: int = 180) -> list[str]:
        if not text:
            return []
        return [text[index : index + size] for index in range(0, len(text), size)]


def cosine_similarity(a: list[float], b: list[float]) -> float:
    first = np.array(a, dtype=float)
    second = np.array(b, dtype=float)
    denom = np.linalg.norm(first) * np.linalg.norm(second)
    if denom == 0:
        return 0.0
    return float(np.dot(first, second) / denom)
