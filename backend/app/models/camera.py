"""Camera configurations (live CCTV or uploaded video sources)."""
from __future__ import annotations

from sqlalchemy import JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Camera(Base):
    __tablename__ = "cameras"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    camera_name: Mapped[str] = mapped_column(String(120), nullable=False)
    location: Mapped[str | None] = mapped_column(String(255), nullable=True)
    video_source: Mapped[str | None] = mapped_column(Text, nullable=True)
    permitted_direction: Mapped[str] = mapped_column(String(40), default="left_to_right", nullable=False)
    configuration: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), default="active", nullable=False, index=True
    )

    violations: Mapped[list["Violation"]] = relationship(  # noqa: F821
        back_populates="camera", cascade="all, delete-orphan"
    )
    detection_logs: Mapped[list["DetectionLog"]] = relationship(  # noqa: F821
        back_populates="camera", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<Camera id={self.id} name={self.camera_name!r}>"
