"""Create an administrator account.

Usage:
    python create_admin.py --name "Admin" --email admin@example.com
    python create_admin.py --name "Admin" --email admin@example.com --password "..."
"""
import argparse
import getpass
import sys

from sqlalchemy import select

import app.models  # noqa: F401
from app.core.security import hash_password
from app.database import Base, SessionLocal, engine
from app.models.user import User


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Create an admin user")
    parser.add_argument("--name", default="System Administrator")
    parser.add_argument("--email", required=True)
    parser.add_argument("--password", help="Omit to be prompted securely")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    Base.metadata.create_all(bind=engine)

    password = args.password or getpass.getpass("Admin password (min 8 chars): ")
    if len(password) < 8:
        print("ERROR: password must be at least 8 characters", file=sys.stderr)
        return 1
    if len(password.encode("utf-8")) > 72:
        print("ERROR: password must not exceed 72 bytes", file=sys.stderr)
        return 1

    email = args.email.lower().strip()
    with SessionLocal() as db:
        if db.scalar(select(User).where(User.email == email)):
            print(f"ERROR: user {email} already exists", file=sys.stderr)
            return 1
        user = User(
            name=args.name.strip(),
            email=email,
            password_hash=hash_password(password),
            role="admin",
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        print(f"Created admin id={user.id} email={user.email}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
