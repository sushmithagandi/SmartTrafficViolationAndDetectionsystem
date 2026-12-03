"""SQLAlchemy engine, session factory and declarative base."""
from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import settings

engine_kwargs: dict = {
    "pool_pre_ping": True,
    "echo": settings.debug and settings.app_env == "local-debug-sql",
}

# SQLite is supported only as a temporary local fallback for development/tests.
# The project database is MySQL (smart_traffic_db).
if settings.database_url.startswith("sqlite"):
    engine_kwargs.update(
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

engine = create_engine(settings.database_url, **engine_kwargs)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator:
    """FastAPI dependency: yields one DB session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
