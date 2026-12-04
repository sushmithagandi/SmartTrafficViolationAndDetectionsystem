"""Video upload, background processing, job telemetry and annotated output."""
from __future__ import annotations

import asyncio
import logging
import math
import shutil
from pathlib import Path
from uuid import uuid4

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool
from starlette.responses import Response

from app.config import settings
from app.core.deps import (
    authenticate_token,
    get_current_user,
    get_current_user_media,
    require_roles,
)
from app.database import SessionLocal, get_db
from app.models import Camera, DetectionLog, ProcessingJob, Vehicle, Violation
from app.models.user import User
from app.schemas.video import JobList, JobRead, PipelineStats, VehicleTypeCount
from app.services import job_manager
from app.utils.files import probe_video, range_file_response
from app.utils.storage import ensure_allowed_media, resolve_storage_path, to_storage_str

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/videos", tags=["Video Pipeline"])

FINAL_STATUSES = {"completed", "failed", "cancelled"}


def _camera_name(db: Session, camera_id: int | None) -> str | None:
    if not camera_id:
        return None
    camera = db.get(Camera, camera_id)
    return camera.camera_name if camera else None


def _job_read(job: ProcessingJob, camera_name: str | None = None) -> JobRead:
    return JobRead(
        id=job.id,
        video_name=job.video_name,
        status=job.status,
        progress=round(job.progress, 2),
        total_frames=job.total_frames,
        processed_frames=job.processed_frames,
        error_message=job.error_message,
        camera_id=job.camera_id,
        camera_name=camera_name,
        created_at=job.created_at,
        completed_at=job.completed_at,
        has_source=bool(job.source_path),
        has_output=bool(job.output_path),
        stats=job.stats_json,
    )


def _get_job(db: Session, job_id: int) -> ProcessingJob:
    job = db.get(ProcessingJob, job_id)
    if job is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Processing job not found")
    return job


def _media_path(stored: str | None) -> Path:
    if not stored:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="File is not available")
    try:
        path = ensure_allowed_media(resolve_storage_path(stored))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invalid media path") from exc
    if not path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File is missing on disk")
    return path


@router.get("/stats", response_model=PipelineStats)
def pipeline_stats(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> PipelineStats:
    status_rows = db.execute(
        select(ProcessingJob.status, func.count(ProcessingJob.id)).group_by(ProcessingJob.status)
    ).all()
    counts = {row[0]: row[1] for row in status_rows}

    frames_processed = (
        db.scalar(
            select(func.coalesce(func.sum(ProcessingJob.processed_frames), 0)).where(
                ProcessingJob.status == "completed"
            )
        )
        or 0
    )

    type_rows = db.execute(
        select(Vehicle.vehicle_type, func.count(Vehicle.id))
        .group_by(Vehicle.vehicle_type)
        .order_by(func.count(Vehicle.id).desc())
    ).all()

    latest = db.scalar(
        select(ProcessingJob).order_by(ProcessingJob.created_at.desc(), ProcessingJob.id.desc()).limit(1)
    )

    return PipelineStats(
        total_jobs=sum(counts.values()),
        queued=counts.get("queued", 0),
        processing=counts.get("processing", 0),
        completed=counts.get("completed", 0),
        failed=counts.get("failed", 0),
        cameras=db.scalar(select(func.count(Camera.id))) or 0,
        vehicles=db.scalar(select(func.count(Vehicle.id))) or 0,
        detections=db.scalar(select(func.count(DetectionLog.id))) or 0,
        violations=db.scalar(select(func.count(Violation.id))) or 0,
        frames_processed=int(frames_processed),
        vehicle_types=[
            VehicleTypeCount(vehicle_type=row[0], count=row[1]) for row in type_rows
        ],
        latest_job=_job_read(latest, _camera_name(db, latest.camera_id)) if latest else None,
    )


@router.get("/jobs", response_model=JobList)
def list_jobs(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    job_status: str | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> JobList:
    count_stmt = select(func.count(ProcessingJob.id))
    stmt = select(ProcessingJob, Camera.camera_name).outerjoin(
        Camera, ProcessingJob.camera_id == Camera.id
    )
    if job_status:
        stmt = stmt.where(ProcessingJob.status == job_status)
        count_stmt = count_stmt.where(ProcessingJob.status == job_status)

    rows = db.execute(
        stmt.order_by(ProcessingJob.created_at.desc(), ProcessingJob.id.desc())
        .offset(offset)
        .limit(limit)
    ).all()

    return JobList(
        items=[_job_read(job, camera_name) for job, camera_name in rows],
        total=db.scalar(count_stmt) or 0,
        limit=limit,
        offset=offset,
    )


@router.get("/jobs/{job_id}", response_model=JobRead)
def get_job(
    job_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> JobRead:
    job = _get_job(db, job_id)
    return _job_read(job, _camera_name(db, job.camera_id))


@router.post("/upload", response_model=JobRead, status_code=status.HTTP_202_ACCEPTED)
async def upload_video(
    file: UploadFile = File(...),
    camera_id: int | None = Form(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "reviewer")),
) -> JobRead:
    original = (file.filename or "").replace("\\", "/").split("/")[-1].strip()
    if not original:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="A video file is required")

    extension = Path(original).suffix.lower()
    if extension not in settings.allowed_extensions_set:
        allowed = ", ".join(sorted(settings.allowed_extensions_set))
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported video type {extension or '(none)'}. Allowed: {allowed}",
        )

    content_type = (file.content_type or "").lower()
    if content_type and not (
        content_type.startswith("video/") or content_type in {"application/octet-stream", "application/mp4"}
    ):
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unexpected content type {content_type}",
        )

    if camera_id is not None and db.get(Camera, camera_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Camera not found")

    job_dir = settings.upload_path / "jobs"
    job_dir.mkdir(parents=True, exist_ok=True)
    destination = job_dir / f"{uuid4().hex}{extension}"

    size = 0
    try:
        with destination.open("wb") as handle:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                size += len(chunk)
                if size > settings.max_upload_bytes:
                    raise HTTPException(
                        status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                        detail=f"Video exceeds the {settings.max_upload_size_mb} MB upload limit",
                    )
                handle.write(chunk)
    except Exception:
        destination.unlink(missing_ok=True)
        raise
    finally:
        await file.close()

    if size == 0:
        destination.unlink(missing_ok=True)
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Uploaded file is empty")

    metadata = await run_in_threadpool(probe_video, destination)
    if metadata is None:
        destination.unlink(missing_ok=True)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The file is not a readable video",
        )

    try:
        if camera_id is not None:
            camera = db.get(Camera, camera_id)
        else:
            camera = Camera(
                camera_name=f"Upload: {Path(original).stem[:100]}",
                location="Uploaded video",
                video_source=to_storage_str(destination),
                permitted_direction="left_to_right",
                configuration={"kind": "uploaded_video", "original_filename": original},
                status="active",
            )
            db.add(camera)
            db.flush()

        step = max(1, settings.frame_skip + 1)
        job = ProcessingJob(
            video_name=original[:255],
            status="queued",
            camera_id=camera.id,
            source_path=to_storage_str(destination),
            total_frames=math.ceil(metadata["frame_count"] / step) if metadata["frame_count"] else 0,
            stats_json={"stage": "queued", "source": metadata},
        )
        db.add(job)
        db.commit()
        db.refresh(job)
    except Exception:
        db.rollback()
        destination.unlink(missing_ok=True)
        raise

    logger.info("Uploaded %s (%.1f MB) as job %s", original, size / 1024 / 1024, job.id)
    return _job_read(job, camera.camera_name)


