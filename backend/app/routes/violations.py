"""Violation records, evidence and human review workflow."""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session
from starlette.responses import Response

from app.config import settings
from app.core.deps import get_current_user, get_current_user_media, require_roles
from app.database import get_db
from app.models import Camera, ProcessingJob, ReviewHistory, User, Vehicle, Violation
from app.schemas.violation import (
    ReviewCreate,
    ReviewRead,
    StatusCount,
    TypeCount,
    ViolationDetail,
    ViolationList,
    ViolationRead,
    ViolationSummary,
)
from app.utils.files import range_file_response
from app.utils.storage import ensure_allowed_media, resolve_storage_path

router = APIRouter(prefix="/violations", tags=["Violations"])

VALID_STATUSES = {"pending", "verified", "rejected"}


def _media_url(violation: Violation) -> str | None:
    if not violation.evidence_image:
        return None
    return f"{settings.api_v1_prefix}/violations/{violation.id}/evidence"


def _violation_read(
    violation: Violation,
    camera_name: str | None,
    video_name: str | None,
    vehicle: Vehicle | None,
) -> ViolationRead:
    return ViolationRead(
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
        evidence_url=_media_url(violation),
        evidence_sha256=violation.evidence_sha256,
        review_notes=violation.review_notes,
        metadata=violation.metadata_json,
        created_at=violation.created_at,
    )


def _get_violation(db: Session, violation_id: int) -> Violation:
    violation = db.get(Violation, violation_id)
    if violation is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Violation not found")
    return violation


def _detail(db: Session, violation: Violation) -> ViolationDetail:
    vehicle = db.get(Vehicle, violation.vehicle_id)
    camera = db.get(Camera, violation.camera_id)
    job = db.get(ProcessingJob, vehicle.job_id) if vehicle and vehicle.job_id else None

    review_rows = db.execute(
        select(ReviewHistory, User.name, User.role)
        .outerjoin(User, ReviewHistory.reviewer_id == User.id)
        .where(ReviewHistory.violation_id == violation.id)
        .order_by(ReviewHistory.reviewed_at.desc(), ReviewHistory.id.desc())
    ).all()

    base = _violation_read(
        violation,
        camera.camera_name if camera else None,
        job.video_name if job else None,
        vehicle,
    )
    return ViolationDetail(
        **base.model_dump(),
        snapshot_url=(
            f"{settings.api_v1_prefix}/vehicles/{vehicle.id}/snapshot"
            if vehicle and vehicle.snapshot_path
            else None
        ),
        reviews=[
            ReviewRead(
                id=item.id,
                previous_status=item.previous_status,
                new_status=item.new_status,
                comments=item.comments,
                reviewed_at=item.reviewed_at,
                reviewer_name=name,
                reviewer_role=role,
            )
            for item, name, role in review_rows
        ],
    )


@router.get("", response_model=ViolationList)
def list_violations(
    limit: int = Query(default=25, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    violation_type: str | None = Query(default=None),
    review_status: str | None = Query(default=None, alias="status"),
    camera_id: int | None = Query(default=None),
    job_id: int | None = Query(default=None),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    search: str | None = Query(default=None, max_length=60),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> ViolationList:
    filters = []
    if violation_type:
        filters.append(Violation.violation_type == violation_type)
    if review_status:
        filters.append(Violation.verification_status == review_status)
    if camera_id is not None:
        filters.append(Violation.camera_id == camera_id)
    if date_from is not None:
        filters.append(Violation.event_timestamp >= date_from)
    if date_to is not None:
        filters.append(Violation.event_timestamp <= date_to)

    stmt = (
        select(Violation, Camera.camera_name, ProcessingJob.video_name, Vehicle)
        .outerjoin(Vehicle, Violation.vehicle_id == Vehicle.id)
        .outerjoin(Camera, Violation.camera_id == Camera.id)
        .outerjoin(ProcessingJob, Vehicle.job_id == ProcessingJob.id)
    )
    count_stmt = select(func.count(Violation.id)).select_from(Violation).outerjoin(
        Vehicle, Violation.vehicle_id == Vehicle.id
    )
    if job_id is not None:
        filters.append(Vehicle.job_id == job_id)
    if search:
        term = search.strip()
        if term.isdigit():
            filters.append(
                or_(
                    Vehicle.tracking_id == int(term),
                    Vehicle.registration_number.ilike(f"%{term}%"),
                )
            )
        else:
            filters.append(
                or_(
                    Violation.violation_type.ilike(f"%{term}%"),
                    Vehicle.registration_number.ilike(f"%{term}%"),
                )
            )

    stmt = stmt.where(*filters)
    count_stmt = count_stmt.where(*filters)
    rows = db.execute(
        stmt.order_by(Violation.event_timestamp.desc(), Violation.id.desc())
        .offset(offset)
        .limit(limit)
    ).all()

    return ViolationList(
        items=[
            _violation_read(violation, camera_name, video_name, vehicle)
            for violation, camera_name, video_name, vehicle in rows
        ],
        total=db.scalar(count_stmt) or 0,
        limit=limit,
        offset=offset,
    )


@router.get("/summary", response_model=ViolationSummary)
def violation_summary(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> ViolationSummary:
    today_start = datetime.now(timezone.utc).replace(
        hour=0, minute=0, second=0, microsecond=0, tzinfo=None
    )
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
    status_counts = {row[0]: row[1] for row in status_rows}

    return ViolationSummary(
        total=db.scalar(select(func.count(Violation.id))) or 0,
        pending=status_counts.get("pending", 0),
        verified=status_counts.get("verified", 0),
        rejected=status_counts.get("rejected", 0),
        today=db.scalar(
            select(func.count(Violation.id)).where(Violation.event_timestamp >= today_start)
        )
        or 0,
        by_type=[TypeCount(violation_type=row[0], count=row[1]) for row in type_rows],
        by_status=[StatusCount(status=row[0], count=row[1]) for row in status_rows],
    )


@router.get("/{violation_id}", response_model=ViolationDetail)
def get_violation(
    violation_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> ViolationDetail:
    return _detail(db, _get_violation(db, violation_id))


@router.get("/{violation_id}/evidence")
def get_violation_evidence(
    violation_id: int,
    request: Request,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user_media),
) -> Response:
    violation = _get_violation(db, violation_id)
    if not violation.evidence_image:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Evidence image not found")
    try:
        path = ensure_allowed_media(resolve_storage_path(violation.evidence_image))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invalid evidence path") from exc
    if not path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Evidence file is missing")
    return range_file_response(request, path, media_type="image/jpeg")


@router.patch("/{violation_id}/review", response_model=ViolationDetail)
def review_violation(
    violation_id: int,
    payload: ReviewCreate,
    db: Session = Depends(get_db),
    reviewer: User = Depends(require_roles("admin", "reviewer")),
) -> ViolationDetail:
    if payload.status not in VALID_STATUSES:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid review status")

    violation = _get_violation(db, violation_id)
    if violation.verification_status == payload.status:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Violation is already {payload.status}",
        )

    history = ReviewHistory(
        violation_id=violation.id,
        reviewer_id=reviewer.id,
        previous_status=violation.verification_status,
        new_status=payload.status,
        comments=(payload.comments or "").strip() or None,
    )
    violation.verification_status = payload.status
    violation.review_notes = history.comments
    db.add(history)
    db.commit()
    db.refresh(violation)
    return _detail(db, violation)
