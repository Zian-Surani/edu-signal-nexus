from __future__ import annotations

import logging
import re
from collections import Counter
from typing import Any

import numpy as np
from sklearn.cluster import MiniBatchKMeans
from sklearn.feature_extraction.text import TfidfVectorizer
from textblob import TextBlob

from app.core.config import get_settings


logger = logging.getLogger(__name__)

try:  # pragma: no cover - optional heavy dependency
    from bertopic import BERTopic
except Exception:  # pragma: no cover - optional heavy dependency
    BERTopic = None


EMOTION_LEXICON = {
    "Satisfied": {"clear", "helpful", "great", "excellent", "support", "understand", "engaging"},
    "Frustrated": {"confusing", "unclear", "rushed", "stress", "difficult", "frustrating", "overlap"},
    "Anxious": {"anxious", "worried", "pressure", "burnout", "panic", "unsafe", "deadline"},
    "Excited": {"excited", "innovative", "interesting", "fun", "love", "amazing"},
    "Grateful": {"grateful", "thankful", "appreciate", "kind", "mentor"},
}

TOPIC_ALIASES = {
    "curriculum": "Curriculum Structure",
    "course": "Curriculum Structure",
    "faculty": "Staff Accessibility",
    "teacher": "Staff Accessibility",
    "professor": "Staff Accessibility",
    "staff": "Staff Accessibility",
    "lab": "Digital Resources",
    "resource": "Digital Resources",
    "software": "Digital Resources",
    "career": "Placement & Career",
    "placement": "Placement & Career",
    "mental": "Mental Health",
    "stress": "Mental Health",
    "assessment": "Assessment",
    "exam": "Assessment",
}


def clean_text(text: str) -> str:
    normalized = re.sub(r"https?://\S+", " ", text or "")
    normalized = re.sub(r"[^A-Za-z0-9\s]", " ", normalized)
    normalized = re.sub(r"\s+", " ", normalized).strip().lower()
    return normalized


def infer_sentiment(text: str, rating: float | None) -> tuple[str, float]:
    if rating is not None and not np.isnan(rating):
        if rating >= 4:
            return "Positive", min(0.99, 0.55 + (rating - 4) * 0.22)
        if rating >= 3:
            return "Neutral", 0.55
        return "Negative", min(0.99, 0.65 + (3 - rating) * 0.12)

    polarity = TextBlob(text).sentiment.polarity
    if polarity > 0.15:
        return "Positive", min(0.99, 0.5 + polarity)
    if polarity < -0.15:
        return "Negative", min(0.99, 0.5 + abs(polarity))
    return "Neutral", 0.52


def infer_emotion(text: str) -> tuple[str, float]:
    tokens = set(clean_text(text).split())
    best_label = "Neutral"
    best_hits = 0
    for label, keywords in EMOTION_LEXICON.items():
        hits = len(tokens & keywords)
        if hits > best_hits:
            best_label = label
            best_hits = hits
    if best_hits == 0:
        return "Neutral", 0.35
    return best_label, min(0.98, 0.4 + best_hits * 0.18)


def extract_document_keywords(text: str, top_n: int = 3) -> list[str]:
    tokens = [token for token in clean_text(text).split() if len(token) > 3]
    counts = Counter(tokens)
    keywords = [TOPIC_ALIASES.get(token, token.title()) for token, _ in counts.most_common(top_n)]
    seen: set[str] = set()
    deduped: list[str] = []
    for keyword in keywords:
        if keyword not in seen:
            seen.add(keyword)
            deduped.append(keyword)
    return deduped or ["Others"]


def cluster_topics(texts: list[str]) -> tuple[list[int], dict[int, str], list[list[str]]]:
    cleaned = [clean_text(text) for text in texts]
    if not cleaned:
        return [], {}, []

    doc_keywords = [extract_document_keywords(text) for text in cleaned]
    if len(cleaned) == 1:
        label = doc_keywords[0][0] if doc_keywords[0] else "Others"
        return [0], {0: label}, doc_keywords

    sample_size = min(len(cleaned), get_settings().topic_model_sample_size)

    if BERTopic is not None and len(cleaned) >= 60:
        try:  # pragma: no cover - BERTopic path is expensive in CI
            model = BERTopic(embedding_model=None, verbose=False, min_topic_size=max(10, len(cleaned) // 30))
            labels, _ = model.fit_transform(cleaned[:sample_size])
            label_lookup: dict[int, str] = {}
            for topic_id in set(labels):
                if topic_id == -1:
                    label_lookup[topic_id] = "Others"
                    continue
                words = [word for word, _ in model.get_topic(topic_id)[:3]]
                label_lookup[topic_id] = " / ".join(word.title() for word in words if word)

            if sample_size != len(cleaned):
                transformed_labels, _ = model.transform(cleaned)
                labels = transformed_labels
            return list(labels), label_lookup, doc_keywords
        except Exception as exc:
            logger.warning("BERTopic clustering failed, falling back to MiniBatchKMeans. %s", exc)

    vectorizer = TfidfVectorizer(max_features=900, ngram_range=(1, 2), stop_words="english")
    matrix = vectorizer.fit_transform(cleaned)
    n_clusters = min(8, max(2, len(cleaned) // 80 or 2))
    model = MiniBatchKMeans(n_clusters=n_clusters, random_state=42, batch_size=256)
    labels = model.fit_predict(matrix)
    features = vectorizer.get_feature_names_out()
    label_lookup: dict[int, str] = {}
    for cluster_id, center in enumerate(model.cluster_centers_):
        top_terms = [features[index] for index in center.argsort()[-3:][::-1]]
        label_lookup[cluster_id] = " / ".join(term.title() for term in top_terms)
    return list(labels), label_lookup, doc_keywords


def map_topic_bucket(topic: str) -> str:
    lowered = topic.lower()
    if any(token in lowered for token in ("curriculum", "course", "module", "pace")):
        return "curriculum"
    if any(token in lowered for token in ("staff", "faculty", "professor", "teacher", "support")):
        return "staff"
    if any(token in lowered for token in ("digital", "resource", "lab", "software", "tool")):
        return "digital"
    return "other"
