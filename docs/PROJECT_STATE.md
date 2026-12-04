# Project State & Implementation Checklist

**Last updated:** Phase 2 completion  
**Rule:** a phase is marked complete only after its code runs and is tested.

---

## Phase 1 — Foundation ✅

### Structure
- [x] `backend/app` package with models, schemas, routes, core, services, utils
- [x] `backend/ai`, `backend/training`, `backend/datasets`, `backend/weights`
- [x] `backend/uploads`, `backend/evidence`, `backend/tests`
- [x] `frontend/src` components, pages, layouts, services, hooks, context, assets
- [x] `docs/`, `scripts/`, `tools/`
- [x] `.gitignore` protects secrets, local DB, datasets, weights and runtime files

### Environment
- [x] Python 3.11.15 virtual environment created with `uv`
- [x] Backend dependencies installed and pinned
- [x] Node 24 + npm 11 verified; React/Vite dependencies installed
- [x] Official MySQL 8.4.9 extracted and run without admin rights
- [x] Random root password and least-privilege app user generated
- [x] `backend/.env` created from `.env.example` with random `SECRET_KEY`

### Database
- [x] `smart_traffic_db` created with `utf8mb4_0900_ai_ci`
- [x] `users` table (unique indexed email, hashed password, role enum)
- [x] `cameras` table (JSON configuration, direction, status)
- [x] `vehicles` table (tracking ID, type, registration, detection window)
- [x] `violations` table (FKs, type, confidence, evidence, status, timestamps)
- [x] `detection_logs` table (frame-level records)
- [x] `review_history` table (reviewer FK, previous/new status, comments)
- [x] `processing_jobs` table (progress, frame counts, completion)
- [x] Foreign keys, indexes, ORM relationships
- [x] `init_db.py` verified: 7 tables created

### Backend
- [x] Typed settings from environment (`config.py`)
- [x] SQLAlchemy engine/session with `pool_pre_ping`
- [x] FastAPI app, lifespan, CORS, Swagger docs
- [x] `/api/health` checks real database connectivity
- [x] bcrypt password hashing (cost 12, 72-byte guard)
- [x] JWT create/decode, expiry, role claim
- [x] Register: first account becomes admin; later accounts admin-only
- [x] Login (JSON) and OAuth2 form login for Swagger
- [x] `/api/auth/me` with bearer token
- [x] Role dependency factory (`require_roles`)
- [x] Tests for auth, roles, invalid tokens, schema, health

### Frontend
- [x] Vite + React 19 + Tailwind CSS 4
- [x] Dark/light theme with persistence
- [x] Login page with first-admin registration flow
- [x] Auth context: token persistence, `/auth/me` validation, auto-logout on 401
- [x] Protected routes and role-aware shell
- [x] Responsive sidebar/topbar dashboard layout
- [x] Real backend health status (no mock data)
- [x] Phase-gated module placeholders with honest “not populated yet” notices
- [x] Production build succeeds (2287 modules, ~365 kB JS / 48 kB CSS)

### Integration
- [x] Vite `/api` proxy to FastAPI
- [x] Real login against MySQL (JWT issued and accepted)
- [x] Dashboard displays real API/database status
- [x] Session survives page reload via `/auth/me`
- [x] No browser console errors during verification

### Dev experience
- [x] One-command start/stop/status scripts
- [x] Local admin creation through the real API
- [x] README, architecture, schema, API, training plan, test report

---

## Phase 2 — Detection, tracking and video pipeline ✅

- [x] Upload endpoint with MIME/extension/size/decode validation, generated filenames
- [x] `processing_jobs` background worker (non-blocking API, restart recovery to `failed`)
- [x] YOLO11 vehicle detector wrapper with configurable confidence/device/image size
- [x] ByteTrack integration and stable tracking IDs (`bytetrack.yaml`)
- [x] Annotated video output (VP8/WebM) and per-track evidence frame (JPEG)
- [x] WebSocket live updates (`/api/videos/ws/jobs/{id}`) plus polling fallback
- [x] Live page wired to real uploads, jobs, progress, FPS, playback and tracks
- [x] Camera/source CRUD (`/api/cameras`, admin writes)
- [x] Vehicles API + real records page (search, type filter, pagination, snapshots)
- [x] Dashboard counters and latest-job panel from database/API only
- [x] Per-track detection log sampling (new track always logged at least once)
- [x] Tests with synthetic uploads and real weights; short real clip end-to-end
- [x] Additive idempotent migration for existing Phase 1 dev databases
- [x] Frontend production build passes

