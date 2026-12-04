"""FastAPI application entry point."""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import update

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.routes import (
    analytics_router,
    auth_router,
    cameras_router,
    health_router,
    vehicles_router,
    videos_router,
    violations_router,
)
from app.services import job_manager

logging.basicConfig(
    level=logging.DEBUG if settings.debug else logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


def _recover_interrupted_jobs() -> None:
    """A crash/restart must not leave a job stuck in 'processing' forever."""
    from datetime import datetime, timezone

    from app.models import ProcessingJob

    db = SessionLocal()
    try:
        result = db.execute(
            update(ProcessingJob)
            .where(ProcessingJob.status == "processing")
            .values(
                status="failed",
                error_message="Processing was interrupted by an API restart. Start the job again.",
                completed_at=datetime.now(timezone.utc),
            )
        )
        db.commit()
        if result.rowcount:
            logger.warning("Marked %s interrupted video job(s) as failed", result.rowcount)
    except Exception:
        db.rollback()
        logger.warning("Could not recover interrupted video jobs", exc_info=True)
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings.upload_path.mkdir(parents=True, exist_ok=True)
    settings.evidence_path.mkdir(parents=True, exist_ok=True)
    settings.evidence_path.joinpath("jobs").mkdir(parents=True, exist_ok=True)

    if settings.auto_create_tables:
        import app.models  # noqa: F401  (register all ORM models)

        try:
            Base.metadata.create_all(bind=engine)
            logger.info("Database tables verified/created")
            _recover_interrupted_jobs()
        except Exception:
            logger.exception(
                "Could not create database tables. Check that MySQL is running "
                "and DATABASE_URL in backend/.env is correct."
            )
    logger.info("%s started (env=%s)", settings.app_name, settings.app_env)
    yield
    job_manager.shutdown()
    logger.info("%s stopped", settings.app_name)


app = FastAPI(
    title=settings.app_name,
    version="2.0.0",
    description=(
        "AI-assisted traffic violation detection, multi-frame verification and "
        "administrative review. Detections are potential violations and require "
        "authorised human review."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router, prefix=settings.api_v1_prefix)
app.include_router(auth_router, prefix=settings.api_v1_prefix)
app.include_router(cameras_router, prefix=settings.api_v1_prefix)
app.include_router(videos_router, prefix=settings.api_v1_prefix)
app.include_router(vehicles_router, prefix=settings.api_v1_prefix)
app.include_router(violations_router, prefix=settings.api_v1_prefix)
app.include_router(analytics_router, prefix=settings.api_v1_prefix)


@app.get("/", tags=["Root"])
def root() -> dict:
    return {
        "name": settings.app_name,
        "version": "2.0.0",
        "docs": "/docs",
        "health": f"{settings.api_v1_prefix}/health",
    }
