"""Background worker pool for video processing jobs."""
from __future__ import annotations

import logging
import threading
from concurrent.futures import ThreadPoolExecutor

from app.config import settings

logger = logging.getLogger(__name__)

_executor = ThreadPoolExecutor(
    max_workers=max(1, settings.job_workers),
    thread_name_prefix="video-job",
)
_running: set[int] = set()
_lock = threading.Lock()


def enqueue_job(job_id: int) -> bool:
    """Queue a job once. Returns False when it is already running."""
    with _lock:
        if job_id in _running:
            return False
        _running.add(job_id)
    _executor.submit(_run, job_id)
    logger.info("Queued video job id=%s", job_id)
    return True


def is_running(job_id: int) -> bool:
    with _lock:
        return job_id in _running


def _run(job_id: int) -> None:
    try:
        # Imported lazily so the API boots without loading OpenCV/PyTorch.
        from app.services.video_processor import process_job

        process_job(job_id)
    except Exception:
        logger.exception("Unhandled error in video job %s", job_id)
    finally:
        with _lock:
            _running.discard(job_id)


def shutdown() -> None:
    _executor.shutdown(wait=False, cancel_futures=True)
