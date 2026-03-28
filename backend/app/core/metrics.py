from __future__ import annotations

from prometheus_client import Counter, Histogram


HTTP_REQUESTS = Counter(
    "edufeedback_http_requests_total",
    "HTTP requests handled by EduFeedback.",
    ["method", "path", "status_code"],
)
HTTP_LATENCY = Histogram(
    "edufeedback_http_request_duration_seconds",
    "Latency for EduFeedback HTTP requests.",
    ["method", "path"],
)
PIPELINE_JOBS = Counter(
    "edufeedback_pipeline_jobs_total",
    "Pipeline jobs processed by EduFeedback.",
    ["job_type", "status"],
)
INGESTED_FEEDBACK = Counter(
    "edufeedback_feedback_records_total",
    "Feedback rows ingested into the platform.",
    ["source_name"],
)
