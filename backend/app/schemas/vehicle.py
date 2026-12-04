"""Vehicle record schemas."""
from __future__ import annotations

from pydantic import BaseModel

from app.schemas.common import UTCDateTime


class VehicleRead(BaseModel):
    id: int
    tracking_id: int
    vehicle_type: str
    registration_number: str
    job_id: int | None = None
    video_name: str | None = None
    camera_name: str | None = None
    snapshot_url: str | None = None
    first_detected_at: UTCDateTime
    last_detected_at: UTCDateTime


class VehicleList(BaseModel):
    items: list[VehicleRead]
    total: int
    limit: int
    offset: int
