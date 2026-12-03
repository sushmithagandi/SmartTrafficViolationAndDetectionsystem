"""Confirmed/potential violation events and their evidence references."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import JSON, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Violation(Base):
    __tablename__ = "violations"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    vehicle_id: Mapped[int] = mapped_column(
        ForeignKey("vehicles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    camera_id: Mapped[int] = mapped_column(
        ForeignKey("cameras.id", ondelete="CASCADE"), nullable=False, index=True
    )
    violation_type: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    confidence_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    event_timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False, index=True
    )
    video_timestamp: Mapped[str | None] = mapped_column(String(40), nullable=True)
    evidence_image: Mapped[str | None] = mapped_column(Text, nullable=True)
    plate_image: Mapped[str | None] = mapped_column(Text, nullable=True)
    video_clip: Mapped[str | None] = mapped_column(Text, nullable=True)
    evidence_sha256: Mapped[str | None] = mapped_column(String(64), nullable=True)
    ocr_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    verification_status: Mapped[str] = mapped_column(
        String(30), default="pending", nullable=False, index=True
    )
    review_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    observation_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    metadata_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )

    vehicle: Mapped["Vehicle"] = relationship(back_populates="violations")  # noqa: F821
    camera: Mapped["Camera"] = relationship(back_populates="violations")  # noqa: F821
    reviews: Mapped[list["ReviewHistory"]] = relationship(  # noqa: F821
        back_populates="violation", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return (
            f"<Violation id={self.id} type={self.violation_type!r} "
            f"status={self.verification_status!r}>"
        )
