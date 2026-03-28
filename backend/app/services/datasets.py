from __future__ import annotations

import hashlib
import io
import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from zipfile import ZipFile

import pandas as pd
import requests
from bs4 import BeautifulSoup

from app.core.config import Settings, get_settings


logger = logging.getLogger(__name__)

COURSES_DEPARTMENTS = [
    "Computer Science",
    "Neural Engineering",
    "Quantum Physics",
    "Applied Ethics",
    "Bio-Informatics",
]
FACULTY_BY_DEPARTMENT = {
    "Computer Science": "Dr. Elena Vance",
    "Neural Engineering": "Prof. Marcus Thorne",
    "Quantum Physics": "Dr. Sarah Kostic",
    "Applied Ethics": "Prof. Julian Chen",
    "Bio-Informatics": "Dr. Aisha Khan",
}
SEMESTERS = ["Sem-1", "Sem-2", "Sem-3", "Sem-4", "Final Year"]


@dataclass
class DatasetBundle:
    source_name: str
    source_uri: str
    frame: pd.DataFrame
    metadata: dict[str, Any]

    @property
    def version_hash(self) -> str:
        sample_text = "|".join(self.frame["feedback_text"].astype(str).head(50).tolist()) if "feedback_text" in self.frame else ""
        signature = f"{self.source_name}|{self.source_uri}|{len(self.frame)}|{sample_text}"
        return hashlib.sha256(signature.encode("utf-8")).hexdigest()


