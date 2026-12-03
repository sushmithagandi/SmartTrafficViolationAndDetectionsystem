"""SQLAlchemy ORM models. Importing this package registers all tables."""
from app.models.camera import Camera
from app.models.detection_log import DetectionLog
from app.models.processing_job import ProcessingJob
from app.models.review_history import ReviewHistory
from app.models.user import User
from app.models.vehicle import Vehicle
from app.models.violation import Violation

__all__ = [
    "Camera",
    "DetectionLog",
    "ProcessingJob",
    "ReviewHistory",
    "User",
    "Vehicle",
    "Violation",
]
