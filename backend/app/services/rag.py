from __future__ import annotations

import hashlib
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.cache import cache_get_json, cache_set_json
from app.core.config import get_settings
from app.db.models import CopilotConversation, CopilotMessage, User
from app.services.analytics import get_departments, get_faculty, get_overview, get_risk_forecast
from app.services.llm import ModelGateway
from app.services.vector_store import get_vector_store


def _conversation_title(question: str) -> str:
    return question[:72].strip() or "Analytics Query"


def _cache_key(institution_id: str, question: str) -> str:
    digest = hashlib.sha256(question.strip().lower().encode("utf-8")).hexdigest()
    return f"copilot:{institution_id}:{digest}"


def _confidence_from_distances(distances: list[float]) -> float:
    if not distances:
        return 0.55
    average = sum(float(item) for item in distances) / len(distances)
    return round(max(0.4, min(0.98, 1 / (1 + average))), 2)


def _is_informative_snippet(text: str) -> bool:
    cleaned = " ".join((text or "").split())
    words = [token for token in cleaned.split() if any(char.isalpha() for char in token)]
    return len(cleaned) >= 25 and len(words) >= 4


def _local_answer(db: Session, user: User, question: str, sources: list[dict[str, Any]]) -> str:
    overview = get_overview(db, user.institution_id)
    department_payload = get_departments(db, user.institution_id)
    departments = department_payload["summary"]
    interventions = department_payload.get("interventions", [])
    faculty = get_faculty(db, user.institution_id)["items"]
    risk = get_risk_forecast(db, user.institution_id)["cards"]

    lead_department = departments[0]["dept"] if departments else "the institution"
    top_faculty = faculty[0]["name"] if faculty else "the leading faculty cohort"
    dominant_risk = max(risk, key=lambda item: item["risk"]) if risk else {"label": "overall institutional risk", "risk": 20}
    priority_intervention = interventions[0] if interventions else None
    lowered_question = question.lower()
    evidence = "\n".join(
        f"- {source['snippet']} ({source.get('department') or 'General'} / {source.get('course') or 'Unknown course'})"
        for source in sources[:3]
    ) if sources else "- No matching evidence snippets were retrieved."
    dominant_source = sources[0] if sources else None
    if "placement" in lowered_question:
        placement_risk = next((item for item in risk if item["id"] == "placement"), dominant_risk)
        answer_line = f"The strongest current placement signal is {placement_risk['label']} at {placement_risk['risk']}%."
    elif "dropout" in lowered_question:
        dropout_risk = next((item for item in risk if item["id"] == "dropout"), dominant_risk)
        answer_line = f"The strongest current dropout signal is {dropout_risk['label']} at {dropout_risk['risk']}%."
    elif "risk" in lowered_question:
        answer_line = f"The highest modeled institutional risk right now is {dominant_risk['label']} at {dominant_risk['risk']}%."
    elif any(token in lowered_question for token in ("intervene", "intervention", "priority", "action")) and priority_intervention:
        answer_line = (
            f"The first intervention should target {priority_intervention['department']} around {priority_intervention['focus']}. "
            f"Current sentiment is {priority_intervention['current_sentiment']}% with risk at {priority_intervention['risk_before']}%, "
            f"and the model projects movement to {priority_intervention['projected_sentiment']}% after the recommended action."
        )
    elif any(token in lowered_question for token in ("faculty", "teacher", "professor")):
        answer_line = f"The clearest faculty signal currently points to {top_faculty}."
    elif any(token in lowered_question for token in ("satisfaction", "department", "cse", "computer science")):
        answer_line = f"The strongest satisfaction trend currently comes from {lead_department}."
    else:
        answer_line = (
            f"The strongest retrieved evidence points to {dominant_source.get('department') or 'a cross-institution pattern'}."
            if dominant_source
            else "The analytics layer has institution-wide trends, but no tightly matching evidence snippet was retrieved for this question."
        )
    return (
        f"Institution snapshot: {overview['narrative']}\n\n"
        f"Direct answer: {answer_line}\n"
        f"Question focus: {question}\n"
        f"Lead department signal: {lead_department} currently anchors the strongest satisfaction trend.\n"
        f"Faculty signal: {top_faculty} remains the most consistently positive faculty profile.\n"
        f"Risk signal: {dominant_risk['label']} is running at {dominant_risk['risk']}% and should be monitored in the next refresh cycle.\n\n"
        f"Evidence snippets:\n{evidence}"
    )


def _get_or_create_conversation(db: Session, user: User, conversation_id: str | None, question: str) -> CopilotConversation:
    if conversation_id:
        existing = db.scalar(
            select(CopilotConversation).where(
                CopilotConversation.id == conversation_id,
                CopilotConversation.institution_id == user.institution_id,
                CopilotConversation.user_id == user.id,
            )
        )
        if existing:
            return existing
    conversation = CopilotConversation(institution_id=user.institution_id, user_id=user.id, title=_conversation_title(question))
    db.add(conversation)
    db.flush()
    return conversation


