# Phase 2 Testing Report — Detection, Tracking and Video Pipeline

**Date:** 03–04 December 2026  
**Environment:** Windows 10/11 · Python 3.11.15 · CPU inference · MySQL 8.4.9 · Node 24  
**Models:** `yolo11n.pt` (real Ultralytics weights) · `bytetrack.yaml`  
**Rule:** every number below comes from a real run. No mock detections, seeded violations or
fabricated metrics are used.

---

## 1. Objective

Verify that Phase 2:

1. accepts only valid, decodable videos;
2. processes them in a background worker without blocking the API;
3. runs real YOLO11n inference and ByteTrack tracking;
4. writes a playable annotated video and real track snapshots;
5. reports measured progress/FPS over WebSocket and polling;
6. persists genuine `vehicles` and `detection_logs` rows;
7. enforces roles and exposes real dashboard/vehicle pages.

---

## 2. Automated test suite

```powershell
cd C:\smart-traffic-system\backend
.venv\Scripts\python.exe -m pytest -q
```

**Result: 20 passed** (3 deprecation warnings from upstream Starlette/httpx APIs).

| Test group | Coverage |
|---|---|
| Tracking units | Registry aggregation, first/last frame, best confidence, observation counts |
| Upload validation | Missing file, bad extension, oversized stream, undecodable video |
| Roles | Reviewer can queue; viewer cannot upload/process; admin-only delete |
| Job behavior | Queueing, duplicate/conflict handling, job listing/detail shape |
| Full pipeline | Synthetic clip → real YOLO11n weights → ByteTrack → annotated output → DB rows |

The full-pipeline test uses the real weight file and asserts that the output file exists and
is non-empty. It does not assert a detection count, because a synthetic clip may genuinely
contain no vehicle.

Frontend production build:

```powershell
cd C:\smart-traffic-system\frontend
npm run build
```

**Result:** Vite 8.4.1 build succeeded — **403.46 kB JS / 55.98 kB CSS** (gzip 125.98 kB /
9.28 kB).

---

## 3. Real end-to-end run — full sample clip

Command:

```powershell
cd C:\smart-traffic-system\backend
.venv\Scripts\python.exe scripts\run_detection_demo.py
```

The script signs in, uploads `datasets/samples/car-detection.mp4`, starts the worker and
polls job status.

| Measurement | Value |
|---|---|
| Frames processed | **377 / 377** |
| Source | 768×432 @ 12.5 fps, 30.16 s |
| Detections | **2 cars** (2 vehicle boxes) |
| Unique ByteTrack IDs | **1** |
| Processing FPS | **3.81** on CPU |
| Processing time | **99.07 s** |
| Model load | **7.47 s** |
| Track observations | Track #4, frames 346–347, 2 observations |
| Best confidence | 0.7142 (mean 0.6195) |
| Output | `evidence/jobs/<id>/annotated.webm` |
| Snapshot | `evidence/jobs/<id>/tracks/track_4.jpg` |

The clip contains very little traffic. The honest result is two detections and one track;
the documentation does not inflate these counts.

---

## 4. Real end-to-end run — short excerpt

A 63-frame excerpt (`datasets/samples/car-pass.webm`) was used to verify the short-video
path and the Live page progress.

| Measurement | Value |
|---|---|
| Frames processed | **63 / 63** |
| Detections | **2 cars** |
| Unique tracks | **1** |
| Processing FPS | **1.94** (also observed 4.11/4.15 on less loaded runs) |
| Processing time | **32.45 s** (CPU was shared with the dev servers) |
| Model load | **11.76 s** |
| Output format | WebM (VP8) |
| Detection logs stored | **1** (new track logged once; later frames sampled) |

CPU inference FPS varies with background load, so the report quotes measured ranges rather
than a single marketing number.

---

## 5. Browser verification

Performed against the running stack (`:5173` → `:8000` → MySQL):

