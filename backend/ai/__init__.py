"""Computer-vision package: YOLO11 detection, ByteTrack tracking and overlays."""
from ai.tracking import TrackRegistry, TrackSummary, TrackedObject
from ai.vehicle_detection import VEHICLE_CLASS_NAMES, VEHICLE_LABELS, VehicleDetector
from ai.verification import MultiFrameVerifier, ViolationEvent
from ai.visualization import annotate_frame

__all__ = [
    "TrackRegistry",
    "TrackSummary",
    "TrackedObject",
    "VEHICLE_CLASS_NAMES",
    "VEHICLE_LABELS",
    "MultiFrameVerifier",
    "VehicleDetector",
    "ViolationEvent",
    "annotate_frame",
]