### Measured Phase 2 verification (real runs, this machine, CPU)

| Run | Frames | Detections | Unique tracks | Processing FPS | Notes |
|---|---|---|---|---|---|
| `car-detection.mp4` | 377 / 377 | 2 cars | 1 | 3.81 | 99.07 s processing, 7.47 s model load |
| `car-pass.webm` | 63 / 63 | 2 cars | 1 | measured 1.94–4.15 | short excerpt; FPS varies with CPU load |

- Only **2 genuine vehicle detections** exist in the sample clip; no counts were inflated.
- Annotated output is WebM because OpenCV's bundled FFmpeg lacks an H.264 encoder on this
  machine and Chromium cannot decode the `mp4v` MPEG-4 Part 2 codec.
- Real evidence: `backend/evidence/jobs/<id>/annotated.webm` and `tracks/track_*.jpg`.
- Backend tests: **20 passed**. Frontend build: **403 kB JS / 56 kB CSS**.
- Browser-verified: login, Live Monitoring playback, WebSocket status, job refresh,
  Vehicle Records search/snapshots, Dashboard counters; no console errors.
- Full report: [phase2_testing_report.md](phase2_testing_report.md).

---

## Phase 3 — Custom AI models ⬜

- [ ] Inspect and license datasets (helmet, Indian plates)
- [ ] YOLO-format conversion and video-level splits
- [ ] Helmet model training + evaluation artifacts
- [ ] Plate detector training + evaluation
- [ ] Real metrics: precision, recall, mAP50, mAP50-95
- [ ] Save best weights and document hardware/time
- [ ] Integrate weights behind config paths

---

## Phase 4 — Violation engines ⬜

- [ ] Helmet violation with rider association
- [ ] Triple riding with person–motorcycle association
- [ ] Red-light violation with signal state + stop line
- [ ] Wrong-side driving with sustained direction vectors
- [ ] Stop-line violation
- [ ] Seatbelt feasibility study and documented limitations
- [ ] Per-type tests with real footage

---

## Phase 5 — Multi-frame verification research ⬜

- [ ] Per-track observation history
- [ ] Per-violation temporal rules
- [ ] Confidence aggregation and missing/uncertain handling
- [ ] Duplicate event prevention
- [ ] Best-evidence frame selection
- [ ] Single-frame vs multi-frame experiment on identical held-out clips
- [ ] Real precision, recall, F1, FPR, FNR, duplicates, FPS, latency

---

## Phase 6 — ANPR and evidence ⬜

- [ ] Plate detector integration
- [ ] Preprocessing, deskew/perspective correction
- [ ] PaddleOCR/EasyOCR extraction + confidence
- [ ] Indian format validation and normalisation
- [ ] Unrecognized handling (never invent plates)
- [ ] Spatial/temporal plate–vehicle association
- [ ] Evidence image, plate crop, clip, SHA-256
- [ ] Retention and access rules

---

## Phase 7 — Full backend ⬜

- [ ] All required video/vehicle/violation/analytics/evidence endpoints
- [ ] Pagination, filtering, validation, consistent errors
- [ ] Review workflow + history + audit logging
- [ ] Background job queue resilience and restart handling
- [ ] Alembic migrations
- [ ] Integration tests and Postman collection

---

## Phase 8 — Full frontend ⬜

- [ ] Dashboard KPIs from real data
- [ ] Live monitoring with real stream + alerts
- [ ] Violation table with filters and evidence preview
- [ ] Evidence gallery
- [ ] Vehicle records
- [ ] Analytics with Recharts + research comparison
- [ ] Review panel with history

---

## Phase 9 — Testing & optimization ⬜

- [ ] Unit/integration coverage for every module
- [ ] Performance profiling on student hardware
- [ ] Error-case and security tests
- [ ] Benchmark report from actual measurements

---

## Phase 10 — Final submission ⬜

- [ ] Full academic report (abstract → references)
- [ ] Architecture/DFD/UML/ER diagrams
- [ ] PPT, demo script, viva Q&A
- [ ] Installation manual and GitHub polish
- [ ] Final checklist sign-off

---

## Explicit non-claims

- No accuracy, precision, recall or “improvement” number is claimed yet.
- No violation record is seeded as if it were a real detection.
- No registration number is fabricated.
- Seatbelt detection may remain limited and will be documented as such.
- The system is a decision-support prototype, not legal enforcement.
