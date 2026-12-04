"""Vehicles observed by tracking IDs."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Vehicle(Base):
    __tablename__ = "vehicles"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    tracking_id: Mapped[int] = mapped_column(nullable=False, index=True)
    vehicle_type: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    registration_number: Mapped[str] = mapped_column(
        String(20), default="Unrecognized", nullable=False, index=True
    )
    job_id: Mapped[int | None] = mapped_column(
        ForeignKey("processing_jobs.id", ondelete="CASCADE"), nullable=True, index=True
    )
    snapshot_path: Mapped[str | None] = mapped_column(String(512), nullable=True)
    first_detected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    last_detected_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    violations: Mapped[list["Violation"]] = relationship(  # noqa: F821
        back_populates="vehicle", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<Vehicle id={self.id} track={self.tracking_id} type={self.vehicle_type!r}>"
