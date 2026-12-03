# System Architecture

## 1. Purpose

The system ingests traffic video, detects and tracks vehicles, evaluates potential
violations across time, reads Indian registration plates, stores evidence and exposes a
review dashboard.

Phase 1 establishes the application backbone. The AI pipeline is deliberately absent until
Phase 2, so this document separates **implemented** from **planned** components.

---

## 2. Implemented architecture (Phase 1)

```mermaid
flowchart LR
    U[Administrator] -->|HTTPS / JSON| R[React 19 + Vite<br/>Tailwind UI]
    R -->|Axios /api| V[Vite dev proxy]
    V --> F[FastAPI application]
    F --> A[Auth routes<br/>JWT + bcrypt]
    F --> H[Health route]
    A --> D[(MySQL 8.4<br/>smart_traffic_db)]
    H --> D
    F --> S[Pydantic settings<br/>backend/.env]
    F --> L[Structured logs]
```

**Request path:** browser → Vite (`:5173`) → `/api` proxy → Uvicorn (`:8000`) → route →
SQLAlchemy → MySQL (`:3306`).

**Authentication path:**

1. Admin submits email/password.
2. Backend verifies the bcrypt hash.
3. JWT (`sub`, `role`, `exp`) is returned.
4. Frontend stores the token and attaches `Authorization: Bearer …`.
5. Protected routes resolve the user and enforce roles.
6. A `401` clears the session; a reload validates the token via `/api/auth/me`.

---

## 3. Target architecture (all phases)

```mermaid
flowchart TB
    subgraph Client
        UI[React Admin Dashboard]
        WS[WebSocket client]
    end

    subgraph API
        FAST[FastAPI]
        AUTH[JWT / RBAC]
        JOBS[Background processing worker]
    end

    subgraph CV["Computer Vision Pipeline"]
        VID[Video / camera intake]
        DET[YOLO11 vehicle detector]
        TRK[ByteTrack tracker]
        SUB[Helmet / rider<br/>Plate / signal models]
        VIO[Violation engines]
        VER[Multi-frame verification]
        OCR[ANPR + validation]
        EVD[Evidence generator]
    end

    subgraph Data
        DB[(MySQL)]
        FS[(uploads / evidence)]
    end

    UI --> FAST
    WS <--> FAST
    FAST --> AUTH
    FAST --> JOBS
    JOBS --> VID
    VID --> DET --> TRK
    TRK --> SUB
    TRK --> VIO
    SUB --> VIO
    VIO --> VER
    TRK --> OCR
    VER --> EVD
    EVD --> FS
    VER --> DB
    OCR --> DB
    FAST --> DB
    FAST --> FS
```

---

## 4. Planned module boundaries

| Module | Responsibility | Key contract |
|---|---|---|
| `ai/vehicle_detection.py` | YOLO11 inference, class/confidence filtering | `detect(frame) -> [Detection]` |
| `ai/tracking.py` | ByteTrack state, stable IDs, expiry | `update(detections, frame) -> [Track]` |
| `ai/helmet_detection.py` | Helmet/no-helmet classification and rider association | `evaluate(track, frame) -> Observation` |
| `ai/triple_riding.py` | Person–motorcycle association and count | `evaluate(track, persons) -> Observation` |
| `ai/red_light_detection.py` | Signal state + stop-line geometry | `crossing(track, line, signal) -> Event?` |
| `ai/wrong_side_detection.py` | Direction vector vs permitted vector | `evaluate(track) -> Observation` |
| `ai/plate_detection.py` | Plate localisation | `detect(vehicle_crop) -> Box?` |
| `ai/plate_ocr.py` | Preprocess, OCR, validate Indian formats | `read(crop) -> PlateResult` |
| `ai/verification.py` | Temporal consistency, duplicate suppression | `observe() / finalize()` |
| `ai/evidence_generator.py` | Best frame, clip, SHA-256 | `build(event) -> Evidence` |
| `services/video_processor.py` | Orchestrate pipeline as a background job | `process(job_id)` |

A single shared `Observation` record feeds the verification engine so that single-frame
and multi-frame modes can be compared on identical inputs.

---

## 5. Multi-frame verification design (Phase 5)

For every `(track_id, violation_type)` pair, keep a rolling history:

- frame number and video timestamp
- per-frame confidence
- visibility/quality score
- associated evidence crop
- uncertain or missing detections

A configurable rule set then decides:

1. minimum observation count
2. minimum mean confidence
3. required temporal span
4. consistency ratio (positive / usable observations)
5. maximum allowed contradictions

Only when the rule passes is an event persisted. Events are keyed by
`(track_id, violation_type, camera, time window)` to prevent duplicates. The
highest-quality frame is selected for evidence.

This design directly targets false positives caused by blur, occlusion, lighting and
single-frame misclassification. It must be evaluated on held-out footage before any
improvement is claimed.

---

## 6. Data and storage

- MySQL stores users, cameras, vehicles, violations, detection logs, review history and
  processing jobs.
- Video uploads and evidence files live on disk under `backend/uploads` and
  `backend/evidence`; only relative paths are stored in MySQL.
- Evidence files will be hashed with SHA-256 at creation and re-verified on access.
- Paths are generated server-side; user-supplied filenames are never trusted.

---

## 7. Non-functional decisions

| Decision | Reason |
|---|---|
| Python 3.11 virtual environment | Best compatibility with PyTorch/Ultralytics/OCR |
| SQLAlchemy 2.0 typed models | Maintainable schema and relationships |
| MySQL + utf8mb4 | Required relational store, Indian scripts/plate characters safe |
| JWT access tokens | Stateless API auth suitable for SPA |
| bcrypt cost 12 | Deliberate slow hashing against offline guessing |
| Vite proxy | Avoids CORS friction in development |
| Background worker | Video processing must not block API requests |
| Phase-gated delivery | Every layer is testable before the next |
| No mock records | Dashboard must reflect real database state |

---

## 8. Security architecture

- Secrets only in environment files; `.env` is gitignored.
- Passwords hashed, never returned by APIs.
- Role checks at dependency level (`admin`, `reviewer`, `viewer`).
- Upload validation will enforce extension, MIME, size and safe filenames.
- Evidence routes will require authentication and role authorisation.
- Review actions will append immutable history rows.
- Audit logging and retention policy are scheduled for Phase 7.
- The system never issues fines or asserts legal guilt.

---

## 9. Deployment view

Development (current):

```
Local machine
├── portable MySQL (user process, 127.0.0.1:3306)
├── Uvicorn (127.0.0.1:8000)
└── Vite dev server (127.0.0.1:5173)
```

Production (future): containerised MySQL, FastAPI workers, a reverse proxy and a built
React bundle served over HTTPS. `docker-compose.yml` will be added with the deployment
phase; it is not required for Phase 1 local development.
