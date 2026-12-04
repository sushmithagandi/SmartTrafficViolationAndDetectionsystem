"""Shared API schemas."""
from datetime import datetime, timezone
from typing import Annotated

from pydantic import BaseModel, PlainSerializer


def _serialize_utc(value: datetime) -> str:
    """Return an ISO-8601 UTC string; MySQL DATETIME values are naive UTC."""
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    else:
        value = value.astimezone(timezone.utc)
    return value.isoformat().replace("+00:00", "Z")


UTCDateTime = Annotated[
    datetime,
    PlainSerializer(_serialize_utc, return_type=str, when_used="json"),
]


class Message(BaseModel):
    detail: str


class HealthResponse(BaseModel):
    status: str
    app: str
    environment: str
    database: str
    timestamp: UTCDateTime
