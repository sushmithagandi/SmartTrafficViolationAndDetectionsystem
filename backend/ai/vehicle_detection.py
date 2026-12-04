"""YOLO11 vehicle detector with ByteTrack persistent IDs.

Only classes that actually exist in the COCO-pretrained model are requested.
The wrapper never fabricates a detection: if the model returns nothing, the
frame has no objects.
"""
from __future__ import annotations

import logging
import urllib.request
from pathlib import Path

from ai.tracking import TrackedObject

logger = logging.getLogger(__name__)

# COCO class IDs relevant to traffic analysis.
VEHICLE_CLASS_NAMES: dict[int, str] = {
    0: "person",
    1: "bicycle",
    2: "car",
    3: "motorcycle",
    5: "bus",
    7: "truck",
}

# "person" is detected because later phases need riders, but it is not stored
# as a vehicle record.
VEHICLE_LABELS = {"bicycle", "car", "motorcycle", "bus", "truck"}

YOLO11N_URL = "https://github.com/ultralytics/assets/releases/download/v8.3.0/yolo11n.pt"


def ensure_weights(path: Path) -> Path:
    """Return a local weights file, downloading the official YOLO11n weights once."""
    if path.exists() and path.stat().st_size > 1_000_000:
        return path

    path.parent.mkdir(parents=True, exist_ok=True)
    partial = path.with_suffix(path.suffix + ".part")
    logger.info("Downloading YOLO11n weights to %s", path)
    request = urllib.request.Request(
        YOLO11N_URL,
        headers={"User-Agent": "smart-traffic-system/2.0"},
    )
    try:
        with urllib.request.urlopen(request, timeout=120) as response, partial.open("wb") as handle:
            while True:
                chunk = response.read(1024 * 256)
                if not chunk:
                    break
                handle.write(chunk)
        if partial.stat().st_size < 1_000_000:
            raise RuntimeError("Downloaded weights file is unexpectedly small")
        partial.replace(path)
    except Exception:
        partial.unlink(missing_ok=True)
        raise

    logger.info("YOLO11n weights ready (%s bytes)", path.stat().st_size)
    return path


class VehicleDetector:
    """Thin wrapper around Ultralytics YOLO11 + ByteTrack.

    A fresh instance is created per processing job so tracker state and IDs
    cannot leak between videos.
    """

    def __init__(
        self,
        weights: Path,
        confidence: float = 0.45,
        device: str = "cpu",
        tracker: str = "bytetrack.yaml",
        image_size: int = 640,
        classes: tuple[int, ...] | None = None,
    ) -> None:
        weights = ensure_weights(Path(weights))

        from ultralytics import YOLO  # heavy import, kept lazy

        self.model = YOLO(str(weights))
        self.confidence = confidence
        self.device = device
        self.tracker = tracker
        self.image_size = image_size
        self.classes = classes or tuple(VEHICLE_CLASS_NAMES)
        self._warned_no_id = False

    def track(self, frame) -> list[TrackedObject]:
        """Run detection + ByteTrack on a single BGR frame."""
        results = self.model.track(
            source=frame,
            persist=True,
            tracker=self.tracker,
            conf=self.confidence,
            iou=0.5,
            classes=list(self.classes),
            imgsz=self.image_size,
            device=self.device,
            verbose=False,
        )
        if not results:
            return []

        boxes = results[0].boxes
        if boxes is None or len(boxes) == 0:
            return []

        xyxy = boxes.xyxy.cpu().numpy()
        confidences = boxes.conf.cpu().numpy()
        class_ids = boxes.cls.cpu().numpy().astype(int).reshape(-1)

        if boxes.id is not None:
            track_ids = boxes.id.cpu().numpy().astype(int).reshape(-1)
        else:
            # ByteTrack has not confirmed an ID yet for these detections.
            if not self._warned_no_id:
                logger.debug("Detections returned without track IDs (tracker warming up)")
                self._warned_no_id = True
            track_ids = [None] * len(xyxy)

        objects: list[TrackedObject] = []
        for box, confidence, class_id, track_id in zip(
            xyxy, confidences, class_ids, track_ids, strict=True
        ):
            label = VEHICLE_CLASS_NAMES.get(int(class_id), f"class_{int(class_id)}")
            bbox = (float(box[0]), float(box[1]), float(box[2]), float(box[3]))
            objects.append(
                TrackedObject(
                    track_id=None if track_id is None else int(track_id),
                    class_id=int(class_id),
                    label=label,
                    confidence=float(confidence),
                    bbox=bbox,
                )
            )
        return objects
