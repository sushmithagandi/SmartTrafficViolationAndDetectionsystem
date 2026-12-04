"""Application configuration loaded from environment variables (.env)."""
from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Typed settings; values may be overridden in backend/.env."""

    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "Smart Traffic Violation Detection System"
    app_env: str = "development"
    debug: bool = True
    api_v1_prefix: str = "/api"
    host: str = "127.0.0.1"
    port: int = 8000

    secret_key: str = "dev-only-secret-change-me-before-production"
    access_token_expire_minutes: int = 60
    algorithm: str = "HS256"

    database_url: str = "mysql+pymysql://traffic_user:change_me@localhost:3306/smart_traffic_db"

    upload_dir: str = "uploads"
    evidence_dir: str = "evidence"
    max_upload_size_mb: int = 200
    allowed_video_extensions: str = ".mp4,.avi,.mov,.mkv,.webm"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    auto_create_tables: bool = True

    device: str = "cpu"
    detection_confidence: float = 0.45
    inference_size: int = 640
    track_buffer: int = 30
    frame_skip: int = 0

    # Phase 2 - detection / tracking pipeline
    yolo_weights: str = "weights/yolo11n.pt"
    tracker_config: str = "bytetrack.yaml"
    output_codec: str = "VP80"
    detection_log_interval: int = 5
    job_workers: int = 1
    max_video_frames: int = 0  # 0 = process the whole video

    @field_validator("allowed_video_extensions")
    @classmethod
    def normalise_extensions(cls, value: str) -> str:
        parts = [p.strip().lower() for p in value.split(",") if p.strip()]
        return ",".join(p if p.startswith(".") else f".{p}" for p in parts)

    @property
    def allowed_extensions_set(self) -> set[str]:
        return {p.strip() for p in self.allowed_video_extensions.split(",") if p.strip()}

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024

    @property
    def upload_path(self) -> Path:
        path = Path(self.upload_dir)
        return path if path.is_absolute() else BASE_DIR / path

    @property
    def evidence_path(self) -> Path:
        path = Path(self.evidence_dir)
        return path if path.is_absolute() else BASE_DIR / path

    @property
    def weights_path(self) -> Path:
        path = Path(self.yolo_weights)
        return path if path.is_absolute() else BASE_DIR / path


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
