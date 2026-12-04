# System Architecture

## 1. Purpose

The system ingests traffic video, detects and tracks vehicles, evaluates potential
violations across time, reads Indian registration plates, stores evidence and exposes a
review dashboard.

Phase 1 established the application backbone. Phase 2 adds the real video pipeline:
validated upload, background job, YOLO11n detection, ByteTrack IDs, annotated output and
persisted vehicle/detection records. Later phases add violations, ANPR and verification.

---

## 2. Implemented architecture (Phase 2)

```mermaid
flowchart LR
    U[Administrator] -->|HTTPS / JSON| R[React 19 + Vite<br/>Tailwind UI]
    R -->|Axios /api| V[Vite dev proxy]
    R <-->|WebSocket /api| V
    V --> F[FastAPI application]
    F --> A[Auth routes<br/>JWT + bcrypt]
    F --> M[Video / camera / vehicle routes]
    F --> H[Health route]
    M --> Q[Background job manager]
    Q --> P[Video processor]
    P --> DET[YOLO11n detector]
    DET --> TRK[ByteTrack]
    TRK --> AGG[Track registry + snapshots]
    AGG --> OUT[Annotated WebM + JPEG crops]
    P --> L[(Detection logs)]
    P --> DB[(MySQL 8.4<br/>smart_traffic_db)]
    A --> DB
    H --> DB
    F --> S[Pydantic settings<br/>backend/.env]
    F --> LOG[Structured logs]
    OUT --> FS[(uploads / evidence)]
```

**Video request path:** browser → Vite (`:5173`) → `/api/videos/upload` → validated file in
`backend/uploads` → `processing_jobs` row → thread-pool worker → OpenCV frames → YOLO11n →
ByteTrack → annotated frames + snapshots → MySQL stats/records → WebSocket/polling updates →
browser playback.

**Authentication path:**

1. Admin submits email/password.
2. Backend verifies the bcrypt hash.
3. JWT (`sub`, `role`, `exp`) is returned.
4. Frontend stores the token and attaches `Authorization: Bearer …`.
5. Protected routes resolve the user and enforce roles.
6. A `401` clears the session; a reload validates the token via `/api/auth/me`.
7. `<video>`/`<img>` media use a JWT query token because browsers cannot set that header.

**Job lifecycle:** `queued → processing → completed|failed`. On startup, jobs left in
`processing` by a crash are marked `failed` with an explicit reason rather than being
silently resumed. Each job owns its detector/tracker instance, so ByteTrack state cannot
leak between videos.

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

## 4. Module boundaries

| Module | Responsibility | Status |
|---|---|---|
| `ai/vehicle_detection.py` | YOLO11 inference, filtering, ByteTrack association | ✅ Phase 2 |
| `ai/tracking.py` | Per-track aggregation, best frame/confidence | ✅ Phase 2 |
| `ai/visualization.py` | Boxes, IDs, FPS overlay for annotated output | ✅ Phase 2 |
| `services/video_processor.py` | Orchestrate upload → detection → tracking → output → DB | ✅ Phase 2 |
| `services/job_manager.py` | Thread-pool worker, one run per job | ✅ Phase 2 |
| `ai/helmet_detection.py` | Helmet/no-helmet classification and rider association | ⬜ Phase 3–4 |
| `ai/triple_riding.py` | Person–motorcycle association and count | ⬜ Phase 4 |
| `ai/red_light_detection.py` | Signal state + stop-line geometry | ⬜ Phase 4 |
| `ai/wrong_side_detection.py` | Direction vector vs permitted vector | ⬜ Phase 4 |
| `ai/plate_detection.py` | Plate localisation | ⬜ Phase 3/6 |
| `ai/plate_ocr.py` | Preprocess, OCR, validate Indian formats | ⬜ Phase 6 |
| `ai/verification.py` | Temporal consistency, duplicate suppression | ⬜ Phase 5 |
| `ai/evidence_generator.py` | Best frame, clip, SHA-256 | ⬜ Phase 6 |

A single shared `Observation` record will feed the verification engine so that single-frame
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
- Video uploads live under `backend/uploads/videos/`; annotated output and track crops live
  under `backend/evidence/jobs/<job_id>/`; only relative paths are stored in MySQL.
- Phase 2 stores a browser-playable WebM (VP8) output and one best JPEG crop per track.
- Evidence files will be hashed with SHA-256 at creation and re-verified on access (Phase 6).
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
- Uploads enforce extension, size and decodability, with generated filenames.
- Media routes require authentication; query tokens are accepted only for `<video>`/`<img>`.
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
React bundle served over HTTPS. `docker-compose.yml` exists as an optional deployment
starting point; the tested development workflow uses the local scripts.
