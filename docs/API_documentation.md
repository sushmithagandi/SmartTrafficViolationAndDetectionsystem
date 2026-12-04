# API Documentation — Phases 1–2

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

## 3. Video pipeline endpoints (Phase 2)

All video routes require a bearer token unless noted. Media routes also accept
`?token=<jwt>` because `<video>` and `<img>` cannot send an `Authorization` header.

### 3.1 `POST /api/videos/upload`

Role: `admin` or `reviewer`. Multipart form:

| Field | Type | Required | Notes |
|---|---|---|---|
| `file` | file | Yes | MP4/AVI/MOV/MKV/WEBM; must be non-empty and decodable |
| `camera_id` | int | No | Link to an existing camera/source |

The server:
1. checks extension allow-list and `video/*` content type,
2. enforces `MAX_UPLOAD_SIZE_MB` while streaming to disk,
3. probes the file with OpenCV (rejects unreadable video),
4. stores a generated filename under `uploads/jobs/`,
5. creates an `Upload: <name>` camera row when `camera_id` is omitted,
6. inserts a `processing_jobs` row with status `queued`.

**202** returns a `JobRead` object (see 3.4). Processing does **not** start automatically;
call 3.3.

**Errors:** `400` no file · `404` unknown camera · `413` too large · `415` extension/content
type · `422` undecodable video.

### 3.2 `GET /api/videos/jobs`

Query: `limit` (1–100), `offset`, optional `status`. Returns
`{ items: JobRead[], total, limit, offset }`, newest first.

### 3.3 `POST /api/videos/jobs/{id}/process`

Role: `admin` or `reviewer`. Queues the background worker.

**202** queued job. `409` if already processing, already running, or already completed.
`422` if the job has no source file.

### 3.4 `GET /api/videos/jobs/{id}`

Returns:

```json
{
  "id": 6,
  "video_name": "car-pass.webm",
  "status": "completed",
  "progress": 100.0,
  "total_frames": 63,
  "processed_frames": 63,
  "error_message": null,
  "camera_id": 6,
  "camera_name": "Upload: car-pass",
  "created_at": "2026-12-03T15:06:42",
  "completed_at": "2026-12-03T15:07:26",
  "has_source": true,
  "has_output": true,
  "stats": {
    "stage": "completed",
    "width": 768,
    "height": 432,
    "detections": 2,
    "vehicle_detections": 2,
    "unique_tracks": 1,
    "processing_fps": 1.94,
    "processing_seconds": 32.45,
    "model_load_seconds": 11.76,
    "class_counts": { "car": 2 },
    "output_format": "webm",
    "tracks": [
      {
        "track_id": 2,
        "vehicle_type": "car",
        "first_frame": 32,
        "last_frame": 33,
        "observations": 2,
        "best_confidence": 0.6534,
        "snapshot": "evidence/jobs/6/tracks/track_2.jpg"
      }
    ]
  }
}
```

`stats` is `null`/stage-only before processing and is written from real measurements.
`has_output` is true only when the annotated file exists.

### 3.5 `GET /api/videos/jobs/{id}/source` · `/output`

Authenticated range requests (`206 Partial Content`) so browsers can seek. `/output`
returns `409` until the job is completed and the file exists.

### 3.6 `DELETE /api/videos/jobs/{id}`

Role: `admin`. Refuses while processing (`409`). Removes the job, detection logs, vehicle
rows, source file and `evidence/jobs/<id>/`. Deletes the auto-created upload camera/source
when no jobs reference it.

### 3.7 `WS /api/videos/ws/jobs/{id}?token=<jwt>`

Sends `{"type":"job","job":JobRead}` about every 500 ms until the job reaches a final
status. Invalid tokens close with `1008`. The frontend also polls every 2 seconds as a
fallback, and merges frames monotonically so a late frame cannot roll a completed job back.

### 3.8 `GET /api/videos/stats`

Returns real counters used by the dashboard:

