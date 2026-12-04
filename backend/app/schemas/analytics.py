"""Analytics and research-comparison schemas."""
from __future__ import annotations

from pydantic import BaseModel, Field

from app.schemas.violation import TypeCount, ViolationRead


class DailyPoint(BaseModel):
    date: str
    violations: int
    vehicles: int


class TrendPoint(BaseModel):
    date: str
    violation_type: str
    count: int


class VerificationJob(BaseModel):
    job_id: int
    video_name: str
    single_frame_triggers: int
    multi_frame_events: int
    suppressed_triggers: int
    by_rule: dict = Field(default_factory=dict)


class VerificationComparison(BaseModel):
    jobs: list[VerificationJob]
    totals: dict = Field(default_factory=dict)


class AnalyticsDashboard(BaseModel):
    vehicles: int
    violations: int
    pending: int
    today: int
    cameras: int
    completed_jobs: int
    processing_jobs: int
    by_type: list[TypeCount]
    by_status: list[dict]
    recent_violations: list[ViolationRead]
