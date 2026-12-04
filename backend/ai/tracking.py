"""Tracking data structures and per-track aggregation.

ByteTrack itself is supplied by Ultralytics (``tracker="bytetrack.yaml"``).
This module converts raw detections into a stable per-video summary that is
persisted in the ``vehicles`` table and reused by later verification phases.
"""
from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, timezone


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


@dataclass(frozen=True)
class TrackedObject:
    """One detection in one frame, with an optional persistent track ID."""

    track_id: int | None
    class_id: int
    label: str
    confidence: float
    bbox: tuple[float, float, float, float]

    @property
    def width(self) -> float:
        return max(0.0, self.bbox[2] - self.bbox[0])

    @property
    def height(self) -> float:
        return max(0.0, self.bbox[3] - self.bbox[1])

    @property
    def area(self) -> float:
        return self.width * self.height


@dataclass
class TrackState:
    """Accumulated observations for a single track ID."""

    track_id: int
    label_votes: Counter = field(default_factory=Counter)
    confidence_sum: dict[str, float] = field(default_factory=dict)
    observations: int = 0
    first_frame: int = 0
    last_frame: int = 0
    first_seen: datetime = field(default_factory=utcnow)
    last_seen: datetime = field(default_factory=utcnow)
    best_confidence: float = 0.0
    best_frame: int = 0
    best_bbox: tuple[float, float, float, float] = (0.0, 0.0, 0.0, 0.0)

    @property
    def label(self) -> str:
        if not self.label_votes:
            return "unknown"
        # Prefer the most frequent class; break ties with accumulated confidence.
        return max(
            self.label_votes,
            key=lambda name: (self.label_votes[name], self.confidence_sum.get(name, 0.0)),
        )

    @property
    def mean_confidence(self) -> float:
        if self.observations == 0:
            return 0.0
        return sum(self.confidence_sum.values()) / self.observations


@dataclass(frozen=True)
class TrackSummary:
    """Final, persisted representation of one track."""

    track_id: int
    label: str
    observations: int
    first_frame: int
    last_frame: int
    first_seen: datetime
    last_seen: datetime
    best_confidence: float
    best_frame: int
    best_bbox: tuple[float, float, float, float]
    mean_confidence: float


class TrackRegistry:
    """Accumulate observations keyed by ByteTrack ID.

    Detections without an ID (first frames before confirmation, or a failed
    association) are counted in frame statistics by the caller but are not
    turned into vehicles, so the system never invents an identity.
    """

    def __init__(self) -> None:
        self._tracks: dict[int, TrackState] = {}
        self._ignored_without_id = 0

    def reset(self) -> None:
        self._tracks.clear()
        self._ignored_without_id = 0

    @property
    def ignored_without_id(self) -> int:
        return self._ignored_without_id

    @property
    def track_count(self) -> int:
        return len(self._tracks)

    def update(
        self,
        detections: list[TrackedObject],
        frame_number: int,
        seen_at: datetime | None = None,
    ) -> None:
        """Record every identified detection for this frame."""
        now = seen_at or utcnow()
        for detection in detections:
            if detection.track_id is None:
                self._ignored_without_id += 1
                continue

            state = self._tracks.get(detection.track_id)
            if state is None:
                state = TrackState(
                    track_id=detection.track_id,
                    first_frame=frame_number,
                    first_seen=now,
                )
                self._tracks[detection.track_id] = state

            state.observations += 1
            state.last_frame = max(state.last_frame, frame_number)
            state.last_seen = now
            state.label_votes[detection.label] += 1
            state.confidence_sum[detection.label] = (
                state.confidence_sum.get(detection.label, 0.0) + detection.confidence
            )

            if detection.confidence >= state.best_confidence:
                state.best_confidence = detection.confidence
                state.best_frame = frame_number
                state.best_bbox = detection.bbox

    def summaries(self) -> list[TrackSummary]:
        result = [
            TrackSummary(
                track_id=state.track_id,
                label=state.label,
                observations=state.observations,
                first_frame=state.first_frame,
                last_frame=state.last_frame,
                first_seen=state.first_seen,
                last_seen=state.last_seen,
                best_confidence=state.best_confidence,
                best_frame=state.best_frame,
                best_bbox=state.best_bbox,
                mean_confidence=state.mean_confidence,
            )
            for state in self._tracks.values()
        ]
        result.sort(key=lambda item: item.track_id)
        return result
