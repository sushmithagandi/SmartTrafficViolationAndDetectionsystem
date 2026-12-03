"""Create a local development administrator through the real API.

Run while the backend is on http://127.0.0.1:8000:
    backend\\.venv\\Scripts\\python.exe tools\\create_dev_admin.py

The generated password is saved to tools/dev-admin-credentials.txt (gitignored).
"""
from __future__ import annotations

import secrets
import sys
from pathlib import Path

import httpx

BASE = "http://127.0.0.1:8000/api"
CREDENTIALS = Path(__file__).resolve().parent / "dev-admin-credentials.txt"


def main() -> int:
    if CREDENTIALS.exists():
        print(f"Credentials already exist: {CREDENTIALS}")
        print("Delete that file and the matching DB user if you want to recreate it.")
        return 0

    email = "admin@smarttraffic.com"
    password = secrets.token_urlsafe(12)
    payload = {"name": "System Administrator", "email": email, "password": password, "role": "admin"}

    try:
        with httpx.Client(timeout=20) as client:
            register = client.post(f"{BASE}/auth/register", json=payload)
            if register.status_code != 201:
                print(f"Register failed ({register.status_code}): {register.text}", file=sys.stderr)
                return 1

            login = client.post(f"{BASE}/auth/login", json={"email": email, "password": password})
            if login.status_code != 200:
                print(f"Login failed ({login.status_code}): {login.text}", file=sys.stderr)
                return 1

            token = login.json()["access_token"]
            me = client.get(f"{BASE}/auth/me", headers={"Authorization": f"Bearer {token}"})
            if me.status_code != 200:
                print(f"Token check failed ({me.status_code}): {me.text}", file=sys.stderr)
                return 1
    except httpx.RequestError as exc:
        print(f"Cannot reach the API: {exc}", file=sys.stderr)
        return 1

    CREDENTIALS.write_text(
        "# Local development login. Keep private and never commit.\n"
        f"email={email}\n"
        f"password={password}\n",
        encoding="utf-8",
    )
    print(f"Admin created and JWT flow verified: {email}")
    print(f"Credentials saved to {CREDENTIALS}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