| Check | Result |
|---|---|
| Admin login and JWT session | Pass — real `POST /api/auth/login`, token persisted |
| Dashboard counters | Pass — vehicles 2, frames 440, detection logs 1, completed 2, API/DB online |
| Live Monitoring upload | Pass — drag/file input uploads and queues a real job |
| Live progress | Pass — `Live WebSocket` status, measured FPS and frame counters |
| WebSocket proxy through Vite | Pass — `/api/videos/ws/jobs/{id}` accepted and streamed |
| Polling fallback | Pass — 2-second job polling independent of the socket |
| Annotated playback | Pass — `readyState=4`, 768×432, 5.04 s, no media error |
| Tracked vehicle snapshot | Pass — `154×90` JPEG rendered from `/api/vehicles/{id}/snapshot` |
| Vehicle Records search | Pass — form search returned `1–1 of 1 records` |
| Job refresh race | Fixed — late WS frames can no longer roll a completed job back to processing |
| Console errors | None on the verified pages |

### Fixes made during verification

1. **Browser-playable output.** The original `mp4v` output uses MPEG-4 Part 2, which
   Chromium cannot demux. OpenCV's bundled FFmpeg also lacks an H.264 encoder
   (`libopenh264` missing). Output was switched to **VP8/WebM** with an `.webm` extension and
   the UI/download labels now follow `stats.output_format`.
2. **Progress race.** Polling could receive `completed` while a delayed WebSocket frame still
   carried `processing`, leaving the UI stuck at 95%. Job updates are now merged
   monotonically: final status wins and processed frames cannot decrease.
3. **Refresh synchronization.** Refreshing the job list now also merges the selected job, so
   manual refresh cannot leave stale detail.
4. **Detection log sampling.** Sampling only on every 5th frame stored 0 rows for a 2-frame
   passing car. Sampling is now per track: every new track is logged at least once, then at
   `DETECTION_LOG_INTERVAL`.
5. **Snapshot previews.** Evidence images use eager loading so thumbnails render reliably in
   the table and track grid.

---

## 6. Failure handling verified

| Scenario | Observed behavior |
|---|---|
| Missing file | `400` / validation error |
| Unsupported extension | `415` with the allowed list |
| Oversized upload | `413`, partial file removed |
| Undecodable video | `422`, file and job row cleaned up |
| Viewer tries to upload/process | `403` |
| Process an already completed job | `409` |
| Delete while processing | `409` |
| API restart with a `processing` row | Startup marks it `failed` with an explicit reason |
| WebSocket unavailable | UI falls back to polling (`Polling (WS unavailable)`) |

---

## 7. Known limitations

- **CPU-only benchmark:** 3–4 FPS for 768×432 on this student machine. A GPU will be faster;
  no GPU number is claimed.
- **Sparse sample clip:** only 2 detections / 1 track. This is a property of the footage, not
  a detector accuracy claim.
- **No violation or ANPR logic yet:** `violations` stays empty and plates stay
  `Unrecognized`. Phase 4–6 will add those engines.
- **Codec:** VP8/WebM is used for browser compatibility. H.264 can be enabled later by
  installing an encoder-enabled FFmpeg/OpenCV build.
- **No accuracy metrics yet:** precision/recall/mAP and the multi-frame comparison belong to
  Phases 3 and 5 and will be measured on held-out data.

---

## 8. Reproduction checklist

```powershell
# 1. Start the stack
powershell -ExecutionPolicy Bypass -File .\scripts\start_all.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\status.ps1

# 2. Backend tests
cd backend
.venv\Scripts\python.exe -m pytest -q

# 3. Frontend build
cd ..\frontend
npm run build

# 4. Real detection (uses the local sample clip)
cd ..\backend
.venv\Scripts\python.exe scripts\run_detection_demo.py

# 5. Open the UI
# http://127.0.0.1:5173 → Live Monitoring / Vehicle Records
```

Expected: `20 passed`, a successful Vite build, a completed job with a playable WebM, one or
more real vehicle rows, and no console errors.
