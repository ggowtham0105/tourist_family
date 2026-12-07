"""Tests for authentication, saved destinations, trip ownership isolation, and admin RBAC."""

from __future__ import annotations


def _register_and_headers(client, email: str, password: str = "Traveler123!", name: str = "Test Traveler"):
    res = client.post(
        "/api/auth/register",
        json={"email": email, "password": password, "full_name": name, "home_city": "Chennai"},
    )
    assert res.status_code == 201, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}, res.json()["user"]


def test_register_login_and_duplicate_email(client):
    headers, user = _register_and_headers(client, "asha@example.com", name="Asha")
    assert user["role"] == "traveler"

    dup = client.post(
        "/api/auth/register",
        json={"email": "asha@example.com", "password": "Traveler123!", "full_name": "Asha"},
    )
    assert dup.status_code == 409

    bad_login = client.post("/api/auth/login", json={"email": "asha@example.com", "password": "wrong"})
    assert bad_login.status_code == 401

    ok_login = client.post("/api/auth/login", json={"email": "asha@example.com", "password": "Traveler123!"})
    assert ok_login.status_code == 200

    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == "asha@example.com"


def test_saved_destinations_and_private_trip_isolation(client):
    h1, _ = _register_and_headers(client, "user1@example.com", name="User One")
    h2, _ = _register_and_headers(client, "user2@example.com", name="User Two")

    dests = client.get("/api/destinations?limit=1").json()["items"]
    dest_id = dests[0]["id"]

    saved = client.post("/api/saved-destinations", json={"destination_id": dest_id, "is_favorite": True}, headers=h1)
    assert saved.status_code == 201
    assert len(client.get("/api/saved-destinations", headers=h1).json()) == 1
    assert len(client.get("/api/saved-destinations", headers=h2).json()) == 0

    # User 1 creates a private trip
    trip_res = client.post(
        "/api/trips/generate",
        headers=h1,
        json={
            "starting_location": "Chennai",
            "destination": "Madurai",
            "start_date": "2026-12-20",
            "end_date": "2026-12-21",
            "adults": 2,
            "children": 0,
            "transport_mode": "car",
            "budget_tier": "moderate",
            "travel_interests": ["temples"],
            "is_public": False,
        },
    )
    assert trip_res.status_code == 200
    trip_id = trip_res.json()["trip"]["id"]

    # User 2 cannot read, update, or delete User 1's private trip
    assert client.get(f"/api/trips/{trip_id}", headers=h2).status_code == 403
    assert client.put(f"/api/trips/{trip_id}", headers=h2, json={"title": "Hijack"}).status_code == 403
    assert client.delete(f"/api/trips/{trip_id}", headers=h2).status_code == 403


def test_admin_rbac_and_governance_workflows(client):
    traveler_headers, _ = _register_and_headers(client, "regular@example.com", name="Regular")
    assert client.get("/api/admin/analytics").status_code == 401
    assert client.get("/api/admin/analytics", headers=traveler_headers).status_code == 403

    admin_login = client.post(
        "/api/auth/login",
        json={"email": "admin@yatraverse.com", "password": "AdminPass123!"},
    )
    assert admin_login.status_code == 200
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

    analytics = client.get("/api/admin/analytics", headers=admin_headers)
    assert analytics.status_code == 200
    counts = analytics.json()["counts"]
    assert counts["states_and_uts"] == 36
    assert counts["destinations_verified"] >= 45

    dups = client.get("/api/admin/duplicates", headers=admin_headers)
    assert dups.status_code == 200
    assert dups.json()["duplicate_candidates"] == []

    # Review submission + admin moderation
    dest = client.get("/api/destinations/madurai-heritage-core").json()
    rev = client.post(
        f"/api/destinations/{dest['id']}/reviews",
        headers=traveler_headers,
        json={"rating": 5, "title": "Incredible architecture", "comment": "Morning darshan is serene and well-organized."},
    )
    assert rev.status_code == 201
    rev_id = rev.json()["id"]

    mod = client.patch(
        f"/api/admin/reviews/{rev_id}",
        headers=admin_headers,
        json={"moderation_status": "approved"},
    )
    assert mod.status_code == 200
    assert mod.json()["moderation_status"] == "approved"
