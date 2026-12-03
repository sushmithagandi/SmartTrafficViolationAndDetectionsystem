from sqlalchemy import inspect, select

from app.database import SessionLocal, engine
from app.models.user import User

EXPECTED_TABLES = {
    "users",
    "cameras",
    "vehicles",
    "violations",
    "detection_logs",
    "review_history",
    "processing_jobs",
}


def test_all_expected_tables_exist():
    tables = set(inspect(engine).get_table_names())
    assert EXPECTED_TABLES.issubset(tables)


def test_passwords_are_hashed(registered_admin):
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == registered_admin["email"]))
        assert user is not None
        assert user.password_hash != "AdminPass123!"
        assert user.password_hash.startswith("$2")
