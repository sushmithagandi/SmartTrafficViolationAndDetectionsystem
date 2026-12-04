"""Pytest fixtures: isolated in-memory SQLite database and API client."""
import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

os.environ["DATABASE_URL"] = "sqlite://"
os.environ["SECRET_KEY"] = "test-secret-key-not-for-production"
os.environ["AUTO_CREATE_TABLES"] = "true"
os.environ["APP_ENV"] = "test"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="session")
def admin_credentials():
    return {
        "name": "Test Administrator",
        "email": "admin@example.com",
        "password": "AdminPass123!",
    }


@pytest.fixture(scope="session")
def registered_admin(client, admin_credentials):
    response = client.post("/api/auth/register", json={**admin_credentials, "role": "viewer"})
    assert response.status_code == 201, response.text
    return response.json()


@pytest.fixture(scope="session")
def admin_token(client, admin_credentials, registered_admin):
    login = client.post(
        "/api/auth/login",
        json={"email": admin_credentials["email"], "password": admin_credentials["password"]},
    )
    assert login.status_code == 200, login.text
    return login.json()["access_token"]


@pytest.fixture(scope="session")
def admin_headers(client, admin_credentials, registered_admin):
    login = client.post(
        "/api/auth/login",
        json={"email": admin_credentials["email"], "password": admin_credentials["password"]},
    )
    assert login.status_code == 200, login.text
    token = login.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
