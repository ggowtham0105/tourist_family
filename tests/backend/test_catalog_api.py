"""Tests for all 36 Indian States/UTs, 38 TN districts, destination filters, and missing data handling."""

from __future__ import annotations


def test_all_states_and_union_territories_present(client):
    res = client.get("/api/states")
    assert res.status_code == 200
    items = res.json()
    assert len(items) == 36
    states_only = [s for s in items if s["territory_type"] == "state"]
    uts_only = [s for s in items if s["territory_type"] == "union_territory"]
    assert len(states_only) == 28
    assert len(uts_only) == 8


def test_tamil_nadu_38_districts_and_multilingual_aliases(client):
    res = client.get("/api/districts/TN")
    assert res.status_code == 200
    assert len(res.json()) == 38

    # Colloquial alias search
    nellai = client.get("/api/districts/tamil-nadu?q=Nellai").json()
    assert any(d["slug"] == "tirunelveli" for d in nellai)

    # Tamil script search
    madurai_ta = client.get("/api/districts/TN?q=மதுரை").json()
    assert any(d["slug"] == "madurai" for d in madurai_ta)


def test_destination_search_filters_and_null_coords_truthfulness(client):
    kerala_budget = client.get("/api/destinations?state=KL&budget_tier=budget").json()
    assert kerala_budget["total"] >= 1

    # Madurai detail keeps Vandiyur Teppakulam with null coords and null unverified hours
    detail_res = client.get("/api/destinations/madurai-heritage-core")
    assert detail_res.status_code == 200
    detail = detail_res.json()
    teppakulam = next(a for a in detail["attractions"] if a["slug"] == "vandiyur-mariamman-teppakulam")
    assert teppakulam["latitude"] is None
    assert teppakulam["longitude"] is None
    assert teppakulam["visiting_hours"] is None
    assert teppakulam["entry_fee_info"] is None


def test_missing_destination_returns_404(client):
    res = client.get("/api/destinations/non-existent-place-xyz")
    assert res.status_code == 404


def test_normalize_supabase_postgres_urls_to_psycopg():
    from backend.app.core.config import normalize_database_url

    assert normalize_database_url("postgres://u:p@host:5432/db") == "postgresql+psycopg://u:p@host:5432/db"
    assert normalize_database_url("postgresql://u:p@host:5432/db") == "postgresql+psycopg://u:p@host:5432/db"
    assert normalize_database_url("postgresql+psycopg://u:p@host:5432/db") == "postgresql+psycopg://u:p@host:5432/db"
    assert normalize_database_url("sqlite:///./local.db") == "sqlite:///./local.db"

