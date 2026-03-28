from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import AliasChoices, BaseModel, ConfigDict, EmailStr, Field


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    email: EmailStr
    role: str
    institution_id: str
    institution: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class RegisterRequest(BaseModel):
    institution_name: str
    admin_name: str = Field(default="New Admin", validation_alias=AliasChoices("admin_name", "name"))
    admin_email: EmailStr = Field(validation_alias=AliasChoices("admin_email", "email"))
    password: str = Field(min_length=8)


class MessageResponse(BaseModel):
    message: str


class KpiCard(BaseModel):
    value: float | str
    change: float = 0.0
    label: str
    status: str


class OverviewResponse(BaseModel):
    feedback_volume: int
    risk_score: int
    kpis: dict[str, KpiCard]
    narrative: str


class SentimentTrendPoint(BaseModel):
    month: str
    positive: float
    negative: float
    neutral: float


class TopicDistributionItem(BaseModel):
    name: str
    value: float
    color: str


class DepartmentHeatmapRow(BaseModel):
    name: str
    q1Growth: float
    emotionalLoad: float
    peerImpact: float
    techAdoption: float
    stability: float


class DepartmentSummaryItem(BaseModel):
    dept: str
    satisfaction: float
    risk: float
    volume: int


class DepartmentTopicVolumeItem(BaseModel):
    dept: str
    curriculum: int
    staff: int
    digital: int
    other: int


class FacultyItem(BaseModel):
    id: str
    name: str
    department: str | None = None
    score: float
    sentiment: float
    empathy: float
    clarity: float
    speed: float
    rigor: float
    innovation: float
    support: float
    complaints: dict[str, int]
    volume: int = 0
    complaintDensity: float = 0.0
    learningScore: float = 0.0
    bestMonth: str = ""
    bestWeekday: str = ""
    bestWindow: str = ""
    narrative: str = ""


class RiskCard(BaseModel):
    id: str
    label: str
    risk: float
    level: str
    color: str
    description: str
    trend: str


class RiskForecastPoint(BaseModel):
    week: str
    satisfaction: float | None = None
    riskScore: float | None = None
    predicted: float | None = None


class FeedbackItem(BaseModel):
    id: str
    student: str | None = None
    faculty: str | None = None
    department: str | None = None
    sentiment: str
    emotion: str
    score: float | None = None
    date: str
    text: str
    topics: list[str]


class FeedbackListResponse(BaseModel):
    items: list[FeedbackItem]
    total: int
    page: int
    page_size: int
    sentiment_options: list[str]
    department_options: list[str]
    word_cloud: list[dict[str, Any]]
    clusters: list[dict[str, Any]]
    stats: dict[str, Any]


class ReviewAnalysisRequest(BaseModel):
    feedback_text: str = Field(min_length=3)
    faculty: str | None = None
    department: str | None = None
    course: str | None = None
    rating: float | None = Field(default=None, ge=1, le=5)
    student_identifier: str | None = None
    submit: bool = False


class ReviewEvidenceItem(BaseModel):
    feedback_id: str
    score: float
    snippet: str
    course: str | None = None
    department: str | None = None
    faculty: str | None = None


class ReviewAnalysisResponse(BaseModel):
    sentiment_label: str
    sentiment_score: float
    emotion_label: str
    emotion_score: float
    topics: list[str]
    estimated_teacher_rating: float
    faculty_baseline_score: float | None = None
    faculty_delta: float
    department_satisfaction: float | None = None
    risk_flag: str
    saved: bool = False
    feedback_id: str | None = None
    updated_overview: dict[str, Any]
    simulation: dict[str, Any] = Field(default_factory=dict)
    narrative: str
    similar_reviews: list[ReviewEvidenceItem] = Field(default_factory=list)


class PipelineStep(BaseModel):
    id: str
    label: str
    status: Literal["complete", "running", "pending", "failed"]
    progress: float


class PipelineStatusResponse(BaseModel):
    dataset_name: str
    row_count: int
    steps: list[PipelineStep]
    validation: list[dict[str, Any]]
    logs: list[dict[str, str]]
    jobs: list[dict[str, Any]]
    stats: dict[str, Any] = Field(default_factory=dict)


class CopilotSource(BaseModel):
    feedback_id: str
    score: float
    snippet: str
    course: str | None = None
    department: str | None = None


class CopilotQueryRequest(BaseModel):
    question: str
    conversation_id: str | None = None
    stream: bool = False


class CopilotAnswer(BaseModel):
    conversation_id: str
    answer: str
    confidence: float
    sources: list[CopilotSource]
    cache_hit: bool = False


class CopilotMessageOut(BaseModel):
    role: str
    content: str
    confidence: float | None = None
    sources: list[dict[str, Any]] = Field(default_factory=list)
    timestamp: datetime


class CopilotHistoryResponse(BaseModel):
    conversation_id: str
    messages: list[CopilotMessageOut]


class ReportRequest(BaseModel):
    modules: list[str] = Field(default_factory=list)
    format: Literal["markdown", "pdf"] = "markdown"


class ReportResponse(BaseModel):
    report_id: str
    status: str
    markdown: str
    pdf_path: str | None = None
    confidence: float


class DatasetVersionOut(BaseModel):
    id: str
    source_name: str
    source_uri: str
    version_hash: str
    record_count: int
    status: str
    fetched_at: datetime


class ErrorEnvelope(BaseModel):
    error: dict[str, Any]