```json
{
  "total_jobs": 2,
  "queued": 0,
  "processing": 0,
  "completed": 2,
  "failed": 0,
  "cameras": 2,
  "vehicles": 2,
  "detections": 1,
  "violations": 0,
  "frames_processed": 440,
  "vehicle_types": [{ "vehicle_type": "car", "count": 2 }],
  "latest_job": null
}
```

`detections` counts sampled `detection_logs` rows, not raw YOLO boxes. A new track is
always logged once; subsequent logs are sampled by `DETECTION_LOG_INTERVAL`.

---

## 4. Camera endpoints (Phase 2)

| Method | Endpoint | Role | Purpose |
|---|---|---|---|
| GET | `/api/cameras` | Any authenticated | List sources |
| POST | `/api/cameras` | admin | Create source |
| GET | `/api/cameras/{id}` | Any authenticated | Read source |
| PATCH | `/api/cameras/{id}` | admin | Update fields |
| DELETE | `/api/cameras/{id}` | admin | Delete if no jobs reference it (`409` otherwise) |

Camera body: `camera_name` (2–120), `location`, `video_source`, `permitted_direction`
(`left_to_right|right_to_left|top_to_bottom|bottom_to_top`), `configuration` (JSON),
`status` (`active|inactive|maintenance`).

---

## 5. Vehicle endpoints (Phase 2)

### `GET /api/vehicles`

Query: `limit` (1–100), `offset`, `search` (track ID/type/plate), `vehicle_type`,
`job_id`. Returns `{ items: VehicleRead[], total, limit, offset }`. Every row is a real
ByteTrack identity from a completed job.

```json
{
  "id": 4,
  "tracking_id": 2,
  "vehicle_type": "car",
  "registration_number": "Unrecognized",
  "job_id": 6,
  "video_name": "car-pass.webm",
  "camera_name": "Upload: car-pass",
  "snapshot_url": "/api/vehicles/4/snapshot",
  "first_detected_at": "2026-12-03T15:07:11",
  "last_detected_at": "2026-12-03T15:07:12"
}
```

### `GET /api/vehicles/{id}/snapshot`

Returns the stored JPEG crop (`image/jpeg`). Accepts `?token=<jwt>` for `<img>` tags.
Registration numbers remain `Unrecognized` until Phase 6 ANPR.

---

## 6. cURL / PowerShell examples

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

### Upload, queue and inspect a real video (PowerShell + curl.exe)

```powershell
$job = curl.exe -s -X POST `
  -H "Authorization: Bearer $($login.access_token)" `
  -F "file=@backend\datasets\samples\car-pass.webm;type=video/webm" `
  http://127.0.0.1:8000/api/videos/upload | ConvertFrom-Json

Invoke-RestMethod -Method Post `
  -Uri "http://127.0.0.1:8000/api/videos/jobs/$($job.id)/process" `
  -Headers $headers

Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/videos/jobs/$($job.id)" -Headers $headers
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

## 7. Error format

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

## 8. Security notes

- Passwords are bcrypt-hashed (cost 12) and never returned.
- Login failures do not reveal whether the email exists.
- All video, vehicle, camera and evidence routes require authentication.
- Uploads are extension-, size- and decode-validated, with generated server-side names.
- `<video>`/`<img>` media accept a JWT query token; API calls use the Authorization header.
- CORS is restricted via `CORS_ORIGINS`.
- Do not use the development `SECRET_KEY` in production.

---

## 9. Endpoints planned for later phases

These are not implemented yet; they will be added and tested phase by phase.

| Area | Endpoints |
|---|---|
| Violations | `GET /api/violations`, `GET /api/violations/{id}`, `GET /api/violations/summary`, `PATCH /api/violations/{id}/review` |
| Verification | Multi-frame observation history and single-vs-multi comparison |
| Analytics | `GET /api/analytics/dashboard`, `/daily`, `/by-type`, `/trends` |
| Evidence | `GET /api/evidence/{violation_id}`, `/image`, `/video`, integrity verification |
| Live alerts | WebSocket violation events in addition to job progress |

Violation, Evidence, Analytics and Review pages remain honest placeholders until their
APIs are live. Live Monitoring, Vehicle Records and the Dashboard are wired to real data.
