"""Multi-frame intelligent verification for traffic violations.

The engine receives the same per-frame detections that the tracker already
produced.  Nothing here fabricates an object: a rule can only fire when real
detections satisfy it on real frames.

Implemented rules
-----------------
``triple_riding``
    A motorcycle carrying three or more associated riders.
``wrong_side``
    A vehicle whose smoothed displacement is opposed to the camera's permitted
    direction (opt-in per camera).
``red_light``
    A vehicle crossing a configured stop line while the configured signal ROI
    is red (opt-in per camera).

Every rule requires temporal support (``min_observations``).  The engine also
counts single-frame triggers, which is the baseline used by the Phase 5
comparison.  A single-frame trigger is *not* persisted as a violation; only
the temporally verified event is.

Camera configuration (``cameras.configuration``)::

    {
      "violation_rules": {
        "triple_riding": {"enabled": true, "min_riders": 3, "min_observations": 3},
        "wrong_side": {
          "enabled": true, "min_displacement_px": 40, "min_observations": 5,
          "window": 12
        },
        "red_light": {
          "enabled": true,
          "min_observations": 2,
          "stop_line": [[0.1, 0.7], [0.9, 0.7]],
          "signal_roi": [0.4, 0.05, 0.2, 0.2],
          "red_ratio_threshold": 0.12
        }
      }
    }

Geometry coordinates are normalised (0..1) so a configuration survives a
change of video resolution.  The stop line is two points; the signal ROI is
``[x, y, width, height]``.
"""
from __future__ import annotations

from collections import Counter, deque
from dataclasses import dataclass, field
from datetime import datetime

from ai.tracking import TrackedObject

VEHICLE_LABELS = {"bicycle", "car", "motorcycle", "bus", "truck"}
DEFAULT_TRIPLE_RIDERS = 3
DEFAULT_MIN_OBSERVATIONS = 3


@dataclass(frozen=True)
class ViolationEvent:
    """A temporally verified event ready to be persisted."""

    violation_type: str
    track_id: int
    confidence: float
    frame_number: int
    first_frame: int
    last_frame: int
    observations: int
    first_seen: datetime
    last_seen: datetime
    bbox: tuple[float, float, float, float]
    related_track_ids: tuple[int, ...] = ()
    metadata: dict = field(default_factory=dict)

    def as_metadata(self) -> dict:
        payload = dict(self.metadata)
        payload.update(
            {
                "rule": self.violation_type,
                "track_id": self.track_id,
                "first_frame": self.first_frame,
                "last_frame": self.last_frame,
                "observations": self.observations,
                "related_track_ids": list(self.related_track_ids),
            }
        )
        return payload


def _bbox_center(bbox: tuple[float, float, float, float]) -> tuple[float, float]:
    return ((bbox[0] + bbox[2]) / 2.0, (bbox[1] + bbox[3]) / 2.0)


def _intersection_area(a: tuple[float, float, float, float], b: tuple[float, float, float, float]) -> float:
    width = min(a[2], b[2]) - max(a[0], b[0])
    height = min(a[3], b[3]) - max(a[1], b[1])
    if width <= 0 or height <= 0:
        return 0.0
    return width * height


def _iou(a: tuple[float, float, float, float], b: tuple[float, float, float, float]) -> float:
    inter = _intersection_area(a, b)
    if inter <= 0:
        return 0.0
    area_a = max(0.0, a[2] - a[0]) * max(0.0, a[3] - a[1])
    area_b = max(0.0, b[2] - b[0]) * max(0.0, b[3] - b[1])
    union = area_a + area_b - inter
    return inter / union if union > 0 else 0.0


def _expand_bbox(
    bbox: tuple[float, float, float, float],
    horizontal: float,
    upward: float,
    downward: float,
) -> tuple[float, float, float, float]:
    x1, y1, x2, y2 = bbox
    width = max(1.0, x2 - x1)
    height = max(1.0, y2 - y1)
    return (
        x1 - width * horizontal,
        y1 - height * upward,
        x2 + width * horizontal,
        y2 + height * downward,
    )


