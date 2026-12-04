"""Video job and pipeline statistics schemas."""
from __future__ import annotations

from pydantic import BaseModel

from app.schemas.common import UTCDateTime


class JobRead(BaseModel):
    id: int
    video_name: str
    status: str
    progress: float
    total_frames: int
    processed_frames: int
    error_message: str | None = None
    camera_id: int | None = None
    camera_name: str | None = None
    created_at: UTCDateTime
    completed_at: UTCDateTime | None = None
    has_source: bool = False
    has_output: bool = False
    stats: dict | None = None


class JobList(BaseModel):
    items: list[JobRead]
    total: int
    limit: int
    offset: int


class VehicleTypeCount(BaseModel):
    vehicle_type: str
    count: int


class PipelineStats(BaseModel):
    total_jobs: int
    queued: int
    processing: int
    completed: int
    failed: int
    cameras: int
    vehicles: int
    detections: int
    violations: int
    frames_processed: int
    vehicle_types: list[VehicleTypeCount]
    latest_job: JobRead | None = None
