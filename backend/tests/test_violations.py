"""API tests for violation records, review workflow and analytics."""
from __future__ import annotations

from datetime import datetime, timezone

import pytest

from app.database import SessionLocal
from app.models import Camera, ProcessingJob, Vehicle, Violation


def _seed_violation(
    violation_type: str = "triple_riding",
    status: str = "pending",
    confidence: float = 0.82,
) -> tuple[int, int, int]:
    db = SessionLocal()
    try:
        camera = Camera(
            camera_name=f"Test camera {violation_type}",
            location="Test junction",
            permitted_direction="left_to_right",
            configuration={"violation_rules": {"triple_riding": {"enabled": True}}},
        )
        db.add(camera)
        db.flush()

        job = ProcessingJob(
            video_name=f"{violation_type}.mp4",
            status="completed",
            progress=100.0,
            total_frames=10,
            processed_frames=10,
            camera_id=camera.id,
            stats_json={
                "stage": "completed",
                "violations": 1,
                "verification": {
                    "single_frame": {
                        "triggers": 4,
                        "unique_tracks": 1,
                        "by_rule": {violation_type: 4},
                    },
                    "suppressed_triggers": {violation_type: 3},
                },
            },
        )
        db.add(job)
        db.flush()

        vehicle = Vehicle(
            tracking_id=42,
            vehicle_type="motorcycle",
            registration_number="Unrecognized",
            job_id=job.id,
            first_detected_at=datetime.now(timezone.utc),
            last_detected_at=datetime.now(timezone.utc),
        )
        db.add(vehicle)
        db.flush()

        violation = Violation(
            vehicle_id=vehicle.id,
            camera_id=camera.id,
            violation_type=violation_type,
            confidence_score=confidence,
            event_timestamp=datetime.now(timezone.utc),
            video_timestamp="00:00:03.250",
            verification_status=status,
            observation_count=3,
            metadata_json={"rule": violation_type, "verification": "multi_frame"},
        )
        db.add(violation)
        db.commit()
        return violation.id, vehicle.id, job.id
    finally:
        db.close()


def _login_headers(client, email: str, password: str) -> dict:
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_violation_list_filters_and_detail(client, admin_headers):
    violation_id, vehicle_id, job_id = _seed_violation("triple_riding")

    listed = client.get("/api/violations", headers=admin_headers)
    assert listed.status_code == 200, listed.text
    body = listed.json()
    assert body["total"] >= 1
    assert body["limit"] == 25
    assert any(item["id"] == violation_id for item in body["items"])

    filtered = client.get(
        "/api/violations",
        headers=admin_headers,
        params={"violation_type": "triple_riding", "job_id": job_id},
    )
    assert filtered.status_code == 200
    assert filtered.json()["total"] >= 1
    assert all(item["violation_type"] == "triple_riding" for item in filtered.json()["items"])

    detail = client.get(f"/api/violations/{violation_id}", headers=admin_headers)
    assert detail.status_code == 200, detail.text
    payload = detail.json()
    assert payload["vehicle_id"] == vehicle_id
    assert payload["tracking_id"] == 42
    assert payload["observation_count"] == 3
    assert payload["reviews"] == []

    summary = client.get("/api/violations/summary", headers=admin_headers)
    assert summary.status_code == 200
    assert summary.json()["total"] >= 1
    assert any(item["violation_type"] == "triple_riding" for item in summary.json()["by_type"])

    missing = client.get("/api/violations/999999", headers=admin_headers)
    assert missing.status_code == 404


def test_review_workflow_and_roles(client, admin_headers):
    violation_id, _, _ = _seed_violation("wrong_side")

    verified = client.patch(
        f"/api/violations/{violation_id}/review",
        headers=admin_headers,
        json={"status": "verified", "comments": "Clear evidence in three frames."},
    )
    assert verified.status_code == 200, verified.text
    body = verified.json()
    assert body["verification_status"] == "verified"
    assert len(body["reviews"]) == 1
    assert body["reviews"][0]["reviewer_role"] == "admin"

    repeated = client.patch(
        f"/api/violations/{violation_id}/review",
        headers=admin_headers,
        json={"status": "verified"},
    )
    assert repeated.status_code == 409

    no_comment = client.patch(
        f"/api/violations/{violation_id}/review",
        headers=admin_headers,
        json={"status": "rejected"},
    )
    assert no_comment.status_code == 422

    payload = {
        "name": "Phase Five Viewer",
        "email": "viewer-phase5@example.com",
        "password": "ViewerPass123!",
        "role": "viewer",
    }
    created = client.post("/api/auth/register", json=payload, headers=admin_headers)
    assert created.status_code == 201, created.text
    viewer_headers = _login_headers(client, payload["email"], payload["password"])

    forbidden = client.patch(
        f"/api/violations/{violation_id}/review",
        headers=viewer_headers,
        json={"status": "rejected", "comments": "not allowed"},
    )
    assert forbidden.status_code == 403


def test_analytics_dashboard_daily_and_comparison(client, admin_headers):
    _seed_violation("red_light")

    dashboard = client.get("/api/analytics/dashboard", headers=admin_headers)
    assert dashboard.status_code == 200, dashboard.text
    body = dashboard.json()
    assert body["violations"] >= 1
    assert body["vehicles"] >= 1
    assert body["pending"] >= 1
    assert any(item["violation_type"] == "red_light" for item in body["by_type"])
    assert isinstance(body["recent_violations"], list)

    daily = client.get("/api/analytics/daily", headers=admin_headers, params={"days": 7})
    assert daily.status_code == 200
    assert len(daily.json()) == 7
    assert daily.json()[-1]["date"] == datetime.now(timezone.utc).date().isoformat()

    by_type = client.get("/api/analytics/by-type", headers=admin_headers)
    assert by_type.status_code == 200
    assert any(item["violation_type"] == "red_light" for item in by_type.json())

    trends = client.get("/api/analytics/trends", headers=admin_headers, params={"days": 7})
    assert trends.status_code == 200
    assert isinstance(trends.json(), list)

    comparison = client.get("/api/analytics/verification", headers=admin_headers)
    assert comparison.status_code == 200
    body = comparison.json()
    assert "totals" in body
    assert body["totals"]["single_frame_triggers"] >= 0
    assert "note" in body["totals"]
    assert isinstance(body["jobs"], list)
    assert any(job["multi_frame_events"] >= 1 for job in body["jobs"])


@pytest.mark.parametrize("path", ["/api/violations", "/api/analytics/dashboard"])
def test_analytics_and_violations_require_auth(client, path):
    assert client.get(path).status_code == 401
