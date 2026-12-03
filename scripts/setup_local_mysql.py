"""One-time setup for the portable local MySQL instance.

- Sets a random root password (only if root still has an empty password).
- Creates database smart_traffic_db.
- Creates a least-privilege user traffic_user for the application.
- Writes backend/.env with random SECRET_KEY and DATABASE_URL.

Run from the project root with the backend virtualenv:
    backend\\.venv\\Scripts\\python.exe scripts\\setup_local_mysql.py
"""
from __future__ import annotations

import secrets
import sys
from pathlib import Path

import pymysql
from pymysql.err import OperationalError

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
ENV_PATH = BACKEND_DIR / ".env"
ENV_EXAMPLE = BACKEND_DIR / ".env.example"
ROOT_CREDENTIALS = PROJECT_ROOT / "tools" / "mysql" / "root-credentials.txt"

DB_NAME = "smart_traffic_db"
APP_USER = "traffic_user"
APP_HOSTS = ("localhost", "127.0.0.1")


def connect(password: str = ""):
    return pymysql.connect(
        host="127.0.0.1",
        port=3306,
        user="root",
        password=password,
        autocommit=True,
        connect_timeout=10,
    )


def main() -> int:
    if not ENV_EXAMPLE.exists():
        print(f"ERROR: {ENV_EXAMPLE} not found", file=sys.stderr)
        return 1

    existing_root = ""
    if ROOT_CREDENTIALS.exists():
        for line in ROOT_CREDENTIALS.read_text(encoding="utf-8").splitlines():
            if line.startswith("root_password="):
                existing_root = line.split("=", 1)[1].strip()

    conn = None
    root_password = existing_root
    for candidate in ([existing_root] if existing_root else []) + [""]:
        try:
            conn = connect(candidate)
            root_password = candidate
            break
        except OperationalError:
            continue

    if conn is None:
        print(
            "ERROR: cannot log in as root. If setup already ran, use the password in "
            f"{ROOT_CREDENTIALS}.",
            file=sys.stderr,
        )
        return 1

    app_password = secrets.token_urlsafe(32)
    new_root_password = root_password

    with conn.cursor() as cur:
        if not root_password:
            new_root_password = secrets.token_urlsafe(32)
            cur.execute("ALTER USER 'root'@'localhost' IDENTIFIED BY %s", (new_root_password,))
            ROOT_CREDENTIALS.write_text(
                "# Local development only. Keep this file private and never commit it.\n"
                f"root_password={new_root_password}\n",
                encoding="utf-8",
            )
            print(f"Root password set and saved to {ROOT_CREDENTIALS}")

        cur.execute(
            f"CREATE DATABASE IF NOT EXISTS `{DB_NAME}` "
            "CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
        )

        for host in APP_HOSTS:
            cur.execute(
                f"CREATE USER IF NOT EXISTS %s@%s IDENTIFIED BY %s",
                (APP_USER, host, app_password),
            )
            cur.execute(f"ALTER USER %s@%s IDENTIFIED BY %s", (APP_USER, host, app_password))
            cur.execute(f"GRANT ALL PRIVILEGES ON `{DB_NAME}`.* TO %s@%s", (APP_USER, host))

        cur.execute("FLUSH PRIVILEGES")

    conn.close()

    # Write backend/.env from the example, preserving all documented options.
    example = ENV_EXAMPLE.read_text(encoding="utf-8")
    values = {
        "SECRET_KEY": secrets.token_urlsafe(48),
        "DATABASE_URL": (
            f"mysql+pymysql://{APP_USER}:{app_password}@127.0.0.1:3306/{DB_NAME}"
        ),
        "APP_ENV": "development",
        "DEBUG": "true",
        "AUTO_CREATE_TABLES": "true",
    }

    lines: list[str] = []
    replaced: set[str] = set()
    for line in example.splitlines():
        key = line.split("=", 1)[0].strip() if "=" in line and not line.strip().startswith("#") else None
        if key in values:
            lines.append(f"{key}={values[key]}")
            replaced.add(key)
        else:
            lines.append(line)

    for key, value in values.items():
        if key not in replaced:
            lines.append(f"{key}={value}")

    ENV_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")

    print("OK: MySQL database and application user are ready.")
    print(f"  database : {DB_NAME}")
    print(f"  app user : {APP_USER}@localhost / 127.0.0.1")
    print(f"  env file : {ENV_PATH}")
    print("  (passwords are stored only in gitignored local files)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
