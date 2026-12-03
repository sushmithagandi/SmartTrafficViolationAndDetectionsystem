# Phase 1 Testing Report

**Date:** 3 December 2026  
**Scope:** foundation, MySQL schema, JWT auth, React shell, end-to-end connectivity  
**Verdict:** Phase 1 passes. Computer vision is not part of this phase.

---

## 1. Environment under test

| Item | Observed |
|---|---|
| OS | Windows (Dell Inspiron 7560) |
| CPU | 4 logical processors |
| RAM | 8 GB |
| GPU | NVIDIA GeForce 940MX + Intel HD 620 |
| Free disk at start | ~20 GB |
| System Python | 3.14.3 |
| Project Python | 3.11.15 (uv-managed venv) |
| Node / npm | 24.14.0 / 11.9.0 |
| MySQL | 8.4.9 portable (official MSI-extracted binaries) |
| Camera | Integrated webcam + USB video devices present |
| Admin rights | No — portable MySQL chosen |

---

## 2. Automated backend tests

Command:

```powershell
cd backend
.venv\Scripts\python.exe -m pytest -q
```

Result:

```
...........                                                              [100%]
11 passed, 1 warning in 2.06s
```

Coverage of Phase 1 behaviour:

| Test | Assertion |
|---|---|
| `test_root` | Root metadata endpoint |
| `test_health_reports_database` | Health returns `ok` + `connected` |
| `test_first_user_is_admin` | First registered account forced to admin |
| `test_duplicate_email_rejected` | Re-registration blocked |
| `test_login_and_me` | JWT login and `/me` |
| `test_wrong_password_rejected` | 401 on bad password |
| `test_me_requires_token` | 401 without bearer |
| `test_admin_can_create_reviewer_and_role_is_enforced` | Admin creates reviewer; reviewer cannot create users |
| `test_invalid_token_rejected` | Malformed JWT rejected |
| `test_all_expected_tables_exist` | 7 schema tables present |
| `test_passwords_are_hashed` | bcrypt hash, not plaintext |

The test database is in-memory SQLite, isolated from development MySQL.

**Warning (non-blocking):** Starlette reports that `httpx` is deprecated in favour of
`httpx2` for its test client. This does not affect the application runtime; dependency
review is scheduled for a later phase.

---

## 3. MySQL verification

Command:

```powershell
cd backend
.venv\Scripts\python.exe init_db.py
```

Actual result:

```
Database: 127.0.0.1:3306/smart_traffic_db
OK - 7 tables available:
  - cameras
  - detection_logs
  - processing_jobs
  - review_history
  - users
  - vehicles
  - violations
```

The application user has privileges only on `smart_traffic_db`. Root has a random
password stored in the gitignored `tools/mysql/root-credentials.txt`.

---

## 4. Live API verification

Command:

```powershell
Invoke-RestMethod -Uri http://127.0.0.1:8000/api/health
```

Actual response:

```json
{
  "status": "ok",
  "app": "Smart Traffic Violation Detection System",
  "environment": "development",
  "database": "connected",
  "timestamp": "2026-12-03T13:16:15.534750Z"
}
```

Real registration + login + `/me` were exercised through the API. The generated admin
credentials are in the gitignored `tools/dev-admin-credentials.txt`; the password is not
included in this report.

Swagger UI is available at `http://127.0.0.1:8000/docs`.

---

## 5. Frontend build

Command:

```powershell
cd frontend
npm install
npm run build
```

Actual result:

```
added 105 packages, and audited 112 packages in 1m
found 0 vulnerabilities

vite v8.4.1 building client environment for production...
✓ 2287 modules transformed.
dist/index.html                   0.90 kB │ gzip:   0.51 kB
dist/assets/index-D-W1oRX8.css   48.17 kB │ gzip:   8.31 kB
dist/assets/index-BBzNIjPe.js   365.47 kB │ gzip: 117.96 kB
✓ built in 2.44s
```

---

## 6. Browser end-to-end verification

Steps performed in the in-app browser against the real stack:

1. Opened `http://127.0.0.1:5173`.
2. Confirmed the login page rendered with theme control.
3. Submitted the local admin credentials.
4. Redirected to `/` with the **Command Center**.
5. Confirmed the dashboard showed real values:
   - API status: **Online**
   - MySQL: **Connected**
   - Role: **ADMIN**
   - Environment: **development**
6. Reloaded the page; session was restored via `/api/auth/me`.
7. Checked browser console: **no errors**.
8. Confirmed no mock violation counts exist on the dashboard.

The dashboard reads `GET /api/health` every 30 seconds; the values above came from the API,
not hardcoded data.

---

## 7. Start/stop scripts

Services were started and stopped with the PowerShell helpers:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start_all.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\status.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\stop_all.ps1
```

`status.ps1` reported ports 3306, 8000 and 5173 and the live health JSON.

---

## 8. Limitations at Phase 1

1. No video ingestion, detection, tracking or OCR yet — by design.
2. No violation, vehicle, analytics or evidence endpoints yet.
3. Module screens are honest placeholders, not mock dashboards.
4. `create_all` is used for local development; Alembic migrations are Phase 7.
5. No production deployment hardening (HTTPS, reverse proxy, rate limiting, audit log).
6. The test suite uses SQLite; MySQL is verified separately via `init_db.py` and live API.
7. Portable MySQL runs as a user process, not a Windows service; start it with the script.
8. Seatbelt and low-light plate recognition are not yet proven feasible.
9. No accuracy/performance claims can be made until Phase 3–5 experiments run.

---

## 9. Exit criteria for Phase 1

| Criterion | Status |
|---|---|
| Project structure exists | ✅ |
| Python 3.11 environment works | ✅ |
| MySQL database and 7 tables created | ✅ |
| FastAPI runs and documents itself | ✅ |
| Registration/login/JWT/roles work | ✅ |
| React shell runs and builds | ✅ |
| React ↔ FastAPI ↔ MySQL connectivity | ✅ |
| Automated tests pass | ✅ 11/11 |
| No fake detection data | ✅ |
| Documentation and scripts | ✅ |

**Phase 1 approved.** Phase 2 (video upload, YOLO11 detection, ByteTrack, live updates)
can begin.
