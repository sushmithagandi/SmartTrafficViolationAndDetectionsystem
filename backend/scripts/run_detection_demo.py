"""End-to-end Phase 2 demo: upload a real clip, track it, print measured stats.

This script talks to a running FastAPI instance (default 127.0.0.1:8000) and
uses the same HTTP endpoints as the web UI, so it verifies the complete
upload -> YOLO11 + ByteTrack -> annotated output pipeline.

Usage (from the backend folder, API already running):

    .venv\\Scripts\\python.exe scripts\\run_detection_demo.py
    .venv\\Scripts\\python.exe scripts\\run_detection_demo.py path\\to\\clip.mp4

Admin credentials are read from ../tools/dev-admin-credentials.txt (gitignored)
or from E2E_EMAIL / E2E_PASSWORD environment variables.
"""
from __future__ import annotations

import os
import sys
import time
from pathlib import Path

import requests

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_DIR = BACKEND_DIR.parent
DEFAULT_VIDEO = BACKEND_DIR / "datasets" / "samples" / "car-detection.mp4"
CREDENTIALS_FILE = PROJECT_DIR / "tools" / "dev-admin-credentials.txt"
API = os.environ.get("E2E_API", "http://127.0.0.1:8000/api")


def credentials() -> tuple[str, str]:
    email = os.environ.get("E2E_EMAIL")
    password = os.environ.get("E2E_PASSWORD")
    if email and password:
        return email, password
    if not CREDENTIALS_FILE.is_file():
        raise SystemExit(f"Missing {CREDENTIALS_FILE}. Set E2E_EMAIL / E2E_PASSWORD instead.")
    values = {}
    for line in CREDENTIALS_FILE.read_text(encoding="utf-8").splitlines():
        if "=" in line and not line.strip().startswith("#"):
            key, _, value = line.partition("=")
            values[key.strip()] = value.strip()
    return values["email"], values["password"]


def main() -> int:
    video = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_VIDEO
    if not video.is_file():
        raise SystemExit(f"Video not found: {video}")

    email, password = credentials()
    session = requests.Session()

    login = session.post(f"{API}/auth/login", json={"email": email, "password": password}, timeout=30)
    login.raise_for_status()
    token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    print(f"Signed in as {email}")

    with video.open("rb") as handle:
        upload = session.post(
            f"{API}/videos/upload",
            headers=headers,
            files={"file": (video.name, handle, "video/mp4")},
            timeout=300,
        )
    upload.raise_for_status()
    job = upload.json()
    job_id = job["id"]
    print(f"Uploaded {video.name}: job {job_id}, {job['total_frames']} frames queued")
    print(f"Camera/source: {job['camera_name']}")

    started = session.post(f"{API}/videos/jobs/{job_id}/process", headers=headers, timeout=30)
    started.raise_for_status()
    print(f"Processing started: {started.json()['status']}")

    last_line = ""
    while True:
        response = session.get(f"{API}/videos/jobs/{job_id}", headers=headers, timeout=30)
        response.raise_for_status()
        current = response.json()
        if current["status"] in {"completed", "failed", "cancelled"}:
            job = current
            break
        stats = current.get("stats") or {}
        line = (
            f"\r{current['status']:<10} {current['progress']:5.1f}%  "
            f"frames {current['processed_frames']}/{current['total_frames']}  "
            f"fps {stats.get('processing_fps', 0):>5.2f}  "
            f"tracks {stats.get('unique_tracks', 0):>3}"
        )
        if line != last_line:
            print(line, end="", flush=True)
            last_line = line
        time.sleep(1.0)
    print()

    if job["status"] != "completed":
        print(f"FAILED: {job.get('error_message')}")
        return 1

    stats = job["stats"]
    vehicles = session.get(
        f"{API}/vehicles", headers=headers, params={"job_id": job_id, "limit": 200}, timeout=30
    ).json()

    print("Measured results")
    print(f"  frames processed : {stats['frames_processed']} / {stats['source_total_frames']}")
    print(f"  processing speed : {stats['processing_fps']} fps on {stats['detector']['device']}")
    print(f"  detections       : {stats['detections']} (vehicles: {stats['vehicle_detections']})")
    print(f"  unique tracks    : {stats['unique_tracks']}")
    print(f"  class counts     : {stats['class_counts']}")
    print(f"  model load       : {stats['model_load_seconds']} s")
    print(f"  output file      : {stats['width']}x{stats['height']} MP4 at {stats['output_fps']} fps")

    if vehicles["items"]:
        print("  tracked vehicles :")
        for item in vehicles["items"][:15]:
            print(
                f"    #{item['tracking_id']:<4} {item['vehicle_type']:<10} "
                f"snapshot={'yes' if item['snapshot_url'] else 'no '}"
            )
        if vehicles["total"] > 15:
            print(f"    ... {vehicles['total'] - 15} more")
    else:
        print("  tracked vehicles : none (the model genuinely found nothing to persist)")

    output = session.get(
        f"{API}/videos/jobs/{job_id}/output",
        headers={**headers, "Range": "bytes=0-1023"},
        timeout=30,
    )
    print(f"  output stream    : HTTP {output.status_code}, {len(output.content)} bytes (range probe)")
    print(f"  job detail       : {API}/videos/jobs/{job_id}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
