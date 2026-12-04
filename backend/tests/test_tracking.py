"""Unit tests for track aggregation (no model inference required)."""
from datetime import datetime, timezone

from ai.tracking import TrackRegistry, TrackedObject


def _detection(track_id, label, confidence, bbox=(10, 20, 60, 80)):
    return TrackedObject(
        track_id=track_id,
        class_id=2,
        label=label,
        confidence=confidence,
        bbox=bbox,
    )


def test_registry_aggregates_stable_track():
    registry = TrackRegistry()
    first = datetime(2026, 12, 3, 10, 0, tzinfo=timezone.utc)
    second = datetime(2026, 12, 3, 10, 0, 1, tzinfo=timezone.utc)

    registry.update([_detection(7, "car", 0.70), _detection(8, "truck", 0.60)], 10, first)
    registry.update([_detection(7, "car", 0.92, (12, 22, 70, 90))], 14, second)

    summaries = {summary.track_id: summary for summary in registry.summaries()}
    assert set(summaries) == {7, 8}

    track = summaries[7]
    assert track.label == "car"
    assert track.observations == 2
    assert track.first_frame == 10
    assert track.last_frame == 14
    assert track.best_confidence == 0.92
    assert track.best_bbox == (12, 22, 70, 90)
    assert track.first_seen == first
    assert track.last_seen == second
    assert 0.7 < track.mean_confidence < 0.95


def test_registry_ignores_missing_ids_and_votes_labels():
    registry = TrackRegistry()
    registry.update(
        [
            _detection(None, "car", 0.99),
            _detection(3, "car", 0.51),
            _detection(3, "motorcycle", 0.55),
            _detection(3, "motorcycle", 0.60),
        ],
        1,
    )

    assert registry.ignored_without_id == 1
    summaries = registry.summaries()
    assert len(summaries) == 1
    assert summaries[0].track_id == 3
    assert summaries[0].label == "motorcycle"
    assert summaries[0].observations == 3


def test_registry_reset_is_clean():
    registry = TrackRegistry()
    registry.update([_detection(1, "bus", 0.8)], 1)
    assert registry.track_count == 1

    registry.reset()
    assert registry.track_count == 0
    assert registry.summaries() == []
