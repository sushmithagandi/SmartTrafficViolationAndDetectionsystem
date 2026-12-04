# Database Schema

**Database:** `smart_traffic_db`  
**Engine:** InnoDB · **Charset:** `utf8mb4` · **Collation:** `utf8mb4_0900_ai_ci`

The schema is created by `backend/init_db.py` from SQLAlchemy models. Existing Phase 1 dev
databases were upgraded in place by the idempotent `backend/migrate_phase2.py`, which adds
the Phase 2 columns, indexes and foreign keys. Alembic migrations replace this in Phase 7.

---

## 1. ER diagram

```mermaid
erDiagram
    USERS ||--o{ REVIEW_HISTORY : "makes"
    CAMERAS ||--o{ VIOLATIONS : "captures"
    CAMERAS ||--o{ DETECTION_LOGS : "produces"
    CAMERAS ||--o{ PROCESSING_JOBS : "source for"
    PROCESSING_JOBS ||--o{ VEHICLES : "produces"
    PROCESSING_JOBS ||--o{ DETECTION_LOGS : "groups"
    VEHICLES ||--o{ VIOLATIONS : "commits"
    VIOLATIONS ||--o{ REVIEW_HISTORY : "has"

    USERS {
        int id PK
        string name
        string email UK
        string password_hash
        enum role
        datetime created_at
    }

    CAMERAS {
        int id PK
        string camera_name
        string location
        text video_source
        string permitted_direction
        json configuration
        string status
    }

    VEHICLES {
        int id PK
        int tracking_id
        string vehicle_type
        string registration_number
        int job_id FK
        string snapshot_path
        datetime first_detected_at
        datetime last_detected_at
    }

    VIOLATIONS {
        int id PK
        int vehicle_id FK
        int camera_id FK
        string violation_type
        float confidence_score
        datetime event_timestamp
        string video_timestamp
        text evidence_image
        text plate_image
        text video_clip
        string evidence_sha256
        float ocr_confidence
        string verification_status
        text review_notes
        int observation_count
        json metadata_json
        datetime created_at
    }

    DETECTION_LOGS {
        int id PK
        int camera_id FK
        int job_id FK
        int tracking_id
        string object_class
        float confidence
        int frame_number
        datetime timestamp
    }

    REVIEW_HISTORY {
        int id PK
        int violation_id FK
        int reviewer_id FK
        string previous_status
        string new_status
        text comments
        datetime reviewed_at
    }

    PROCESSING_JOBS {
        int id PK
        string video_name
        string status
        float progress
        int total_frames
        int processed_frames
        text error_message
        int camera_id FK
        string source_path
        string output_path
        json stats_json
        datetime created_at
        datetime updated_at
        datetime completed_at
    }
```

---

## 2. Tables

### `users`

| Column | Type | Constraints |
|---|---|---|
| `id` | INT | PK, auto-increment |
| `name` | VARCHAR(120) | NOT NULL |
| `email` | VARCHAR(255) | NOT NULL, UNIQUE, indexed |
| `password_hash` | VARCHAR(255) | NOT NULL (bcrypt) |
| `role` | ENUM(`admin`,`reviewer`,`viewer`) | NOT NULL, default `viewer` |
| `created_at` | DATETIME | NOT NULL |

### `cameras`

| Column | Type | Constraints |
|---|---|---|
| `id` | INT | PK |
| `camera_name` | VARCHAR(120) | NOT NULL |
| `location` | VARCHAR(255) | NULL |
| `video_source` | TEXT | NULL (RTSP URL, device index or file) |
| `permitted_direction` | VARCHAR(40) | NOT NULL, default `left_to_right` |
| `configuration` | JSON | NOT NULL (stop line, signal ROI, thresholds) |
| `status` | VARCHAR(20) | NOT NULL, indexed |

### `vehicles`

| Column | Type | Constraints |
|---|---|---|
| `id` | INT | PK |
| `tracking_id` | INT | NOT NULL, indexed |
| `vehicle_type` | VARCHAR(40) | NOT NULL, indexed |
| `registration_number` | VARCHAR(20) | NOT NULL, default `Unrecognized`, indexed |
| `job_id` | INT | FK → `processing_jobs.id` ON DELETE CASCADE, indexed, nullable |
| `snapshot_path` | VARCHAR(512) | NULL (best track crop, relative to evidence root) |
| `first_detected_at` | DATETIME | NOT NULL |
| `last_detected_at` | DATETIME | NOT NULL |

### `violations`

| Column | Type | Constraints |
|---|---|---|
| `id` | INT | PK |
| `vehicle_id` | INT | FK → `vehicles.id` ON DELETE CASCADE, indexed |
| `camera_id` | INT | FK → `cameras.id` ON DELETE CASCADE, indexed |
| `violation_type` | VARCHAR(60) | NOT NULL, indexed |
| `confidence_score` | FLOAT | NOT NULL |
| `event_timestamp` | DATETIME | NOT NULL, indexed |
| `video_timestamp` | VARCHAR(40) | NULL |
| `evidence_image` | TEXT | NULL |
| `plate_image` | TEXT | NULL |
| `video_clip` | TEXT | NULL |
| `evidence_sha256` | VARCHAR(64) | NULL |
| `ocr_confidence` | FLOAT | NULL |
| `verification_status` | VARCHAR(30) | NOT NULL, indexed, default `pending` |
| `review_notes` | TEXT | NULL |
| `observation_count` | INT | NOT NULL, default 0 |
| `metadata_json` | JSON | NULL (temporal observations, geometry) |
| `created_at` | DATETIME | NOT NULL |

### `detection_logs`

