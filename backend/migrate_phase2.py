"""Add the Phase 2 columns to an existing development MySQL database.

Fresh installations get the full schema from ``init_db.py`` (SQLAlchemy
``create_all``). This script is only needed for a database created during
Phase 1. It is additive and idempotent: existing columns/indexes are skipped.

Run from the backend folder:

    .venv\\Scripts\\python.exe migrate_phase2.py
"""
from __future__ import annotations

from sqlalchemy import inspect, text

from app.database import engine


def _columns(inspector, table: str) -> set[str]:
    return {column["name"] for column in inspector.get_columns(table)}


def _indexes(inspector, table: str) -> set[str]:
    return {index["name"] for index in inspector.get_indexes(table)}


def _foreign_keys(inspector, table: str) -> set[str]:
    return {fk["name"] for fk in inspector.get_foreign_keys(table) if fk.get("name")}


def _execute(conn, label: str, statement: str) -> None:
    conn.execute(text(statement))
    print(f"  + {label}")


def main() -> int:
    if engine.dialect.name != "mysql":
        print(f"Dialect is {engine.dialect.name!r}; create_all handles the schema. Nothing to do.")
        return 0

    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    required = {"processing_jobs", "vehicles", "detection_logs", "cameras"}
    missing = required - tables
    if missing:
        print(f"ERROR: missing tables {sorted(missing)}. Run init_db.py first.")
        return 1

    print("Applying Phase 2 schema updates (idempotent)...")

    with engine.begin() as conn:
        # --- processing_jobs -------------------------------------------------
        inspector = inspect(engine)
        columns = _columns(inspector, "processing_jobs")
        if "camera_id" not in columns:
            _execute(conn, "processing_jobs.camera_id", "ALTER TABLE processing_jobs ADD COLUMN camera_id INT NULL")
        if "source_path" not in columns:
            _execute(conn, "processing_jobs.source_path", "ALTER TABLE processing_jobs ADD COLUMN source_path VARCHAR(512) NULL")
        if "output_path" not in columns:
            _execute(conn, "processing_jobs.output_path", "ALTER TABLE processing_jobs ADD COLUMN output_path VARCHAR(512) NULL")
        if "stats_json" not in columns:
            _execute(conn, "processing_jobs.stats_json", "ALTER TABLE processing_jobs ADD COLUMN stats_json JSON NULL")
        if "updated_at" not in columns:
            _execute(conn, "processing_jobs.updated_at", "ALTER TABLE processing_jobs ADD COLUMN updated_at DATETIME NULL")
            conn.execute(text("UPDATE processing_jobs SET updated_at = UTC_TIMESTAMP() WHERE updated_at IS NULL"))
            conn.execute(text("ALTER TABLE processing_jobs MODIFY COLUMN updated_at DATETIME NOT NULL"))

        inspector = inspect(engine)
        indexes = _indexes(inspector, "processing_jobs")
        if "ix_processing_jobs_camera_id" not in indexes:
            _execute(conn, "index on processing_jobs.camera_id", "CREATE INDEX ix_processing_jobs_camera_id ON processing_jobs (camera_id)")
        if "fk_processing_jobs_camera_id" not in _foreign_keys(inspector, "processing_jobs"):
            _execute(conn, "FK processing_jobs.camera_id", "ALTER TABLE processing_jobs ADD CONSTRAINT fk_processing_jobs_camera_id FOREIGN KEY (camera_id) REFERENCES cameras(id) ON DELETE SET NULL")

        # --- vehicles --------------------------------------------------------
        inspector = inspect(engine)
        columns = _columns(inspector, "vehicles")
        if "job_id" not in columns:
            _execute(conn, "vehicles.job_id", "ALTER TABLE vehicles ADD COLUMN job_id INT NULL")
        if "snapshot_path" not in columns:
            _execute(conn, "vehicles.snapshot_path", "ALTER TABLE vehicles ADD COLUMN snapshot_path VARCHAR(512) NULL")

        inspector = inspect(engine)
        indexes = _indexes(inspector, "vehicles")
        if "ix_vehicles_job_id" not in indexes:
            _execute(conn, "index on vehicles.job_id", "CREATE INDEX ix_vehicles_job_id ON vehicles (job_id)")
        if "fk_vehicles_job_id" not in _foreign_keys(inspector, "vehicles"):
            _execute(conn, "FK vehicles.job_id", "ALTER TABLE vehicles ADD CONSTRAINT fk_vehicles_job_id FOREIGN KEY (job_id) REFERENCES processing_jobs(id) ON DELETE CASCADE")

        # --- detection_logs --------------------------------------------------
        inspector = inspect(engine)
        columns = _columns(inspector, "detection_logs")
        if "job_id" not in columns:
            _execute(conn, "detection_logs.job_id", "ALTER TABLE detection_logs ADD COLUMN job_id INT NULL")

        inspector = inspect(engine)
        indexes = _indexes(inspector, "detection_logs")
        if "ix_detection_logs_job_id" not in indexes:
            _execute(conn, "index on detection_logs.job_id", "CREATE INDEX ix_detection_logs_job_id ON detection_logs (job_id)")
        if "fk_detection_logs_job_id" not in _foreign_keys(inspector, "detection_logs"):
            _execute(conn, "FK detection_logs.job_id", "ALTER TABLE detection_logs ADD CONSTRAINT fk_detection_logs_job_id FOREIGN KEY (job_id) REFERENCES processing_jobs(id) ON DELETE CASCADE")

    print("Phase 2 schema is up to date.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
