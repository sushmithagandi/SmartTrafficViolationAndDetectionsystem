"""Create all database tables. Run from the backend folder:

    python init_db.py
"""
import sys

from sqlalchemy import inspect

import app.models  # noqa: F401  (register all models)
from app.config import settings
from app.database import Base, engine


def main() -> int:
    print(f"Database: {settings.database_url.split('@')[-1]}")
    try:
        Base.metadata.create_all(bind=engine)
    except Exception as exc:
        print(f"ERROR: could not create tables: {exc}", file=sys.stderr)
        print("Check MySQL is running and backend/.env DATABASE_URL is correct.", file=sys.stderr)
        return 1

    tables = inspect(engine).get_table_names()
    print(f"OK - {len(tables)} tables available:")
    for table in sorted(tables):
        print(f"  - {table}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
