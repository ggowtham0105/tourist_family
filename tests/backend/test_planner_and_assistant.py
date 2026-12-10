"""Tests for AI Trip Planner, async jobs, editing, regeneration, edge cases, and Multilingual Assistant."""

from __future__ import annotations


def test_generate_edit_and_regenerate_trip(client):
    res = client.post(
        "/api/trips/generate",
        json={
            "starting_location": "Chennai",
            "destination": "Madurai",
            "start_date": "2026-12-20",
            "end_date": "2026-12-21",
            "adults": 2,
            "children": 1,
            "transport_mode": "train",
            "budget_tier": "moderate",
            "travel_interests": ["temples", "history", "food"],
            "preferred_language": "en",
        },
    )
    assert res.status_code == 200
    data = res.json()
    trip = data["trip"]
    assert trip["duration_days"] == 2
    assert len(trip["days"]) == 2
    assert "Destination Research Agent" in data["agent_telemetry"]["agents_executed"]

    # Edit trip title
    upd = client.put(f"/api/trips/{trip['id']}", json={"title": "Madurai Family Heritage"})
    assert upd.status_code == 200
    assert upd.json()["title"] == "Madurai Family Heritage"

    # Regenerate Day 1
    regen = client.post(f"/api/trips/{trip['id']}/days/1/regenerate")
    assert regen.status_code == 200
    assert len(regen.json()["days"][0]["stops"]) >= 1

    # Shareable lookup by slug
    by_slug = client.get(f"/api/trips/{trip['share_slug']}")
    assert by_slug.status_code == 200


def test_planner_edge_cases_invalid_dates_and_unknown_destination(client):
    bad_dates = client.post(
        "/api/trips/generate",
        json={
            "starting_location": "Delhi",
            "destination": "Jaipur",
            "start_date": "2026-12-25",
            "end_date": "2026-12-20",
            "transport_mode": "car",
        },
    )
    assert bad_dates.status_code == 422

    unknown = client.post(
        "/api/trips/generate",
        json={
            "starting_location": "Delhi",
            "destination": "Imaginary Town 999",
            "start_date": "2026-12-20",
            "end_date": "2026-12-21",
            "transport_mode": "bus",
        },
    )
    assert unknown.status_code == 200
    assert unknown.json()["trip"]["verification_status"] == "needs_review"
    assert len(unknown.json()["trip"]["warnings"]) >= 1


def test_async_trip_generation_job(client):
    job_res = client.post(
        "/api/trips/generate",
        json={
            "starting_location": "Bengaluru",
            "destination": "Hampi",
            "start_date": "2026-12-20",
            "end_date": "2026-12-21",
            "transport_mode": "car",
            "async_mode": True,
        },
    )
    assert job_res.status_code == 200
    job_id = job_res.json()["job_id"]

    poll = client.get(f"/api/trips/jobs/{job_id}")
    assert poll.status_code == 200
    assert poll.json()["status"] in {"queued", "running", "completed"}


def test_assistant_english_and_tamil_queries(client):
    coimbatore_q = client.post(
        "/api/assistant/chat",
        json={"message": "Plan a two-day trip near Coimbatore", "language": "en"},
    )
    assert coimbatore_q.status_code == 200
    assert len(coimbatore_q.json()["suggested_destinations"]) >= 1

    bike_q = client.post(
        "/api/assistant/chat",
        json={"message": "Calculate the cost of a 4-day bike trip", "language": "en"},
    )
    assert bike_q.status_code == 200
    assert bike_q.json()["budget_estimate"]["duration_days"] == 4
    assert bike_q.json()["budget_estimate"]["categories"]["fuel"] > 0

    tamil_q = client.post(
        "/api/assistant/chat",
        json={"message": "கேரளா பட்ஜெட் சுற்றுலா இடங்கள்", "language": "ta"},
    )
    assert tamil_q.status_code == 200
    assert tamil_q.json()["language"] == "ta"

