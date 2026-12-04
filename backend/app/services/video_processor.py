"""Video processing pipeline: YOLO11 detection -> ByteTrack -> annotated output.

The pipeline runs in a background thread. Every number stored in the database
is measured from the actual video; nothing is seeded or simulated.
"""
from __future__ import annotations

import hashlib
import logging
import math
import shutil
import time
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import SessionLocal
from app.models import Camera, DetectionLog, ProcessingJob, Vehicle, Violation
from app.utils.files import probe_video
from app.utils.storage import (
    ensure_allowed_media,
    resolve_storage_path,
    to_storage_str,
)

logger = logging.getLogger(__name__)

ProgressCallback = Callable[[dict], None]


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _remove_partial(job_id: int, job: ProcessingJob | None = None) -> None:
    try:
        directory = settings.evidence_path / "jobs" / str(job_id)
        if directory.exists():
            shutil.rmtree(directory, ignore_errors=True)
        if job and job.output_path:
            try:
                resolve_storage_path(job.output_path).unlink(missing_ok=True)
            except Exception:
                pass
    except Exception:
        logger.warning("Could not clean partial files for job %s", job_id, exc_info=True)


def _mark_failed(db: Session, job: ProcessingJob, message: str) -> None:
    db.rollback()
    job = db.get(ProcessingJob, job.id)
    if job is None:
        return
    db.execute(delete(DetectionLog).where(DetectionLog.job_id == job.id))
    db.execute(delete(Vehicle).where(Vehicle.job_id == job.id))
    job.status = "failed"
    job.error_message = message[:2000]
    job.completed_at = utcnow()
    job.updated_at = utcnow()
    job.output_path = None
    db.commit()
    _remove_partial(job.id, job)


def process_job(job_id: int, progress_callback: ProgressCallback | None = None) -> None:
    """Process one queued job. Safe to call directly (tests) or from the worker."""
    db = SessionLocal()
    try:
        job = db.get(ProcessingJob, job_id)
        if job is None:
            logger.warning("Video job %s not found", job_id)
            return
        if job.status == "processing":
            logger.warning("Video job %s is already processing", job_id)
            return

        job.status = "processing"
        job.progress = 0.0
        job.processed_frames = 0
        job.error_message = None
        job.completed_at = None
        job.updated_at = utcnow()
        db.commit()

        _process(db, job, progress_callback)
    except Exception as exc:
        logger.exception("Video job %s failed", job_id)
        job = db.get(ProcessingJob, job_id)
        if job is not None:
            _mark_failed(db, job, f"{type(exc).__name__}: {exc}")
    finally:
        db.close()


