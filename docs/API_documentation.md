# API Documentation — Phase 1

**Base URL:** `http://127.0.0.1:8000`  
**API prefix:** `/api`  
**Interactive docs:** `/docs` (Swagger UI) · `/redoc`  
**OpenAPI JSON:** `/openapi.json`

All request/response bodies are JSON unless stated otherwise. Timestamps are UTC ISO-8601.

---

## 1. Authentication model

- `POST /api/auth/register` creates the **first** account as `admin`.
- After at least one user exists, registration requires an `admin` bearer token.
- `POST /api/auth/login` returns a signed JWT.
- Send it as:

```http
Authorization: Bearer <access_token>
```

Token payload: `sub` (user id), `role`, `iat`, `exp`. Default lifetime: 60 minutes
(`ACCESS_TOKEN_EXPIRE_MINUTES`).

Roles: `admin`, `reviewer`, `viewer`.

---

## 2. Endpoints

### 2.1 `GET /`

Public app metadata.

**200**

```json
{
  "name": "Smart Traffic Violation Detection System",
  "version": "1.0.0",
  "docs": "/docs",
  "health": "/api/health"
}
```

---

### 2.2 `GET /api/health`

Public liveness and database probe.

**200 — healthy**

```json
{
  "status": "ok",
  "app": "Smart Traffic Violation Detection System",
  "environment": "development",
  "database": "connected",
  "timestamp": "2026-12-03T13:16:15.534750Z"
}
```

**200 — database unavailable** (API is still alive)

```json
{
  "status": "degraded",
  "app": "Smart Traffic Violation Detection System",
  "environment": "development",
  "database": "unavailable",
  "timestamp": "2026-12-03T13:20:00.000000Z"
}
```

No credentials or internal error details are returned.

---

### 2.3 `POST /api/auth/register`

Create a user.

- If **no users exist**: the request is accepted and the account is forced to `admin`
  regardless of the submitted role.
- If users exist: requires an admin bearer token; `role` is honoured.

**Request**

```json
{
  "name": "System Administrator",
  "email": "admin@example.com",
  "password": "AdminPass123!",
  "role": "admin"
}
```

**Validation**

| Field | Rule |
|---|---|
| `name` | 2–120 characters, whitespace normalised |
| `email` | Valid email, stored lowercase |
| `password` | 8–72 bytes |
| `role` | `admin` / `reviewer` / `viewer` |

**201**

```json
{
  "id": 1,
  "name": "System Administrator",
  "email": "admin@example.com",
  "role": "admin",
  "created_at": "2026-12-03T13:16:00Z"
}
```

**Errors**

| Code | Meaning |
|---|---|
| 403 | Users exist and caller is not an admin |
| 409 | Email already registered |
| 422 | Validation error (including password > 72 bytes) |

---

### 2.4 `POST /api/auth/login`

**Request**

```json
{
  "email": "admin@example.com",
  "password": "AdminPass123!"
}
```

**200**

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer",
  "expires_in": 3600,
  "user": {
    "id": 1,
    "name": "System Administrator",
    "email": "admin@example.com",
    "role": "admin",
    "created_at": "2026-12-03T13:16:00Z"
  }
}
```

**401**

```json
{ "detail": "Incorrect email or password" }
```

The message is identical for unknown email and wrong password to reduce account enumeration.

---

### 2.5 `POST /api/auth/token`

OAuth2 password form endpoint used by Swagger's **Authorize** button. Not shown in the
public schema.

Form fields: `username` (email), `password`, optional `grant_type=password`,
`scope=""`.

---

### 2.6 `GET /api/auth/me`

Requires bearer token.

**200**

```json
{
  "id": 1,
  "name": "System Administrator",
  "email": "admin@example.com",
  "role": "admin",
  "created_at": "2026-12-03T13:16:00Z"
}
```

**401** invalid/expired/missing token.

---

## 3. cURL / PowerShell examples

### Login and call `/me` (PowerShell)

```powershell
$loginBody = @{
  email    = "admin@example.com"
  password = "AdminPass123!"
} | ConvertTo-Json

$login = Invoke-RestMethod `
  -Method Post `
  -Uri http://127.0.0.1:8000/api/auth/login `
  -ContentType 'application/json' `
  -Body $loginBody

$headers = @{ Authorization = "Bearer $($login.access_token)" }
Invoke-RestMethod -Uri http://127.0.0.1:8000/api/auth/me -Headers $headers
```

### cURL

```bash
TOKEN=$(curl -s -X POST http://127.0.0.1:8000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"AdminPass123!"}' \
  | python -c "import sys,json;print(json.load(sys.stdin)['access_token'])")

curl -s http://127.0.0.1:8000/api/auth/me -H "Authorization: Bearer $TOKEN"
```

---

## 4. Error format

FastAPI validation errors:

```json
{
  "detail": [
    {
      "type": "value_error",
      "loc": ["body", "email"],
      "msg": "value is not a valid email address",
      "input": "not-an-email"
    }
  ]
}
```

Business errors:

```json
{ "detail": "Only an administrator can create additional users" }
```

---

## 5. Security notes

- Passwords are bcrypt-hashed (cost 12) and never returned.
- Login failures do not reveal whether the email exists.
- All future evidence and violation routes will require authentication.
- Uploads will be limited by size and extension, with generated filenames.
- CORS is restricted via `CORS_ORIGINS`.
- Do not use the development `SECRET_KEY` in production.

---

## 6. Endpoints planned for later phases

These are not implemented yet; they will be added and tested phase by phase.

| Area | Endpoints |
|---|---|
| Videos | `POST /api/videos/upload`, `POST /api/videos/process`, `GET /api/videos/jobs`, `GET /api/videos/jobs/{id}`, `DELETE /api/videos/{id}` |
| Vehicles | `GET /api/vehicles`, `GET /api/vehicles/{id}` |
| Violations | `GET /api/violations`, `GET /api/violations/{id}`, `GET /api/violations/summary`, `PATCH /api/violations/{id}/review` |
| Analytics | `GET /api/analytics/dashboard`, `/daily`, `/by-type`, `/trends` |
| Evidence | `GET /api/evidence/{violation_id}`, `/image`, `/video` |
| Live | WebSocket processing telemetry and violation alerts |

The frontend module screens remain honest placeholders until their APIs are live.