class DatasetRegistry:
    coursera_reviews_url = "https://raw.githubusercontent.com/sharmaroshan/Coursera-Reviews-Analysis/master/reviews_by_course.csv"
    uci_student_zip_url = "https://archive.ics.uci.edu/ml/machine-learning-databases/00320/student.zip"
    mooc_reviews_url = "https://raw.githubusercontent.com/alisongh/MADS-Reviews/main/README.md"

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()
        self.datasets_dir = Path(self.settings.datasets_dir)
        self.datasets_dir.mkdir(parents=True, exist_ok=True)

    def _download(self, url: str, filename: str) -> bytes:
        target = self.datasets_dir / filename
        if target.exists():
            return target.read_bytes()

        response = requests.get(url, timeout=60)
        response.raise_for_status()
        target.write_bytes(response.content)
        return response.content

    @staticmethod
    def _stable_choice(seed: str, options: list[str]) -> str:
        index = int(hashlib.sha256(seed.encode("utf-8")).hexdigest(), 16) % len(options)
        return options[index]

    @staticmethod
    def _series_or_default(frame: pd.DataFrame, column: str, default: Any) -> pd.Series:
        if column in frame:
            return frame[column]
        return pd.Series([default] * len(frame), index=frame.index)

    @staticmethod
    def _normalize_semester(value: Any) -> str | None:
        if pd.isna(value):
            return None
        text = str(value).strip()
        if not text:
            return None
        if text.isdigit():
            return f"Sem-{text}"
        lowered = text.lower()
        if lowered.startswith("sem"):
            return text.replace("semester", "Sem").replace("SEM", "Sem")
        return text

    def _decorate_feedback_frame(self, frame: pd.DataFrame, source_name: str) -> pd.DataFrame:
        work = frame.copy()
        if "feedback_text" not in work:
            raise ValueError(f"{source_name} dataset missing feedback_text column.")

        work["feedback_text"] = work["feedback_text"].astype(str).str.replace(r"\s+", " ", regex=True).str.strip()
        work = work[work["feedback_text"].str.len() >= 12].copy()
        work = work.drop_duplicates(subset=["feedback_text", *[column for column in ("faculty", "course") if column in work]], keep="first")
        work = work.reset_index(drop=True)

        work["course"] = self._series_or_default(work, "course", source_name).fillna(source_name).astype(str).str.strip().replace("", source_name)
        work["rating"] = pd.to_numeric(self._series_or_default(work, "rating", None), errors="coerce").clip(lower=1, upper=5)

        provided_department = self._series_or_default(work, "department", None).replace("", pd.NA)
        derived_department = work["course"].astype(str).apply(lambda value: self._stable_choice(value, COURSES_DEPARTMENTS))
        work["department"] = provided_department.fillna(derived_department)

        provided_faculty = self._series_or_default(work, "faculty", None).replace("", pd.NA)
        derived_faculty = work["department"].map(FACULTY_BY_DEPARTMENT)
        fallback_faculty = work["department"].astype(str).apply(
            lambda value: self._stable_choice(f"{value}-faculty", list(FACULTY_BY_DEPARTMENT.values()))
        )
        work["faculty"] = provided_faculty.fillna(derived_faculty).fillna(fallback_faculty)

        provided_semester = self._series_or_default(work, "semester", None).apply(self._normalize_semester)
        derived_semester = work["course"].astype(str).apply(lambda value: self._stable_choice(value + "-sem", SEMESTERS))
        work["semester"] = provided_semester.fillna(derived_semester)

        provided_student = self._series_or_default(work, "student_identifier", None).replace("", pd.NA)
        work["student_identifier"] = provided_student.fillna(pd.Series([f"STU-{1000 + idx}" for idx in range(len(work))], index=work.index))

        work["source_record_id"] = self._series_or_default(work, "source_record_id", None).fillna(pd.Series(work.index.astype(str), index=work.index))
        created_at = pd.to_datetime(self._series_or_default(work, "source_created_at", None), errors="coerce", utc=True)
        fallback_created_at = pd.Series(
            pd.Timestamp.now(tz="UTC") - pd.to_timedelta((work.index % 360), unit="D"),
            index=work.index,
        )
        work["source_created_at"] = created_at.fillna(fallback_created_at)
        return work

    def load_coursera_reviews(self) -> DatasetBundle:
        raw = self._download(self.coursera_reviews_url, "coursera_reviews_by_course.csv")
        frame = pd.read_csv(io.BytesIO(raw))
        frame = frame.rename(columns={"Review": "feedback_text", "Label": "rating", "CourseId": "course"})
        frame["source_record_id"] = frame.index.astype(str)
        if self.settings.bootstrap_max_feedback_rows:
            frame = frame.head(self.settings.bootstrap_max_feedback_rows)
        frame = self._decorate_feedback_frame(frame[["feedback_text", "rating", "course", "source_record_id"]], "coursera_reviews")
        return DatasetBundle(
            source_name="coursera_reviews",
            source_uri=self.coursera_reviews_url,
            frame=frame,
            metadata={"description": "Coursera course review corpus", "records": len(frame)},
        )

    @staticmethod
    def _infer_mooc_rating(text: str) -> float:
        lower = text.lower()
        if any(token in lower for token in ("favorite", "great", "fantastic", "excellent", "love this course")):
            return 4.6
        if any(token in lower for token in ("disaster", "awful", "unbearable", "disappointed", "terrible")):
            return 1.8
        if any(token in lower for token in ("time-consuming", "heavy workload", "difficult", "frustrating")):
            return 2.6
        return 3.6

    def load_mooc_reviews(self) -> DatasetBundle:
        raw = self._download(self.mooc_reviews_url, "mads_mooc_reviews.html")
        decoded = raw.decode("utf-8", errors="ignore")
        soup = BeautifulSoup(decoded, "lxml")

        records: list[dict[str, Any]] = []
        for heading in soup.find_all(["h2", "h3", "h4"]):
            title = heading.get_text(" ", strip=True)
            if not title.startswith("SIADS"):
                continue

            for sibling in heading.next_siblings:
                name = getattr(sibling, "name", None)
                if name in {"h2", "h3", "h4"}:
                    break
                if not hasattr(sibling, "get_text"):
                    continue
                text = sibling.get_text(" ", strip=True)
                if len(text) < 120:
                    continue
                records.append(
                    {
                        "feedback_text": text,
                        "rating": self._infer_mooc_rating(text),
                        "course": title,
                        "source_record_id": f"{title}-{len(records)}",
                    }
                )

        if not records:
            current_title: str | None = None
            buffer: list[str] = []
            for line in decoded.splitlines():
                stripped = line.strip()
                if stripped.startswith("### SIADS"):
                    if current_title and buffer:
                        text = " ".join(buffer).strip()
                        if len(text) >= 120:
                            records.append(
                                {
                                    "feedback_text": text,
                                    "rating": self._infer_mooc_rating(text),
                                    "course": current_title,
                                    "source_record_id": f"{current_title}-{len(records)}",
                                }
                            )
                    current_title = stripped.replace("###", "").strip()
                    buffer = []
                    continue
                if current_title and stripped and not stripped.startswith("*"):
                    buffer.append(stripped)
            if current_title and buffer:
                text = " ".join(buffer).strip()
                if len(text) >= 120:
                    records.append(
                        {
                            "feedback_text": text,
                            "rating": self._infer_mooc_rating(text),
                            "course": current_title,
                            "source_record_id": f"{current_title}-{len(records)}",
                        }
                    )

        frame = pd.DataFrame.from_records(records)
        if frame.empty:
            raise ValueError("MOOC review source returned no parseable records.")
        if self.settings.bootstrap_max_feedback_rows:
            frame = frame.head(max(250, self.settings.bootstrap_max_feedback_rows // 2))
        frame = self._decorate_feedback_frame(frame, "mooc_reviews")
        return DatasetBundle(
            source_name="mooc_reviews",
            source_uri=self.mooc_reviews_url,
            frame=frame,
            metadata={"description": "University MOOC course review corpus", "records": len(frame)},
        )

    def load_student_performance(self) -> pd.DataFrame:
        raw = self._download(self.uci_student_zip_url, "uci_student_performance.zip")
        with ZipFile(io.BytesIO(raw)) as zf:
            mat = pd.read_csv(zf.open("student-mat.csv"), sep=";")
            por = pd.read_csv(zf.open("student-por.csv"), sep=";")
        mat["dataset"] = "student-mat"
        por["dataset"] = "student-por"
        combined = pd.concat([mat, por], ignore_index=True)
        return combined

    def load_local_feedback_zip(self) -> DatasetBundle | None:
        if not self.settings.local_feedback_zip:
            return None

        zip_path = Path(self.settings.local_feedback_zip)
        if not zip_path.exists():
            logger.warning("Local feedback ZIP was configured but not found: %s", zip_path)
            return None

        with ZipFile(zip_path) as archive:
            names = set(archive.namelist())
            if "feedback.csv" not in names:
                raise ValueError("Local feedback ZIP must include feedback.csv.")

            feedback = pd.read_csv(archive.open("feedback.csv"))
            faculty = pd.read_csv(archive.open("faculty.csv")) if "faculty.csv" in names else pd.DataFrame()
            courses = pd.read_csv(archive.open("courses.csv")) if "courses.csv" in names else pd.DataFrame()
            students = pd.read_csv(archive.open("students.csv")) if "students.csv" in names else pd.DataFrame()

        for frame in (feedback, faculty, courses, students):
            for column in frame.columns:
                if column.endswith("_id"):
                    frame[column] = frame[column].astype(str).str.strip()

        def merged_series(frame: pd.DataFrame, column: str, default: Any = None) -> pd.Series:
            if column in frame:
                return frame[column]
            return pd.Series([default] * len(frame), index=frame.index)

        merged = feedback.copy()
        if not faculty.empty:
            merged = merged.merge(
                faculty.rename(
                    columns={
                        "faculty_name": "faculty",
                        "department": "faculty_department",
                    }
                ),
                on="faculty_id",
                how="left",
            )
        if not courses.empty:
            merged = merged.merge(
                courses.rename(
                    columns={
                        "course_name": "course",
                        "department": "course_department",
                    }
                ),
                on="course_id",
                how="left",
            )
        if not students.empty:
            merged = merged.merge(
                students.rename(
                    columns={
                        "department": "student_department",
                        "semester": "student_semester",
                        "student_id": "student_identifier",
                    }
                ),
                left_on="student_id",
                right_on="student_identifier",
                how="left",
            )

        normalized = pd.DataFrame(
            {
                "feedback_text": merged["feedback_text"],
                "rating": merged_series(merged, "rating"),
                "course": merged_series(merged, "course").fillna(merged_series(merged, "course_id", "Institutional Feedback")),
                "department": merged_series(merged, "course_department")
                .fillna(merged_series(merged, "faculty_department"))
                .fillna(merged_series(merged, "student_department")),
                "faculty": merged_series(merged, "faculty"),
                "semester": merged_series(merged, "student_semester"),
                "student_identifier": merged_series(merged, "student_identifier").fillna(merged_series(merged, "student_id")),
                "source_record_id": merged_series(merged, "feedback_id").fillna(pd.Series(merged.index.astype(str), index=merged.index)),
                "source_created_at": merged_series(merged, "timestamp"),
            }
        )
        decorated = self._decorate_feedback_frame(normalized, "edu_feedback_dataset")
        return DatasetBundle(
            source_name="edu_feedback_dataset",
            source_uri=str(zip_path),
            frame=decorated,
            metadata={"description": "Local institutional education feedback dataset", "records": len(decorated)},
        )

    def load_public_feedback_sources(self) -> list[DatasetBundle]:
        bundles: list[DatasetBundle] = []
        local_bundle = self.load_local_feedback_zip()
        if local_bundle is not None:
            bundles.append(local_bundle)
        bundles.extend([self.load_coursera_reviews(), self.load_mooc_reviews()])
        return bundles

    def load_reddit_feedback(self) -> DatasetBundle | None:
        if not (self.settings.reddit_client_id and self.settings.reddit_client_secret):
            return None

        import praw

        reddit = praw.Reddit(
            client_id=self.settings.reddit_client_id,
            client_secret=self.settings.reddit_client_secret,
            user_agent=self.settings.reddit_user_agent,
        )
        subreddit = reddit.subreddit(self.settings.reddit_subreddit)
        rows: list[dict[str, Any]] = []
        for submission in subreddit.new(limit=40):
            text = f"{submission.title}\n{submission.selftext or ''}".strip()
            if len(text) < 60:
                continue
            rows.append(
                {
                    "feedback_text": text,
                    "rating": None,
                    "course": submission.subreddit.display_name,
                    "source_record_id": submission.id,
                    "source_created_at": pd.Timestamp(submission.created_utc, unit="s", tz="UTC"),
                }
            )
        if not rows:
            return None
        frame = self._decorate_feedback_frame(pd.DataFrame(rows), "reddit_feedback")
        return DatasetBundle(
            source_name="reddit_feedback",
            source_uri=f"reddit://{self.settings.reddit_subreddit}",
            frame=frame,
            metadata={"description": "Live Reddit education feedback", "records": len(frame)},
        )

    def load_google_sheets_feedback(self) -> DatasetBundle | None:
        if not (self.settings.google_sheet_id and self.settings.google_service_account_file):
            return None

        import gspread

        service_file = Path(self.settings.google_service_account_file)
        if not service_file.exists():
            logger.warning("Google Sheets feedback skipped because service account file was not found: %s", service_file)
            return None

        client = gspread.service_account(filename=service_file)
        worksheet = client.open_by_key(self.settings.google_sheet_id).worksheet(self.settings.google_sheets_worksheet)
        records = worksheet.get_all_records()
        if not records:
            return None

        frame = pd.DataFrame(records)
        lowered = {column.lower(): column for column in frame.columns}
        text_col = lowered.get("feedback_text") or lowered.get("feedback") or lowered.get("text")
        rating_col = lowered.get("rating")
        course_col = lowered.get("course") or lowered.get("department")
        if text_col is None:
            raise ValueError("Google Sheet must include a feedback_text column.")

        normalized = pd.DataFrame(
            {
                "feedback_text": frame[text_col],
                "rating": frame[rating_col] if rating_col else None,
                "course": frame[course_col] if course_col else "Google Sheet Live Feed",
                "department": frame[lowered["department"]] if "department" in lowered else None,
                "faculty": frame[lowered["faculty"]] if "faculty" in lowered else None,
                "semester": frame[lowered["semester"]] if "semester" in lowered else None,
                "student_identifier": frame[lowered["student_id"]] if "student_id" in lowered else None,
                "source_created_at": frame[lowered["timestamp"]] if "timestamp" in lowered else None,
                "source_record_id": [f"sheet-{idx}" for idx in range(len(frame))],
            }
        )
        normalized = self._decorate_feedback_frame(normalized, "google_sheets")
        return DatasetBundle(
            source_name="google_sheets",
            source_uri=f"gsheet://{self.settings.google_sheet_id}",
            frame=normalized,
            metadata={"description": "Live Google Sheets feedback feed", "records": len(normalized)},
        )