@router.post("/jobs/{job_id}/process", response_model=JobRead, status_code=status.HTTP_202_ACCEPTED)
def start_processing(
    job_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "reviewer")),
) -> JobRead:
    job = _get_job(db, job_id)

    if job.status == "processing" or job_manager.is_running(job.id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This job is already processing",
        )
    if job.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Job is already complete. Upload a new video to run a fresh analysis.",
        )
    if not job.source_path:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Job has no source video",
        )

    job.status = "queued"
    job.progress = 0.0
    job.processed_frames = 0
    job.error_message = None
    job.completed_at = None
    job.stats_json = {"stage": "queued"}
    db.commit()
    db.refresh(job)

    if not job_manager.enqueue_job(job.id):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Job is already queued")

    return _job_read(job, _camera_name(db, job.camera_id))


@router.get("/jobs/{job_id}/source")
def get_source_video(
    job_id: int,
    request: Request,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user_media),
) -> Response:
    job = _get_job(db, job_id)
    return range_file_response(request, _media_path(job.source_path))


@router.get("/jobs/{job_id}/output")
def get_output_video(
    job_id: int,
    request: Request,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user_media),
) -> Response:
    job = _get_job(db, job_id)
    if job.status != "completed" or not job.output_path:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Annotated video is not available until processing completes",
        )
    return range_file_response(request, _media_path(job.output_path))


@router.delete("/jobs/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_job(
    job_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
) -> None:
    job = _get_job(db, job_id)
    if job.status == "processing" or job_manager.is_running(job.id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete a job while it is processing",
        )

    source_path = job.source_path
    camera = db.get(Camera, job.camera_id) if job.camera_id else None

    db.execute(delete(DetectionLog).where(DetectionLog.job_id == job.id))
    db.execute(delete(Vehicle).where(Vehicle.job_id == job.id))
    db.delete(job)
    db.flush()

    if camera is not None and (camera.configuration or {}).get("kind") == "uploaded_video":
        remaining = db.scalar(
            select(func.count(ProcessingJob.id)).where(ProcessingJob.camera_id == camera.id)
        )
        if not remaining:
            db.delete(camera)

    db.commit()

    if source_path:
        try:
            resolve_storage_path(source_path).unlink(missing_ok=True)
        except Exception:
            logger.warning("Could not delete source file for job %s", job_id, exc_info=True)
    shutil.rmtree(settings.evidence_path / "jobs" / str(job_id), ignore_errors=True)


@router.websocket("/ws/jobs/{job_id}")
async def job_progress_socket(
    websocket: WebSocket,
    job_id: int,
    token: str | None = Query(default=None),
) -> None:
    db = SessionLocal()
    try:
        if not token:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return
        try:
            authenticate_token(token, db)
        except HTTPException:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return

        await websocket.accept()
        while True:
            db.expire_all()
            job = db.get(ProcessingJob, job_id)
            if job is None:
                await websocket.send_json({"type": "error", "detail": "Processing job not found"})
                break

            payload = _job_read(job, _camera_name(db, job.camera_id)).model_dump(mode="json")
            await websocket.send_json({"type": "job", "job": payload})
            if job.status in FINAL_STATUSES:
                break
            await asyncio.sleep(0.5)

        await websocket.close()
    except WebSocketDisconnect:
        pass
    except RuntimeError:
        # Socket already closed by the client.
        pass
    finally:
        db.close()
