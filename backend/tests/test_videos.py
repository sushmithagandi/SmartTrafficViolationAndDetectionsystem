"""Phase 2 API + pipeline tests.

The pipeline test runs a real YOLO11n model on a generated MP4 so it verifies
the complete upload -> process -> persisted job -> streamed output path. The
synthetic clip contains no traffic, so it must not produce fabricated vehicles;
track aggregation itself is covered by test_tracking.py.
"""
from __future__ import annotations

from pathlib import Path

import pytest

from app.config import settings
from app.services import job_manager

pytestmark = pytest.mark.skipif(
    not settings.weights_path.exists(),
    reason="YOLO11 weights not present in backend/weights",
)


@pytest.fixture()
def media_dirs(tmp_path, monkeypatch):
    upload = tmp_path / "uploads"
    evidence = tmp_path / "evidence"
    upload.mkdir()
    (evidence / "jobs").mkdir(parents=True)
    monkeypatch.setattr(settings, "upload_dir", str(upload))
    monkeypatch.setattr(settings, "evidence_dir", str(evidence))
    return tmp_path


def _make_video(path: Path, frames: int = 12, size: tuple[int, int] = (320, 240)) -> None:
    cv2 = pytest.importorskip("cv2")
    numpy = pytest.importorskip("numpy")

    writer = cv2.VideoWriter(
        str(path), cv2.VideoWriter_fourcc(*"mp4v"), 10.0, size
    )
    assert writer.isOpened()
    for index in range(frames):
        frame = numpy.full((size[1], size[0], 3), 35, dtype=numpy.uint8)
        x = 20 + index * 8
        cv2.rectangle(frame, (x, 90), (x + 48, 138), (30, 180, 240), -1)
        cv2.putText(
            frame,
            "PHASE 2 TEST",
            (12, 24),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.5,
            (240, 240, 240),
            1,
            cv2.LINE_AA,
        )
        writer.write(frame)
    writer.release()
    assert path.is_file() and path.stat().st_size > 0


def _upload(client, headers, path: Path, content_type: str = "video/mp4"):
    with path.open("rb") as handle:
        return client.post(
            "/api/videos/upload",
            headers=headers,
            files={"file": (path.name, handle, content_type)},
        )


def _login_headers(client, email: str, password: str) -> dict:
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_upload_rejects_bad_extension(client, admin_headers):
    response = client.post(
        "/api/videos/upload",
        headers=admin_headers,
        files={"file": ("notes.txt", b"not a video", "text/plain")},
    )
    assert response.status_code == 415


def test_upload_rejects_unreadable_video(client, admin_headers):
    response = client.post(
        "/api/videos/upload",
        headers=admin_headers,
        files={"file": ("broken.mp4", b"this is not an mp4", "video/mp4")},
    )
    assert response.status_code == 422


def test_upload_rejects_oversized_file(client, admin_headers, monkeypatch):
    monkeypatch.setattr(settings, "max_upload_size_mb", 1)
    response = client.post(
        "/api/videos/upload",
        headers=admin_headers,
        files={"file": ("big.mp4", b"x" * (1024 * 1024 + 64), "video/mp4")},
    )
    assert response.status_code == 413


def test_viewer_cannot_upload_or_process(client, admin_headers, media_dirs):
    payload = {
        "name": "Read Only Viewer",
        "email": "viewer-phase2@example.com",
        "password": "ViewerPass123!",
        "role": "viewer",
    }
    created = client.post("/api/auth/register", json=payload, headers=admin_headers)
    assert created.status_code == 201, created.text
    viewer_headers = _login_headers(client, payload["email"], payload["password"])

    video = media_dirs / "blocked.mp4"
    _make_video(video, frames=4)
    response = _upload(client, viewer_headers, video)
    assert response.status_code == 403


def test_process_endpoint_queues_job(client, admin_headers, media_dirs, monkeypatch):
    video = media_dirs / "queue.mp4"
    _make_video(video, frames=5)
    uploaded = _upload(client, admin_headers, video)
    assert uploaded.status_code == 202, uploaded.text
    job_id = uploaded.json()["id"]

    queued: list[int] = []

    def fake_enqueue(value: int) -> bool:
        queued.append(value)
        return True

    monkeypatch.setattr(job_manager, "enqueue_job", fake_enqueue)
    response = client.post(f"/api/videos/jobs/{job_id}/process", headers=admin_headers)
    assert response.status_code == 202, response.text
    assert response.json()["status"] == "queued"
    assert queued == [job_id]


def test_video_pipeline_completes_and_streams_output(client, admin_headers, admin_token, media_dirs):
    video = media_dirs / "pipeline.mp4"
    _make_video(video, frames=12)

    uploaded = _upload(client, admin_headers, video)
    assert uploaded.status_code == 202, uploaded.text
    job_id = uploaded.json()["id"]
    assert uploaded.json()["status"] == "queued"
    assert uploaded.json()["has_source"] is True

    from app.services.video_processor import process_job

    process_job(job_id)

    job_response = client.get(f"/api/videos/jobs/{job_id}", headers=admin_headers)
    assert job_response.status_code == 200
    job = job_response.json()
    assert job["status"] == "completed", job
    assert job["progress"] == 100.0
    assert job["processed_frames"] == 12
    assert job["has_output"] is True
    assert job["stats"]["frames_processed"] == 12
    assert job["stats"]["detector"]["tracker"] == settings.tracker_config
    assert job["stats"]["processing_fps"] > 0

    output_file = media_dirs / "evidence" / "jobs" / str(job_id) / "annotated.webm"
    assert output_file.is_file() and output_file.stat().st_size > 0

    output_url = f"/api/videos/jobs/{job_id}/output"
    assert client.get(output_url).status_code == 401

    ranged = client.get(output_url, headers={**admin_headers, "Range": "bytes=0-99"})
    assert ranged.status_code == 206
    assert ranged.headers["content-range"].startswith("bytes 0-99/")
    assert len(ranged.content) == 100

    query_auth = client.get(f"{output_url}?token={admin_token}")
    assert query_auth.status_code == 200

    source = client.get(f"/api/videos/jobs/{job_id}/source", headers=admin_headers)
    assert source.status_code == 200

    stats = client.get("/api/videos/stats", headers=admin_headers)
    assert stats.status_code == 200
    body = stats.json()
    assert body["completed"] >= 1
    assert body["frames_processed"] >= 12

    vehicles = client.get("/api/vehicles", headers=admin_headers)
    assert vehicles.status_code == 200
    assert vehicles.json()["limit"] == 25
    assert isinstance(vehicles.json()["items"], list)
