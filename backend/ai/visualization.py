"""Frame annotation for the processed output video."""
from __future__ import annotations

import cv2

from ai.tracking import TrackedObject

# Deterministic BGR palette so a given track keeps its colour across frames.
_PALETTE = [
    (56, 189, 248),   # cyan
    (52, 211, 153),   # emerald
    (251, 191, 36),   # amber
    (244, 114, 182),  # pink
    (167, 139, 250),  # violet
    (45, 212, 191),   # teal
    (96, 165, 250),   # blue
    (248, 113, 113),  # red
]


def _colour_for(track_id: int | None) -> tuple[int, int, int]:
    if track_id is None:
        return (148, 163, 184)
    return _PALETTE[track_id % len(_PALETTE)]


def annotate_frame(
    frame,
    detections: list[TrackedObject],
    frame_number: int,
    processed_fps: float | None = None,
):
    """Draw boxes, labels, IDs and a small heads-up display."""
    canvas = frame.copy()
    height, width = canvas.shape[:2]
    scale = max(0.4, width / 1600)
    thickness = max(1, round(width / 900))

    for detection in detections:
        x1, y1, x2, y2 = (int(value) for value in detection.bbox)
        x1, y1 = max(0, x1), max(0, y1)
        x2, y2 = min(width - 1, x2), min(height - 1, y2)
        colour = _colour_for(detection.track_id)

        cv2.rectangle(canvas, (x1, y1), (x2, y2), colour, thickness + 1)

        track = f"#{detection.track_id} " if detection.track_id is not None else ""
        label = f"{track}{detection.label} {detection.confidence:.2f}"
        (text_w, text_h), baseline = cv2.getTextSize(
            label, cv2.FONT_HERSHEY_SIMPLEX, scale, thickness
        )
        text_y = max(text_h + 4, y1 - 4)
        cv2.rectangle(
            canvas,
            (x1, text_y - text_h - 4),
            (x1 + text_w + 6, text_y + baseline),
            colour,
            -1,
        )
        cv2.putText(
            canvas,
            label,
            (x1 + 3, text_y - 2),
            cv2.FONT_HERSHEY_SIMPLEX,
            scale,
            (9, 13, 23),
            thickness,
            cv2.LINE_AA,
        )

    hud_parts = [f"frame {frame_number}", f"tracked {len(detections)}"]
    if processed_fps is not None:
        hud_parts.append(f"{processed_fps:.1f} fps")
    hud = "  |  ".join(hud_parts)
    (hud_w, hud_h), hud_baseline = cv2.getTextSize(hud, cv2.FONT_HERSHEY_SIMPLEX, scale, thickness)
    cv2.rectangle(canvas, (8, 8), (8 + hud_w + 14, 8 + hud_h + hud_baseline + 10), (9, 13, 23), -1)
    cv2.putText(
        canvas,
        hud,
        (15, 8 + hud_h + 4),
        cv2.FONT_HERSHEY_SIMPLEX,
        scale,
        (226, 232, 240),
        thickness,
        cv2.LINE_AA,
    )
    return canvas
