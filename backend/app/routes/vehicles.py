"""Vehicle records produced by the tracking pipeline."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session
from starlette.responses import Response

from app.config import settings
from app.core.deps import get_current_user, get_current_user_media
from app.database import get_db
from app.models import Camera, ProcessingJob, Vehicle
from app.models.user import User
from app.schemas.vehicle import VehicleList, VehicleRead
from app.utils.files import range_file_response
from app.utils.storage import ensure_allowed_media, resolve_storage_path

router = APIRouter(prefix="/vehicles", tags=["Vehicles"])


def _vehicle_read(
    vehicle: Vehicle,
    video_name: str | None,
    camera_name: str | None,
) -> VehicleRead:
    return VehicleRead(
        id=vehicle.id,
        tracking_id=vehicle.tracking_id,
        vehicle_type=vehicle.vehicle_type,
        registration_number=vehicle.registration_number,
        job_id=vehicle.job_id,
        video_name=video_name,
        camera_name=camera_name,
        snapshot_url=(
            f"{settings.api_v1_prefix}/vehicles/{vehicle.id}/snapshot"
            if vehicle.snapshot_path
            else None
        ),
        first_detected_at=vehicle.first_detected_at,
        last_detected_at=vehicle.last_detected_at,
    )


@router.get("", response_model=VehicleList)
def list_vehicles(
    limit: int = Query(default=25, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    job_id: int | None = Query(default=None),
    vehicle_type: str | None = Query(default=None),
    search: str | None = Query(default=None, max_length=40),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> VehicleList:
    filters = []
    if job_id is not None:
        filters.append(Vehicle.job_id == job_id)
    if vehicle_type:
        filters.append(Vehicle.vehicle_type == vehicle_type)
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
                    Vehicle.vehicle_type.ilike(f"%{term}%"),
                    Vehicle.registration_number.ilike(f"%{term}%"),
                )
            )

    rows = db.execute(
        select(Vehicle, ProcessingJob.video_name, Camera.camera_name)
        .outerjoin(ProcessingJob, Vehicle.job_id == ProcessingJob.id)
        .outerjoin(Camera, ProcessingJob.camera_id == Camera.id)
        .where(*filters)
        .order_by(Vehicle.last_detected_at.desc(), Vehicle.id.desc())
        .offset(offset)
        .limit(limit)
    ).all()

    total = db.scalar(select(func.count(Vehicle.id)).where(*filters)) or 0
    return VehicleList(
        items=[_vehicle_read(vehicle, video_name, camera_name) for vehicle, video_name, camera_name in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{vehicle_id}/snapshot")
def get_vehicle_snapshot(
    vehicle_id: int,
    request: Request,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user_media),
) -> Response:
    vehicle = db.get(Vehicle, vehicle_id)
    if vehicle is None or not vehicle.snapshot_path:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Snapshot not found")
    try:
        path = ensure_allowed_media(resolve_storage_path(vehicle.snapshot_path))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invalid snapshot path") from exc
    if not path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Snapshot file is missing")
    return range_file_response(request, path, media_type="image/jpeg")