def _line_side(
    point: tuple[float, float],
    line_start: tuple[float, float],
    line_end: tuple[float, float],
) -> float:
    """Signed distance-like value: positive on one side, negative on the other."""
    px, py = point
    x1, y1 = line_start
    x2, y2 = line_end
    return (x2 - x1) * (py - y1) - (y2 - y1) * (px - x1)


def _normalised_points(
    points,
    width: int,
    height: int,
) -> tuple[tuple[float, float], tuple[float, float]] | None:
    try:
        (ax, ay), (bx, by) = points
        start = (float(ax) * width, float(ay) * height)
        end = (float(bx) * width, float(by) * height)
    except (TypeError, ValueError):
        return None
    if start == end:
        return None
    return start, end


def _detect_signal_red(frame, roi_norm, threshold: float) -> bool | None:
    """Sample the configured signal ROI and decide whether it is red.

    Returns ``None`` when the ROI is invalid or OpenCV/the frame is
    unavailable.  A decision is only made from real pixels.
    """
    if frame is None or roi_norm is None:
        return None
    try:
        import cv2
        import numpy as np
    except Exception:  # pragma: no cover - OpenCV is a hard dependency in production
        return None

    height, width = frame.shape[:2]
    try:
        x, y, w, h = (float(value) for value in roi_norm)
    except (TypeError, ValueError):
        return None
    x1 = max(0, min(width - 1, int(x * width)))
    y1 = max(0, min(height - 1, int(y * height)))
    x2 = max(x1 + 1, min(width, int((x + w) * width)))
    y2 = max(y1 + 1, min(height, int((y + h) * height)))
    region = frame[y1:y2, x1:x2]
    if region.size == 0:
        return None

    hsv = cv2.cvtColor(region, cv2.COLOR_BGR2HSV)
    red_low = cv2.inRange(hsv, np.array([0, 120, 70]), np.array([10, 255, 255]))
    red_high = cv2.inRange(hsv, np.array([170, 120, 70]), np.array([180, 255, 255]))
    green = cv2.inRange(hsv, np.array([35, 80, 60]), np.array([90, 255, 255]))
    total = float(region.shape[0] * region.shape[1])
    red_ratio = float(cv2.countNonZero(red_low) + cv2.countNonZero(red_high)) / total
    green_ratio = float(cv2.countNonZero(green)) / total
    return red_ratio >= threshold and red_ratio > green_ratio


@dataclass
class _TrackHistory:
    track_id: int
    label: str
    first_frame: int
    last_frame: int
    first_seen: datetime
    last_seen: datetime
    observations: int = 0
    confidence_sum: float = 0.0
    last_bbox: tuple[float, float, float, float] = (0.0, 0.0, 0.0, 0.0)
    points: deque = field(default_factory=lambda: deque(maxlen=40))

    @property
    def mean_confidence(self) -> float:
        return self.confidence_sum / self.observations if self.observations else 0.0


