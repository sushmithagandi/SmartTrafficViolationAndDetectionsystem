"""Violation review and evidence schemas."""
from __future__ import annotations

from pydantic import BaseModel, Field, model_validator

from app.schemas.common import UTCDateTime


class ViolationRead(BaseModel):
    id: int
    violation_type: str
    confidence_score: float
    event_timestamp: UTCDateTime
    video_timestamp: str | None = None
    verification_status: str
    observation_count: int
    camera_id: int
    camera_name: str | None = None
    vehicle_id: int
    tracking_id: int | None = None
    vehicle_type: str | None = None
    registration_number: str | None = None
    job_id: int | None = None
    video_name: str | None = None
    evidence_url: str | None = None
    evidence_sha256: str | None = None
    review_notes: str | None = None
    metadata: dict | None = None
    created_at: UTCDateTime


class ViolationList(BaseModel):
    items: list[ViolationRead]
    total: int
    limit: int
    offset: int


class ReviewRead(BaseModel):
    id: int
    previous_status: str
    new_status: str
    comments: str | None = None
    reviewed_at: UTCDateTime
    reviewer_name: str | None = None
    reviewer_role: str | None = None


class ViolationDetail(ViolationRead):
    snapshot_url: str | None = None
    reviews: list[ReviewRead] = Field(default_factory=list)


class ReviewCreate(BaseModel):
    status: str = Field(pattern="^(pending|verified|rejected)$")
    comments: str | None = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def require_rejection_comment(self):
        if self.status == "rejected" and not (self.comments or "").strip():
            raise ValueError("A comment is required when rejecting a violation")
        return self


class StatusCount(BaseModel):
    status: str
    count: int


class TypeCount(BaseModel):
    violation_type: str
    count: int


class ViolationSummary(BaseModel):
    total: int
    pending: int
    verified: int
    rejected: int
    today: int
    by_type: list[TypeCount]
    by_status: list[StatusCount]
