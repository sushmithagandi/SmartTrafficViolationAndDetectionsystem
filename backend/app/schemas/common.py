"""Shared API schemas."""
from datetime import datetime

from pydantic import BaseModel


class Message(BaseModel):
    detail: str


class HealthResponse(BaseModel):
    status: str
    app: str
    environment: str
    database: str
    timestamp: datetime
