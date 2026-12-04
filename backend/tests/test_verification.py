"""Unit tests for the multi-frame verification engine.

All inputs are synthetic bounding boxes.  They exercise the temporal logic
only; production records still come exclusively from real YOLO/ByteTrack
detections.
"""
from __future__ import annotations

from datetime import datetime, timezone

import pytest

numpy = pytest.importorskip("numpy")

from ai.tracking import TrackedObject  # noqa: E402
from ai.verification import MultiFrameVerifier  # noqa: E402


def _obj(track_id, label, bbox, confidence=0.8):
    return TrackedObject(
        track_id=track_id,
        class_id=0,
        label=label,
        confidence=confidence,
        bbox=bbox,
    )


def _now():
    return datetime.now(timezone.utc)


def test_triple_riding_requires_temporal_support():
    verifier = MultiFrameVerifier(
        320,
        240,
        configuration={
            "violation_rules": {
                "triple_riding": {"enabled": True, "min_riders": 3, "min_observations": 3}
            }
        },
    )
    bike = _obj(5, "motorcycle", (100, 100, 140, 160), 0.9)
    riders = [
        _obj(10, "person", (105, 60, 125, 100)),
        _obj(11, "person", (115, 55, 135, 100)),
        _obj(12, "person", (95, 65, 115, 105)),
    ]

    assert verifier.update([bike, *riders], 1, _now()) == []
    assert verifier.update([bike, *riders], 2, _now()) == []
    events = verifier.update([bike, *riders], 3, _now())

    assert len(events) == 1
    event = events[0]
    assert event.violation_type == "triple_riding"
    assert event.track_id == 5
    assert event.observations == 3
    assert set(event.related_track_ids) == {10, 11, 12}
    assert 0 < event.confidence <= 1
    assert event.metadata["rider_count"] == 3

    # The same track is never emitted twice.
    assert verifier.update([bike, *riders], 4, _now()) == []


def test_two_riders_do_not_trigger_triple_riding():
    verifier = MultiFrameVerifier(320, 240)
    bike = _obj(5, "motorcycle", (100, 100, 140, 160))
    riders = [
        _obj(10, "person", (105, 60, 125, 100)),
        _obj(11, "person", (115, 55, 135, 100)),
    ]
    for frame in range(1, 8):
        assert verifier.update([bike, *riders], frame, _now()) == []


def _wrong_side_verifier():
    return MultiFrameVerifier(
        320,
        240,
        permitted_direction="left_to_right",
        configuration={
            "violation_rules": {
                "wrong_side": {
                    "enabled": True,
                    "min_displacement_px": 24,
                    "min_observations": 5,
                    "window": 10,
                }
            }
        },
    )


def test_wrong_side_triggers_after_sustained_opposite_motion():
    verifier = _wrong_side_verifier()
    events = []
    for frame in range(1, 8):
        x = 260 - frame * 20
        vehicle = _obj(7, "car", (x, 100, x + 40, 140))
        events.extend(verifier.update([vehicle], frame, _now()))

    assert len(events) == 1
    assert events[0].violation_type == "wrong_side"
    assert events[0].metadata["permitted_direction"] == "left_to_right"
    assert events[0].metadata["displacement_px"] > 0
    assert verifier.single_frame_triggers["wrong_side"] > 0


def test_correct_direction_does_not_trigger_wrong_side():
    verifier = _wrong_side_verifier()
    events = []
    for frame in range(1, 8):
        x = 20 + frame * 20
        vehicle = _obj(7, "car", (x, 100, x + 40, 140))
        events.extend(verifier.update([vehicle], frame, _now()))

    assert events == []
    assert verifier.single_frame_triggers["wrong_side"] == 0


def _signal_frame(red: bool):
    frame = numpy.zeros((100, 200, 3), dtype=numpy.uint8)
    colour = (0, 0, 255) if red else (0, 255, 0)
    frame[0:20, 80:120] = colour
    return frame


def _red_light_verifier():
    return MultiFrameVerifier(
        200,
        100,
        configuration={
            "violation_rules": {
                "red_light": {
                    "enabled": True,
                    "min_observations": 2,
                    "stop_line": [[0.1, 0.7], [0.9, 0.7]],
                    "signal_roi": [0.4, 0.0, 0.2, 0.2],
                    "red_ratio_threshold": 0.12,
                }
            }
        },
    )


def test_red_light_crossing_triggers_only_when_red_persisted():
    verifier = _red_light_verifier()
    events = []
    # Three observed red frames, then the vehicle crosses the stop line.
    for frame, bottom in enumerate([90, 90, 88, 50], start=1):
        vehicle = _obj(9, "car", (80, bottom - 40, 120, bottom))
        events.extend(verifier.update([vehicle], frame, _now(), frame_bgr=_signal_frame(True)))

    assert len(events) == 1
    event = events[0]
    assert event.violation_type == "red_light"
    assert event.metadata["signal_state"] == "red"
    assert event.observations >= 2


def test_red_light_does_not_trigger_on_green():
    verifier = _red_light_verifier()
    events = []
    for frame, bottom in enumerate([90, 90, 88, 50], start=1):
        vehicle = _obj(9, "car", (80, bottom - 40, 120, bottom))
        events.extend(verifier.update([vehicle], frame, _now(), frame_bgr=_signal_frame(False)))

    assert events == []
    assert verifier.single_frame_triggers["red_light"] == 0
    assert verifier.suppressed_triggers["red_light"] == 1


def test_stats_expose_rules_and_baseline():
    verifier = MultiFrameVerifier(320, 240)
    bike = _obj(5, "motorcycle", (100, 100, 140, 160))
    riders = [
        _obj(10, "person", (105, 60, 125, 100)),
        _obj(11, "person", (115, 55, 135, 100)),
        _obj(12, "person", (95, 65, 115, 105)),
    ]
    for frame in range(1, 4):
        verifier.update([bike, *riders], frame, _now())

    stats = verifier.stats()
    assert stats["rules"]["triple_riding"] is True
    assert stats["rules"]["wrong_side"] is False
    assert stats["rules"]["red_light"] is False
    assert stats["single_frame"]["triggers"] >= 1
    assert stats["tracks_observed"] == 4


def test_rules_disabled_by_camera_configuration():
    verifier = MultiFrameVerifier(
        320,
        240,
        configuration={"violation_rules": {"triple_riding": {"enabled": False}}},
    )
    bike = _obj(5, "motorcycle", (100, 100, 140, 160))
    riders = [
        _obj(10, "person", (105, 60, 125, 100)),
        _obj(11, "person", (115, 55, 135, 100)),
        _obj(12, "person", (95, 65, 115, 105)),
    ]
    for frame in range(1, 6):
        assert verifier.update([bike, *riders], frame, _now()) == []
