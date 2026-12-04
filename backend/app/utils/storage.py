"""Safe resolution of stored media paths (uploads / evidence / snapshots)."""
from __future__ import annotations

from pathlib import Path

from app.config import BASE_DIR, settings


class UnsafePathError(ValueError):
    """Raised when a database path would escape the allowed storage roots."""


def allowed_roots() -> list[Path]:
    return [settings.upload_path.resolve(), settings.evidence_path.resolve()]


def resolve_storage_path(relative: str) -> Path:
    """Resolve a stored relative path against the backend directory."""
    if not relative:
        raise UnsafePathError("Empty storage path")
    raw = Path(relative)
    if ".." in raw.parts:
        raise UnsafePathError("Path traversal is not allowed")
    return (raw if raw.is_absolute() else BASE_DIR / raw).resolve()


def is_within(path: Path, root: Path) -> bool:
    try:
        path.resolve().relative_to(root.resolve())
        return True
    except ValueError:
        return False


def ensure_allowed_media(path: Path) -> Path:
    """Only serve files inside uploads/ or evidence/."""
    resolved = path.resolve()
    if not any(is_within(resolved, root) for root in allowed_roots()):
        raise UnsafePathError("File is outside the allowed media directories")
    return resolved


def to_storage_str(path: Path) -> str:
    """Prefer a portable path relative to the backend directory."""
    resolved = path.resolve()
    try:
        return resolved.relative_to(BASE_DIR).as_posix()
    except ValueError:
        return str(resolved)