def _process(db: Session, job: ProcessingJob, progress_callback: ProgressCallback | None) -> None:
    import cv2

    from ai import (
        MultiFrameVerifier,
        TrackRegistry,
        VEHICLE_LABELS,
        VehicleDetector,
        annotate_frame,
    )

    if not job.source_path:
        raise ValueError("Job has no source video")
    source = ensure_allowed_media(resolve_storage_path(job.source_path))
    if not source.is_file():
        raise FileNotFoundError(f"Source video is missing: {job.source_path}")
    camera = db.get(Camera, job.camera_id) if job.camera_id else None
    if camera is None:
        raise ValueError("Job is not linked to a camera/source")

    probe = probe_video(source)
    if probe is None:
        raise ValueError("Source video cannot be decoded")

    capture = cv2.VideoCapture(str(source))
    if not capture.isOpened():
        raise ValueError("OpenCV could not open the source video")

    width = int(capture.get(cv2.CAP_PROP_FRAME_WIDTH) or probe["width"])
    height = int(capture.get(cv2.CAP_PROP_FRAME_HEIGHT) or probe["height"])
    fps = float(capture.get(cv2.CAP_PROP_FPS) or probe["fps"]) or 25.0
    source_total = int(capture.get(cv2.CAP_PROP_FRAME_COUNT) or probe["frame_count"] or 0)

    step = max(1, settings.frame_skip + 1)
    target_frames = math.ceil(source_total / step) if source_total else 0
    if settings.max_video_frames > 0 and (target_frames == 0 or target_frames > settings.max_video_frames):
        target_frames = settings.max_video_frames

    write_width = width - (width % 2)
    write_height = height - (height % 2)
    if write_width <= 0 or write_height <= 0:
        capture.release()
        raise ValueError("Video has invalid dimensions")

    output_dir = settings.evidence_path / "jobs" / str(job.id)
    snapshot_dir = output_dir / "tracks"
    if snapshot_dir.exists():
        shutil.rmtree(snapshot_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    snapshot_dir.mkdir(parents=True, exist_ok=True)

    codec = settings.output_codec.strip().upper()
    # Chromium cannot decode MPEG-4 Part 2 ("mp4v"), so VP8/VP9 clips use WebM.
    output_suffix = ".webm" if codec.startswith(("VP", "AV01")) else ".mp4"
    output_path = output_dir / f"annotated{output_suffix}"
    output_fps = max(1.0, fps / step)
    fourcc = cv2.VideoWriter_fourcc(*codec)
    writer = cv2.VideoWriter(str(output_path), fourcc, output_fps, (write_width, write_height))
    if not writer.isOpened():
        capture.release()
        writer.release()
        raise RuntimeError(
            f"OpenCV could not create a video writer with codec {settings.output_codec!r}"
        )

    # A re-run must not leave stale rows from a previous attempt.
    db.execute(delete(DetectionLog).where(DetectionLog.job_id == job.id))
    db.execute(delete(Vehicle).where(Vehicle.job_id == job.id))
    job.total_frames = target_frames
    job.stats_json = {"stage": "loading_model"}
    db.commit()

    setup_started = time.perf_counter()
    detector = VehicleDetector(
        weights=settings.weights_path,
        confidence=settings.detection_confidence,
        device=settings.device,
        tracker=settings.tracker_config,
        image_size=settings.inference_size,
    )
    model_load_seconds = round(time.perf_counter() - setup_started, 2)

    verifier = MultiFrameVerifier(
        frame_width=width,
        frame_height=height,
        permitted_direction=camera.permitted_direction,
        configuration=camera.configuration or {},
    )

    registry = TrackRegistry()
    class_counts: Counter[str] = Counter()
    best_snapshots: dict[int, tuple[float, object, int]] = {}
    pending_logs: list[DetectionLog] = []
    last_logged_frame: dict[int, int] = {}
    violation_events = []
    evidence_frames: dict[tuple[str, int], tuple[float, object]] = {}

    frame_index = 0
    processed = 0
    total_detections = 0
    total_vehicle_detections = 0
    loop_started = time.perf_counter()
    last_progress_update = loop_started

    try:
        while True:
            ok, frame = capture.read()
            if not ok:
                break
            frame_index += 1

            if step > 1 and (frame_index - 1) % step != 0:
                continue

            seen_at = utcnow()
            detections = detector.track(frame)
            vehicle_detections = [d for d in detections if d.label in VEHICLE_LABELS]

            registry.update(vehicle_detections, frame_index, seen_at)
            for detection in detections:
                class_counts[detection.label] += 1
            total_detections += len(detections)
            total_vehicle_detections += len(vehicle_detections)

            processed += 1
            loop_seconds = max(0.001, time.perf_counter() - loop_started)
            processed_fps = processed / loop_seconds

            annotated = annotate_frame(frame, detections, frame_index, processed_fps)
            writer.write(annotated[:write_height, :write_width])

            new_events = verifier.update(
                detections,
                frame_index,
                seen_at,
                frame_bgr=frame,
            )
            for event in new_events:
                violation_events.append(event)
                key = (event.violation_type, event.track_id)
                previous = evidence_frames.get(key)
                if previous is None or event.confidence >= previous[0]:
                    # Bounded: only verified events are kept, at most 50 frames.
                    if len(evidence_frames) < 50 or key in evidence_frames:
                        evidence_frames[key] = (event.confidence, annotated.copy())

            # Keep the highest-confidence crop per tracked vehicle as a preview.
            for detection in vehicle_detections:
                if detection.track_id is None:
                    continue
                previous = best_snapshots.get(detection.track_id)
                if previous is not None and previous[0] >= detection.confidence:
                    continue
                x1, y1, x2, y2 = (int(v) for v in detection.bbox)
                x1, y1 = max(0, x1), max(0, y1)
                x2, y2 = min(width, x2), min(height, y2)
                crop = annotated[y1:y2, x1:x2]
                if crop.size:
                    best_snapshots[detection.track_id] = (
                        detection.confidence,
                        crop.copy(),
                        frame_index,
                    )

            log_every = max(1, settings.detection_log_interval)
            for detection in detections:
                track_id = detection.track_id
                if track_id is None:
                    if processed % log_every != 0:
                        continue
                else:
                    previous_frame = last_logged_frame.get(track_id)
                    if previous_frame is not None and frame_index - previous_frame < log_every:
                        continue
                    last_logged_frame[track_id] = frame_index
                pending_logs.append(
                    DetectionLog(
                        camera_id=job.camera_id,
                        job_id=job.id,
                        tracking_id=track_id,
                        object_class=detection.label,
                        confidence=round(detection.confidence, 4),
                        frame_number=frame_index,
                        timestamp=seen_at,
                    )
                )

            if len(pending_logs) >= 500:
                db.add_all(pending_logs)
                pending_logs.clear()
                db.commit()

            if settings.max_video_frames > 0 and processed >= settings.max_video_frames:
                break

            now = time.perf_counter()
            if now - last_progress_update >= 1.0 or processed % 10 == 0:
                last_progress_update = now
                job.processed_frames = processed
                if target_frames:
                    job.progress = round(min(99.0, processed / target_frames * 100), 2)
                job.stats_json = {
                    "stage": "processing",
                    "detections": total_detections,
                    "vehicle_detections": total_vehicle_detections,
                    "unique_tracks": registry.track_count,
                    "processing_fps": round(processed_fps, 2),
                    "elapsed_seconds": round(loop_seconds, 1),
                }
                job.updated_at = utcnow()
                db.commit()
                if progress_callback is not None:
                    progress_callback(dict(job.stats_json))
    finally:
        capture.release()
        writer.release()

    loop_seconds = round(time.perf_counter() - loop_started, 2)
    if processed == 0:
        raise RuntimeError("No frames were decoded from the video")

    summaries = registry.summaries()
    snapshot_paths: dict[int, str] = {}
    for summary in summaries:
        snapshot = best_snapshots.get(summary.track_id)
        if snapshot is None:
            continue
        snapshot_file = snapshot_dir / f"track_{summary.track_id}.jpg"
        if cv2.imwrite(str(snapshot_file), snapshot[1], [cv2.IMWRITE_JPEG_QUALITY, 85]):
            snapshot_paths[summary.track_id] = to_storage_str(snapshot_file)

    # A re-run must not leave stale violations from a previous attempt.
    db.execute(
        delete(Violation).where(
            Violation.vehicle_id.in_(select(Vehicle.id).where(Vehicle.job_id == job.id))
        )
    )
    db.execute(delete(Vehicle).where(Vehicle.job_id == job.id))

    vehicles_by_track: dict[int, Vehicle] = {}
    for summary in summaries:
        vehicle = Vehicle(
            tracking_id=summary.track_id,
            vehicle_type=summary.label,
            registration_number="Unrecognized",
            job_id=job.id,
            snapshot_path=snapshot_paths.get(summary.track_id),
            first_detected_at=summary.first_seen,
            last_detected_at=summary.last_seen,
        )
        db.add(vehicle)
        vehicles_by_track[summary.track_id] = vehicle
    db.flush()

    violation_dir = output_dir / "violations"
    persisted_violations: list[Violation] = []
    persisted_keys: set[tuple[str, int]] = set()
    for event in violation_events:
        vehicle = vehicles_by_track.get(event.track_id)
        if vehicle is None:
            continue
        key = (event.violation_type, event.track_id)
        if key in persisted_keys:
            continue
        persisted_keys.add(key)

        evidence_path: str | None = None
        evidence_hash: str | None = None
        evidence = evidence_frames.get(key)
        if evidence is not None:
            violation_dir.mkdir(parents=True, exist_ok=True)
            image_file = violation_dir / f"{event.violation_type}_{event.track_id}.jpg"
            if cv2.imwrite(str(image_file), evidence[1], [cv2.IMWRITE_JPEG_QUALITY, 90]):
                evidence_path = to_storage_str(image_file)
                evidence_hash = hashlib.sha256(image_file.read_bytes()).hexdigest()

        seconds = (event.frame_number - 1) / fps if fps else 0.0
        video_timestamp = (
            f"{int(seconds // 3600):02d}:{int((seconds % 3600) // 60):02d}:"
            f"{seconds % 60:06.3f}"
        )
        payload = event.as_metadata()
        payload["event_seconds"] = round(seconds, 3)
        payload["evidence_sha256"] = evidence_hash
        persisted_violations.append(
            Violation(
                vehicle_id=vehicle.id,
                camera_id=camera.id,
                violation_type=event.violation_type,
                confidence_score=event.confidence,
                event_timestamp=event.last_seen,
                video_timestamp=video_timestamp,
                evidence_image=evidence_path,
                evidence_sha256=evidence_hash,
                verification_status="pending",
                observation_count=event.observations,
                metadata_json=payload,
            )
        )
    db.add_all(persisted_violations)

    if pending_logs:
        db.add_all(pending_logs)
        pending_logs.clear()

    track_payload = [
        {
            "track_id": summary.track_id,
            "vehicle_type": summary.label,
            "observations": summary.observations,
            "first_frame": summary.first_frame,
            "last_frame": summary.last_frame,
            "best_confidence": round(summary.best_confidence, 4),
            "mean_confidence": round(summary.mean_confidence, 4),
            "best_frame": summary.best_frame,
            "snapshot": snapshot_paths.get(summary.track_id),
        }
        for summary in summaries[:300]
    ]

    job.status = "completed"
    job.progress = 100.0
    job.processed_frames = processed
    job.total_frames = target_frames or processed
    job.output_path = to_storage_str(output_path)
    job.completed_at = utcnow()
    job.updated_at = utcnow()
    job.stats_json = {
        "stage": "completed",
        "width": width,
        "height": height,
        "output_format": output_suffix.lstrip("."),
        "source_total_frames": source_total,
        "frames_processed": processed,
        "video_fps": round(fps, 2),
        "output_fps": round(output_fps, 2),
        "video_duration_seconds": round(source_total / fps, 2) if source_total else None,
        "model_load_seconds": model_load_seconds,
        "processing_seconds": loop_seconds,
        "processing_fps": round(processed / loop_seconds, 2) if loop_seconds else None,
        "detections": total_detections,
        "vehicle_detections": total_vehicle_detections,
        "unique_tracks": len(summaries),
        "class_counts": dict(class_counts),
        "tracks": track_payload,
        "tracks_truncated": len(summaries) > len(track_payload),
        "violations": len(persisted_violations),
        "violation_types": dict(
            Counter(violation.violation_type for violation in persisted_violations)
        ),
        "verification": verifier.stats(),
        "detector": {
            "weights": settings.yolo_weights,
            "confidence": settings.detection_confidence,
            "tracker": settings.tracker_config,
            "device": settings.device,
            "image_size": settings.inference_size,
        },
    }
    db.commit()
    logger.info(
        "Job %s completed: %s frames, %s detections, %s tracks",
        job.id,
        processed,
        total_detections,
        len(summaries),
    )
