"""Database-derived analytics and the single- vs multi-frame comparison."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.database import get_db
from app.models import Camera, ProcessingJob, Vehicle, Violation
from app.models.user import User
from app.schemas.analytics import (
    AnalyticsDashboard,
    DailyPoint,
    TrendPoint,
    VerificationComparison,
    VerificationJob,
)
from app.schemas.violation import TypeCount, ViolationRead

router = APIRouter(prefix="/analytics", tags=["Analytics"])


def _today_start() -> datetime:
    return datetime.now(timezone.utc).replace(
        hour=0, minute=0, second=0, microsecond=0, tzinfo=None
    )


def _recent_violations(db: Session, limit: int = 5) -> list[ViolationRead]:
    rows = db.execute(
        select(Violation, Camera.camera_name, ProcessingJob.video_name, Vehicle)
        .outerjoin(Vehicle, Violation.vehicle_id == Vehicle.id)
        .outerjoin(Camera, Violation.camera_id == Camera.id)
        .outerjoin(ProcessingJob, Vehicle.job_id == ProcessingJob.id)
        .order_by(Violation.event_timestamp.desc(), Violation.id.desc())
        .limit(limit)
    ).all()
    result = []
    for violation, camera_name, video_name, vehicle in rows:
        result.append(
            ViolationRead(
                id=violation.id,
                violation_type=violation.violation_type,
                confidence_score=round(violation.confidence_score, 4),
                event_timestamp=violation.event_timestamp,
                video_timestamp=violation.video_timestamp,
                verification_status=violation.verification_status,
                observation_count=violation.observation_count,
                camera_id=violation.camera_id,
                camera_name=camera_name,
                vehicle_id=violation.vehicle_id,
                tracking_id=vehicle.tracking_id if vehicle else None,
                vehicle_type=vehicle.vehicle_type if vehicle else None,
                registration_number=vehicle.registration_number if vehicle else None,
                job_id=vehicle.job_id if vehicle else None,
                video_name=video_name,
                evidence_url=(
                    f"/api/violations/{violation.id}/evidence"
                    if violation.evidence_image
                    else None
                ),
                evidence_sha256=violation.evidence_sha256,
                review_notes=violation.review_notes,
                metadata=violation.metadata_json,
                created_at=violation.created_at,
            )
        )
    return result


@router.get("/dashboard", response_model=AnalyticsDashboard)
def dashboard(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> AnalyticsDashboard:
    type_rows = db.execute(
        select(Violation.violation_type, func.count(Violation.id))
        .group_by(Violation.violation_type)
        .order_by(func.count(Violation.id).desc())
    ).all()
    status_rows = db.execute(
        select(Violation.verification_status, func.count(Violation.id)).group_by(
            Violation.verification_status
        )
    ).all()
    job_rows = db.execute(
        select(ProcessingJob.status, func.count(ProcessingJob.id)).group_by(ProcessingJob.status)
    ).all()
    jobs = {row[0]: row[1] for row in job_rows}
    status_counts = {row[0]: row[1] for row in status_rows}

    return AnalyticsDashboard(
        vehicles=db.scalar(select(func.count(Vehicle.id))) or 0,
        violations=db.scalar(select(func.count(Violation.id))) or 0,
        pending=status_counts.get("pending", 0),
        today=db.scalar(
            select(func.count(Violation.id)).where(Violation.event_timestamp >= _today_start())
        )
        or 0,
        cameras=db.scalar(select(func.count(Camera.id))) or 0,
        completed_jobs=jobs.get("completed", 0),
        processing_jobs=jobs.get("processing", 0),
        by_type=[TypeCount(violation_type=row[0], count=row[1]) for row in type_rows],
        by_status=[{"status": row[0], "count": row[1]} for row in status_rows],
        recent_violations=_recent_violations(db),
    )


@router.get("/daily", response_model=list[DailyPoint])
def daily(
    days: int = Query(default=14, ge=1, le=90),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> list[DailyPoint]:
    start = _today_start() - timedelta(days=days - 1)
    violation_rows = db.execute(
        select(func.date(Violation.event_timestamp), func.count(Violation.id))
        .where(Violation.event_timestamp >= start)
        .group_by(func.date(Violation.event_timestamp))
    ).all()
    vehicle_rows = db.execute(
        select(func.date(Vehicle.first_detected_at), func.count(Vehicle.id))
        .where(Vehicle.first_detected_at >= start)
        .group_by(func.date(Vehicle.first_detected_at))
    ).all()
    violations = {str(row[0]): row[1] for row in violation_rows}
    vehicles = {str(row[0]): row[1] for row in vehicle_rows}

    result = []
    for offset in range(days):
        day = (start + timedelta(days=offset)).date().isoformat()
        result.append(
            DailyPoint(
                date=day,
                violations=violations.get(day, 0),
                vehicles=vehicles.get(day, 0),
            )
        )
    return result


@router.get("/by-type", response_model=list[TypeCount])
def by_type(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> list[TypeCount]:
    rows = db.execute(
        select(Violation.violation_type, func.count(Violation.id))
        .group_by(Violation.violation_type)
        .order_by(func.count(Violation.id).desc())
    ).all()
    return [TypeCount(violation_type=row[0], count=row[1]) for row in rows]


@router.get("/trends", response_model=list[TrendPoint])
def trends(
    days: int = Query(default=30, ge=1, le=180),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> list[TrendPoint]:
    start = _today_start() - timedelta(days=days - 1)
    rows = db.execute(
        select(
            func.date(Violation.event_timestamp),
            Violation.violation_type,
            func.count(Violation.id),
        )
        .where(Violation.event_timestamp >= start)
        .group_by(func.date(Violation.event_timestamp), Violation.violation_type)
        .order_by(func.date(Violation.event_timestamp))
    ).all()
    return [
        TrendPoint(date=str(row[0]), violation_type=row[1], count=row[2]) for row in rows
    ]


@router.get("/verification", response_model=VerificationComparison)
def verification_comparison(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> VerificationComparison:
    jobs = db.scalars(
        select(ProcessingJob)
        .where(ProcessingJob.status == "completed")
        .order_by(ProcessingJob.created_at.desc(), ProcessingJob.id.desc())
        .limit(limit)
    ).all()

    items: list[VerificationJob] = []
    totals = {
        "single_frame_triggers": 0,
        "multi_frame_events": 0,
        "suppressed_triggers": 0,
    }
    for job in jobs:
        stats = job.stats_json or {}
        verification = stats.get("verification") or {}
        single = verification.get("single_frame") or {}
        suppressed = verification.get("suppressed_triggers") or {}
        single_triggers = int(single.get("triggers", 0))
        multi_events = int(stats.get("violations", 0))
        suppressed_count = sum(int(value) for value in suppressed.values())
        items.append(
            VerificationJob(
                job_id=job.id,
                video_name=job.video_name,
                single_frame_triggers=single_triggers,
                multi_frame_events=multi_events,
                suppressed_triggers=suppressed_count,
                by_rule=single.get("by_rule") or {},
            )
        )
        totals["single_frame_triggers"] += single_triggers
        totals["multi_frame_events"] += multi_events
        totals["suppressed_triggers"] += suppressed_count

    # These are trigger/event counts, not accuracy metrics. Precision and recall
    # require ground-truth annotations and are intentionally not claimed here.
    totals["note"] = (
        "Counts only. Precision/recall require ground-truth annotation of held-out clips."
    )
    return VerificationComparison(jobs=items, totals=totals)
