"""Tests for deterministic budget calculations, group splitting, route computation, and API failures."""

from __future__ import annotations

import httpx
from backend.app.core.config import get_settings


def test_deterministic_budget_calculator_and_group_splitting(client):
    calc = client.post(
        "/api/budget/calculate",
        json={
            "duration_days": 3,
            "adults": 2,
            "children": 0,
            "transport_mode": "bike",
            "budget_tier": "budget",
            "estimated_distance_km": 200,
        },
    )
    assert calc.status_code == 200
    body = calc.json()
    cats = body["categories"]
    expected_total = round(sum(cats.values()), 2)
    assert abs(body["total_inr"] - expected_total) < 0.05
    assert body["per_person_inr"] == round(body["total_inr"] / 2, 2)

    # Create trip & test member expense splits
    trip_res = client.post(
        "/api/trips/generate",
        json={
            "starting_location": "Bengaluru",
            "destination": "Coorg",
            "start_date": "2026-12-20",
            "end_date": "2026-12-21",
            "transport_mode": "car",
        },
    ).json()
    trip_id = trip_res["trip"]["id"]

    m1 = client.post(f"/api/trips/{trip_id}/members", json={"name": "Arun"}).json()
    m2 = client.post(f"/api/trips/{trip_id}/members", json={"name": "Divya"}).json()

    e1 = client.post(
        f"/api/trips/{trip_id}/expenses",
        json={
            "category": "accommodation",
            "description": "Homestay",
            "amount_inr": 3000,
            "expense_type": "actual",
            "paid_by_member_id": m1["id"],
        },
    )
    assert e1.status_code == 201

    e2 = client.post(
        f"/api/trips/{trip_id}/expenses",
        json={
            "category": "food",
            "description": "Dinner",
            "amount_inr": 1000,
            "expense_type": "actual",
            "paid_by_member_id": m2["id"],
        },
    )
    assert e2.status_code == 201

    summary = client.get(f"/api/trips/{trip_id}/budget-summary").json()
    assert summary["total_actual_inr"] == 4000.0
    settlements = {s["name"]: s for s in summary["member_settlements"]}
    assert settlements["Arun"]["net_balance_inr"] == 1000.0
    assert settlements["Divya"]["net_balance_inr"] == -1000.0


def test_route_computation_without_api_key_never_fakes_road_durations(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "google_maps_api_key", "")
    res = client.post(
        "/api/routes/compute",
        json={
            "waypoints": [
                {"name": "Chennai", "latitude": 13.0827, "longitude": 80.2707},
                {"name": "Madurai", "latitude": 9.9252, "longitude": 78.1198},
            ],
            "transport_mode": "car",
            "optimize_waypoints": False,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["is_verified_road_route"] is False
    assert data["total_duration_minutes"] is None
    assert 400 < data["total_distance_km"] < 460


def test_weather_upstream_failure_fallback(client, monkeypatch):
    async def _fail_get(*_args, **_kwargs):
        raise httpx.ConnectError("Simulated network outage")

    monkeypatch.setattr(httpx.AsyncClient, "get", _fail_get)
    res = client.get("/api/weather/madurai-heritage-core")
    assert res.status_code == 200
    assert res.json()["weather_available"] is False

