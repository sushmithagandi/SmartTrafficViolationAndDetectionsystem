"""Camera CRUD schemas."""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class CameraBase(BaseModel):
    camera_name: str = Field(min_length=2, max_length=120)
    location: str | None = Field(default=None, max_length=255)
    video_source: str | None = None
    permitted_direction: str = Field(
        default="left_to_right",
        pattern="^(left_to_right|right_to_left|top_to_bottom|bottom_to_top)$",
    )
    configuration: dict = Field(default_factory=dict)
    status: str = Field(default="active", pattern="^(active|inactive|maintenance)$")


class CameraCreate(CameraBase):
    pass


class CameraUpdate(BaseModel):
    camera_name: str | None = Field(default=None, min_length=2, max_length=120)
    location: str | None = Field(default=None, max_length=255)
    video_source: str | None = None
    permitted_direction: str | None = Field(
        default=None,
        pattern="^(left_to_right|right_to_left|top_to_bottom|bottom_to_top)$",
    )
    configuration: dict | None = None
    status: str | None = Field(default=None, pattern="^(active|inactive|maintenance)$")


class CameraRead(CameraBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