| Column | Type | Constraints |
|---|---|---|
| `id` | INT | PK |
| `camera_id` | INT | FK → `cameras.id` ON DELETE CASCADE, indexed |
| `job_id` | INT | FK → `processing_jobs.id` ON DELETE CASCADE, indexed, nullable |
| `tracking_id` | INT | NULL, indexed |
| `object_class` | VARCHAR(60) | NOT NULL, indexed |
| `confidence` | FLOAT | NOT NULL |
| `frame_number` | INT | NOT NULL, indexed |
| `timestamp` | DATETIME | NOT NULL, indexed |

### `review_history`

| Column | Type | Constraints |
|---|---|---|
| `id` | INT | PK |
| `violation_id` | INT | FK → `violations.id` ON DELETE CASCADE, indexed |
| `reviewer_id` | INT | FK → `users.id` ON DELETE RESTRICT, indexed |
| `previous_status` | VARCHAR(30) | NOT NULL |
| `new_status` | VARCHAR(30) | NOT NULL |
| `comments` | TEXT | NULL |
| `reviewed_at` | DATETIME | NOT NULL, indexed |

`ON DELETE RESTRICT` prevents deleting a user who has review history, preserving the audit trail.

### `processing_jobs`

| Column | Type | Constraints |
|---|---|---|
| `id` | INT | PK |
| `video_name` | VARCHAR(255) | NOT NULL, indexed |
| `status` | VARCHAR(30) | NOT NULL, indexed, default `queued` |
| `progress` | FLOAT | NOT NULL, default 0 |
| `total_frames` | INT | NOT NULL, default 0 |
| `processed_frames` | INT | NOT NULL, default 0 |
| `error_message` | TEXT | NULL |
| `camera_id` | INT | FK → `cameras.id` ON DELETE SET NULL, indexed, nullable |
| `source_path` | VARCHAR(512) | NULL (generated upload path) |
| `output_path` | VARCHAR(512) | NULL (annotated WebM path) |
| `stats_json` | JSON | NULL (measured FPS, counts, tracks, detector config) |
| `created_at` | DATETIME | NOT NULL, indexed |
| `updated_at` | DATETIME | NOT NULL |
| `completed_at` | DATETIME | NULL |

---

## 3. Status vocabularies (application-level)

These are stored as strings for flexibility; they will be validated by Pydantic enums.

| Field | Values |
|---|---|
| `users.role` | `admin`, `reviewer`, `viewer` (DB enum) |
| `cameras.status` | `active`, `inactive`, `maintenance` |
| `violations.verification_status` | `pending`, `verified`, `rejected`, `needs_review` |
| `processing_jobs.status` | `queued`, `processing`, `completed`, `failed`, `cancelled` |
| `violation_type` | `helmet`, `triple_riding`, `red_light`, `wrong_side`, `stop_line`, `seatbelt` |

---

## 4. Index rationale

- Emails are unique-indexed for login lookup and duplicate prevention.
- Foreign keys are indexed to keep joins and cascades fast.
- Violation filters (`type`, `status`, `event_timestamp`) are indexed for the management table.
- Detection logs are indexed by camera, frame and track for temporal reconstruction.
- Job status and creation-time indexes support queue polling and the dashboard.
- Vehicles link to their producing job so deleting a job removes derived rows deterministically.
- Detection logs link to both camera and job for per-run temporal reconstruction.

---

## 5. Time handling

- Application timestamps are generated in UTC.
- MySQL is configured with `default-time-zone=+00:00` in the portable setup.
- API responses use ISO-8601 with `Z`/offset.
- Video-relative time is stored separately in `violations.video_timestamp`.

---

## 6. Useful verification queries

```sql
USE smart_traffic_db;

SHOW TABLES;

DESCRIBE violations;

SELECT verification_status, COUNT(*) AS total
FROM violations
GROUP BY verification_status;

SELECT violation_type, COUNT(*) AS total
FROM violations
GROUP BY violation_type
ORDER BY total DESC;

SELECT v.id, v.violation_type, v.confidence_score, v.event_timestamp,
       ve.registration_number, c.camera_name
FROM violations v
JOIN vehicles ve ON ve.id = v.vehicle_id
JOIN cameras c ON c.id = v.camera_id
ORDER BY v.event_timestamp DESC
LIMIT 20;

-- Phase 2 pipeline
SELECT id, video_name, status, progress, processed_frames, total_frames,
       JSON_EXTRACT(stats_json, '$.processing_fps') AS measured_fps
FROM processing_jobs
ORDER BY created_at DESC;

SELECT v.id, v.tracking_id, v.vehicle_type, v.registration_number,
       v.snapshot_path, j.video_name
FROM vehicles v
LEFT JOIN processing_jobs j ON j.id = v.job_id
ORDER BY v.id DESC;

SELECT COUNT(*) AS sampled_detections FROM detection_logs;
```

---

## 7. Data-integrity rules

1. A violation cannot exist without a vehicle and camera (FKs enforced).
2. A review cannot exist without a violation and reviewer.
3. Evidence paths are relative to the storage root, never absolute user paths.
4. Registration numbers default to `Unrecognized`; OCR never invents a value.
5. Duplicate event prevention is enforced in the verification layer and will add a
   uniqueness key on `(vehicle_id, violation_type, camera_id, event window)` in Phase 5.
6. Deleting a violation cascades its review history; deleting a reviewer is restricted.
7. Deleting a processing job removes its vehicle rows, detection logs and evidence directory.
8. Deleting a camera is blocked while processing jobs reference it (`409`).
9. `registration_number` stays `Unrecognized` until OCR produces a validated plate.

---

## 8. Backups and retention (planned)

- Nightly `mysqldump` for development.
- Configurable evidence retention (Phase 6).
- Audit logs and retention job (Phase 7).
- Never store raw CCTV beyond the authorised retention window.
