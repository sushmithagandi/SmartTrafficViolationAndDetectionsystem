def test_first_user_is_admin(registered_admin):
    assert registered_admin["role"] == "admin"
    assert "password" not in registered_admin
    assert "password_hash" not in registered_admin


def test_duplicate_email_rejected(client, admin_credentials, registered_admin):
    response = client.post("/api/auth/register", json={**admin_credentials, "role": "viewer"})
    assert response.status_code == 403


def test_login_and_me(client, admin_credentials, registered_admin):
    login = client.post(
        "/api/auth/login",
        json={"email": admin_credentials["email"], "password": admin_credentials["password"]},
    )
    assert login.status_code == 200, login.text
    token = login.json()["access_token"]

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == admin_credentials["email"]


def test_wrong_password_rejected(client, admin_credentials, registered_admin):
    login = client.post(
        "/api/auth/login",
        json={"email": admin_credentials["email"], "password": "WrongPassword123!"},
    )
    assert login.status_code == 401


def test_me_requires_token(client):
    assert client.get("/api/auth/me").status_code == 401


def test_admin_can_create_reviewer_and_role_is_enforced(client, admin_headers):
    payload = {
        "name": "Review User",
        "email": "reviewer@example.com",
        "password": "ReviewPass123!",
        "role": "reviewer",
    }
    created = client.post("/api/auth/register", json=payload, headers=admin_headers)
    assert created.status_code == 201, created.text
    assert created.json()["role"] == "reviewer"

    login = client.post(
        "/api/auth/login",
        json={"email": payload["email"], "password": payload["password"]},
    )
    assert login.status_code == 200
    reviewer_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    forbidden = client.post(
        "/api/auth/register",
        json={**payload, "email": "someone-else@example.com"},
        headers=reviewer_headers,
    )
    assert forbidden.status_code == 403


def test_invalid_token_rejected(client):
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer not-a-jwt"}).status_code == 401