class MultiFrameVerifier:
    """Streaming, bounded-memory verification engine.

    Parameters
    ----------
    frame_width, frame_height:
        Source dimensions used to convert normalised configuration to pixels.
    permitted_direction:
        Camera direction used by ``wrong_side``.
    configuration:
        Camera JSON configuration (see module docstring).
    """

    def __init__(
        self,
        frame_width: int,
        frame_height: int,
        permitted_direction: str = "left_to_right",
        configuration: dict | None = None,
    ) -> None:
        self.width = max(1, int(frame_width))
        self.height = max(1, int(frame_height))
        self.permitted_direction = permitted_direction or "left_to_right"
        self.configuration = configuration or {}

        rules = self.configuration.get("violation_rules") or {}
        self.triple_config = rules.get("triple_riding") or {}
        self.wrong_config = rules.get("wrong_side") or {}
        self.red_config = rules.get("red_light") or {}

        self.triple_enabled = bool(self.triple_config.get("enabled", True))
        self.wrong_enabled = bool(self.wrong_config.get("enabled", False))
        self.red_enabled = bool(self.red_config.get("enabled", False))

        self.min_riders = max(3, int(self.triple_config.get("min_riders", DEFAULT_TRIPLE_RIDERS)))
        self.triple_min_obs = max(
            1, int(self.triple_config.get("min_observations", DEFAULT_MIN_OBSERVATIONS))
        )
        self.wrong_min_obs = max(1, int(self.wrong_config.get("min_observations", 5)))
        self.wrong_min_displacement = float(
            self.wrong_config.get("min_displacement_px", max(24.0, self.width * 0.04))
        )
        self.wrong_window = max(2, int(self.wrong_config.get("window", 12)))
        self.red_min_obs = max(1, int(self.red_config.get("min_observations", 2)))
        self.red_threshold = float(self.red_config.get("red_ratio_threshold", 0.12))
        self.stop_line = _normalised_points(
            self.red_config.get("stop_line"), self.width, self.height
        )
        self.signal_roi = self.red_config.get("signal_roi")

        self._tracks: dict[int, _TrackHistory] = {}
        self._emitted: set[tuple[str, int]] = set()
        self._triple_support: Counter[int] = Counter()
        self._triple_riders: dict[int, set[int]] = {}
        self._wrong_support: Counter[int] = Counter()
        self._line_side: dict[int, float] = {}
        self._red_history: deque = deque(maxlen=8)
        self._red_seen_frames = 0

        # Phase 5 baseline: frame-level triggers, before verification.
        self.single_frame_triggers: Counter[str] = Counter()
        self.single_frame_tracks: dict[str, set[int]] = {
            "triple_riding": set(),
            "wrong_side": set(),
            "red_light": set(),
        }
        self.suppressed_triggers: Counter[str] = Counter()

    # ------------------------------------------------------------------ public
    def update(
        self,
        detections: list[TrackedObject],
        frame_number: int,
        seen_at: datetime,
        frame_bgr=None,
    ) -> list[ViolationEvent]:
        """Consume one frame of detections and return newly verified events."""
        events: list[ViolationEvent] = []

        for detection in detections:
            if detection.track_id is None:
                continue
            state = self._tracks.get(detection.track_id)
            if state is None:
                state = _TrackHistory(
                    track_id=detection.track_id,
                    label=detection.label,
                    first_frame=frame_number,
                    last_frame=frame_number,
                    first_seen=seen_at,
                    last_seen=seen_at,
                )
                self._tracks[detection.track_id] = state
            state.label = detection.label
            state.last_frame = frame_number
            state.last_seen = seen_at
            state.observations += 1
            state.confidence_sum += detection.confidence
            state.last_bbox = detection.bbox
            center = _bbox_center(detection.bbox)
            state.points.append((frame_number, center[0], center[1], detection.confidence))

        persons = [
            item for item in detections if item.label == "person" and item.track_id is not None
        ]
        motorcycles = [
            item
            for item in detections
            if item.label == "motorcycle" and item.track_id is not None
        ]
        vehicles = [
            item
            for item in detections
            if item.label in VEHICLE_LABELS and item.track_id is not None
        ]

        if self.triple_enabled and motorcycles:
            events.extend(self._check_triple_riding(motorcycles, persons, frame_number, seen_at))

        if self.wrong_enabled and vehicles:
            events.extend(self._check_wrong_side(vehicles, frame_number, seen_at))

        if self.red_enabled and vehicles:
            events.extend(
                self._check_red_light(vehicles, frame_number, seen_at, frame_bgr)
            )

        return events

    def stats(self) -> dict:
        return {
            "rules": {
                "triple_riding": self.triple_enabled,
                "wrong_side": self.wrong_enabled,
                "red_light": self.red_enabled,
            },
            "single_frame": {
                "triggers": sum(self.single_frame_triggers.values()),
                "unique_tracks": sum(len(ids) for ids in self.single_frame_tracks.values()),
                "by_rule": dict(self.single_frame_triggers),
            },
            "suppressed_triggers": dict(self.suppressed_triggers),
            "tracks_observed": len(self._tracks),
            "red_frames": self._red_seen_frames,
        }

    # ------------------------------------------------------------------ rules
    def _check_triple_riding(
        self,
        motorcycles: list[TrackedObject],
        persons: list[TrackedObject],
        frame_number: int,
        seen_at: datetime,
    ) -> list[ViolationEvent]:
        events: list[ViolationEvent] = []
        for bike in motorcycles:
            bike_id = int(bike.track_id)
            region = _expand_bbox(bike.bbox, horizontal=0.35, upward=1.1, downward=0.25)
            riders = [
                person
                for person in persons
                if region[0] <= _bbox_center(person.bbox)[0] <= region[2]
                and region[1] <= _bbox_center(person.bbox)[1] <= region[3]
            ]
            rider_ids = {int(person.track_id) for person in riders}
            if len(rider_ids) >= self.min_riders:
                self.single_frame_triggers["triple_riding"] += 1
                self.single_frame_tracks["triple_riding"].add(bike_id)
                self._triple_support[bike_id] += 1
                self._triple_riders[bike_id] = rider_ids
            else:
                if self._triple_support.get(bike_id):
                    self.suppressed_triggers["triple_riding"] += 1
                self._triple_support[bike_id] = 0

            support = self._triple_support.get(bike_id, 0)
            key = ("triple_riding", bike_id)
            if support >= self.triple_min_obs and key not in self._emitted:
                self._emitted.add(key)
                state = self._tracks.get(bike_id)
                confidences = [bike.confidence] + [
                    person.confidence for person in riders if int(person.track_id) in rider_ids
                ]
                confidence = sum(confidences) / len(confidences) if confidences else bike.confidence
                events.append(
                    ViolationEvent(
                        violation_type="triple_riding",
                        track_id=bike_id,
                        confidence=round(min(0.99, confidence), 4),
                        frame_number=frame_number,
                        first_frame=state.first_frame if state else frame_number,
                        last_frame=frame_number,
                        observations=support,
                        first_seen=state.first_seen if state else seen_at,
                        last_seen=seen_at,
                        bbox=bike.bbox,
                        related_track_ids=tuple(sorted(rider_ids)),
                        metadata={
                            "rider_count": len(rider_ids),
                            "support_frames": support,
                            "min_observations": self.triple_min_obs,
                            "verification": "multi_frame",
                        },
                    )
                )
        return events

    def _expected_sign(self) -> tuple[int, int] | None:
        mapping = {
            "left_to_right": (1, 0),
            "right_to_left": (-1, 0),
            "top_to_bottom": (0, 1),
            "bottom_to_top": (0, -1),
        }
        return mapping.get(self.permitted_direction)

    def _check_wrong_side(
        self,
        vehicles: list[TrackedObject],
        frame_number: int,
        seen_at: datetime,
    ) -> list[ViolationEvent]:
        expected = self._expected_sign()
        if expected is None:
            return []

        events: list[ViolationEvent] = []
        for vehicle in vehicles:
            track_id = int(vehicle.track_id)
            state = self._tracks.get(track_id)
            if state is None or len(state.points) < 2:
                continue
            history = list(state.points)[-self.wrong_window :]
            _, first_x, first_y, _ = history[0]
            _, last_x, last_y, _ = history[-1]
            dx = last_x - first_x
            dy = last_y - first_y
            along = dx * expected[0] + dy * expected[1]
            distance = (dx * dx + dy * dy) ** 0.5

            if distance >= self.wrong_min_displacement and along < 0:
                self.single_frame_triggers["wrong_side"] += 1
                self.single_frame_tracks["wrong_side"].add(track_id)
                self._wrong_support[track_id] += 1
            else:
                if self._wrong_support.get(track_id):
                    self.suppressed_triggers["wrong_side"] += 1
                self._wrong_support[track_id] = 0

            support = self._wrong_support[track_id]
            key = ("wrong_side", track_id)
            if support >= self.wrong_min_obs and key not in self._emitted:
                self._emitted.add(key)
                confidence = min(
                    0.99,
                    state.mean_confidence
                    * min(1.0, distance / max(1.0, self.wrong_min_displacement * 2)),
                )
                events.append(
                    ViolationEvent(
                        violation_type="wrong_side",
                        track_id=track_id,
                        confidence=round(confidence, 4),
                        frame_number=frame_number,
                        first_frame=state.first_frame,
                        last_frame=frame_number,
                        observations=support,
                        first_seen=state.first_seen,
                        last_seen=seen_at,
                        bbox=vehicle.bbox,
                        metadata={
                            "permitted_direction": self.permitted_direction,
                            "displacement_px": round(distance, 2),
                            "direction_delta": [round(dx, 2), round(dy, 2)],
                            "support_frames": support,
                            "min_observations": self.wrong_min_obs,
                            "verification": "multi_frame",
                        },
                    )
                )
        return events

    def _check_red_light(
        self,
        vehicles: list[TrackedObject],
        frame_number: int,
        seen_at: datetime,
        frame_bgr,
    ) -> list[ViolationEvent]:
        if self.stop_line is None:
            return []

        red_state = _detect_signal_red(frame_bgr, self.signal_roi, self.red_threshold)
        self._red_history.append(red_state)
        if red_state:
            self._red_seen_frames += 1
        # Temporal verification: red must persist for min_observations sampled
        # frames before a crossing is considered a red-light violation.
        recent_red_frames = sum(1 for state in self._red_history if state is True)
        confirmed_red = recent_red_frames >= self.red_min_obs

        events: list[ViolationEvent] = []
        for vehicle in vehicles:
            track_id = int(vehicle.track_id)
            state = self._tracks.get(track_id)
            if state is None:
                continue
            bottom_center = ((vehicle.bbox[0] + vehicle.bbox[2]) / 2.0, vehicle.bbox[3])
            side = _line_side(bottom_center, self.stop_line[0], self.stop_line[1])
            previous = self._line_side.get(track_id)
            self._line_side[track_id] = side
            if previous is None:
                continue

            crossing = (previous > 0 >= side) or (previous < 0 <= side)
            if not crossing:
                continue

            # Single-frame baseline: only a crossing with a red signal in this
            # exact frame counts. The multi-frame engine can still confirm when
            # the red light was observed in preceding frames.
            if red_state is True:
                self.single_frame_triggers["red_light"] += 1
                self.single_frame_tracks["red_light"].add(track_id)
            if not confirmed_red:
                self.suppressed_triggers["red_light"] += 1
                continue

            key = ("red_light", track_id)
            if key not in self._emitted:
                self._emitted.add(key)
                events.append(
                    ViolationEvent(
                        violation_type="red_light",
                        track_id=track_id,
                        confidence=round(min(0.99, state.mean_confidence), 4),
                        frame_number=frame_number,
                        first_frame=state.first_frame,
                        last_frame=frame_number,
                        observations=recent_red_frames,
                        first_seen=state.first_seen,
                        last_seen=seen_at,
                        bbox=vehicle.bbox,
                        metadata={
                            "signal_state": "red",
                            "red_frames_observed": recent_red_frames,
                            "stop_line": self.red_config.get("stop_line"),
                            "min_observations": self.red_min_obs,
                            "verification": "multi_frame",
                        },
                    )
                )
        return events


__all__ = ["MultiFrameVerifier", "ViolationEvent"]