def _save_message(db: Session, conversation_id: str, role: str, content: str, confidence: float | None = None, sources: list[dict[str, Any]] | None = None) -> None:
    db.add(
        CopilotMessage(
            conversation_id=conversation_id,
            role=role,
            content=content,
            confidence=confidence,
            sources=sources or [],
        )
    )


def query_copilot(db: Session, user: User, question: str, conversation_id: str | None = None) -> dict[str, Any]:
    cache_key = _cache_key(user.institution_id, question)
    cached = cache_get_json(cache_key)
    vector_results = get_vector_store().query(user.institution_id, question, top_k=max(get_settings().vector_top_k * 8, 30))
    metadatas = vector_results.get("metadatas", [[]])[0]
    documents = vector_results.get("documents", [[]])[0]
    distances = vector_results.get("distances", [[]])[0]
    sources = []
    fallback_sources = []
    seen_snippets: set[str] = set()
    for metadata, document, distance in zip(metadatas, documents, distances, strict=False):
        payload = {
            "feedback_id": metadata.get("feedback_id", ""),
            "score": round(max(0.0, 1 / (1 + float(distance))), 3),
            "snippet": (document or "")[:220].strip(),
            "course": metadata.get("course"),
            "department": metadata.get("department"),
        }
        normalized_snippet = payload["snippet"].lower()
        if normalized_snippet in seen_snippets:
            continue
        seen_snippets.add(normalized_snippet)
        fallback_sources.append(payload)
        if _is_informative_snippet(payload["snippet"]):
            sources.append(payload)
        if len(sources) >= get_settings().vector_top_k:
            break
    if not sources:
        sources = fallback_sources[: get_settings().vector_top_k]

    conversation = _get_or_create_conversation(db, user, conversation_id, question)
    _save_message(db, conversation.id, "user", question)
    confidence = _confidence_from_distances(distances)

    if cached:
        answer = cached["answer"]
        cache_hit = True
    else:
        gateway = ModelGateway()
        department_payload = get_departments(db, user.institution_id)
        faculty_payload = get_faculty(db, user.institution_id)
        priority_interventions = "\n".join(
            f"- {item['department']}: focus={item['focus']}, current_sentiment={item['current_sentiment']}%, projected_sentiment={item['projected_sentiment']}%, risk_before={item['risk_before']}%, action={item['action']}"
            for item in department_payload.get("interventions", [])[:3]
        ) or "- No intervention tracks available."
        department_summary = "\n".join(
            f"- {item['dept']}: satisfaction={item['satisfaction']}%, risk={item['risk']}%, volume={item['volume']}"
            for item in department_payload.get("summary", [])[:5]
        ) or "- No department summary available."
        faculty_summary = "\n".join(
            f"- {item['name']} ({item['department']}): score={item['score']}/10, sentiment={item['sentiment']}%, complaint_density={item.get('complaintDensity', 0)}%"
            for item in faculty_payload.get("items", [])[:5]
        ) or "- No faculty summary available."
        context = "\n".join(
            f"[{idx + 1}] Department={source.get('department')} Course={source.get('course')} Snippet={source.get('snippet')}"
            for idx, source in enumerate(sources)
        )
        system_prompt = (
            "You are EduFeedback Copilot. Use institutional analytics first and retrieved snippets second. "
            "For strategic recommendations, prioritize risk, intervention, and department metrics over isolated snippets. "
            "Be concise, specific, and cite the relevant department or faculty by name."
        )
        prompt = (
            f"Question: {question}\n"
            f"Institution overview: {get_overview(db, user.institution_id)}\n"
            f"Department summary:\n{department_summary}\n"
            f"Priority interventions:\n{priority_interventions}\n"
            f"Faculty summary:\n{faculty_summary}\n"
            f"Retrieved evidence:\n{context}"
        )
        answer = gateway.generate_text(prompt=prompt, system_prompt=system_prompt).strip()
        if not answer:
            answer = _local_answer(db, user, question, sources)
        cache_set_json(cache_key, {"answer": answer, "sources": sources, "confidence": confidence}, get_settings().copilot_cache_ttl_seconds)
        cache_hit = False

    _save_message(db, conversation.id, "assistant", answer, confidence=confidence, sources=sources)
    db.commit()
    return {"conversation_id": conversation.id, "answer": answer, "confidence": confidence, "sources": sources, "cache_hit": cache_hit}


def get_history(db: Session, user: User, conversation_id: str) -> dict[str, Any]:
    conversation = db.scalar(
        select(CopilotConversation).where(
            CopilotConversation.id == conversation_id,
            CopilotConversation.user_id == user.id,
            CopilotConversation.institution_id == user.institution_id,
        )
    )
    if conversation is None:
        return {"conversation_id": conversation_id, "messages": []}
    messages = db.scalars(select(CopilotMessage).where(CopilotMessage.conversation_id == conversation_id).order_by(CopilotMessage.created_at.asc())).all()
    return {
        "conversation_id": conversation_id,
        "messages": [
            {
                "role": message.role,
                "content": message.content,
                "confidence": message.confidence,
                "sources": message.sources or [],
                "timestamp": message.created_at,
            }
            for message in messages
        ],
    }
