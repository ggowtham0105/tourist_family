"""Shared pytest fixtures creating an isolated seeded SQLite database for every test session."""

from __future__ import annotations

import importlib.util
import os
from pathlib import Path
import sys

# Ensure tests never connect to live Supabase even when .env defines DATABASE_URL
os.environ["DATABASE_URL"] = ""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.app.core.config import get_settings
from backend.app.core.database import build_engine, get_db, init_db
from backend.app.core.security import hash_password
import backend.app.main as main_module
from backend.app.main import app
from backend.app.models.entities import UserProfile


@pytest.fixture(autouse=True)
def _isolate_external_api_keys(monkeypatch):
    """Ensure automated unit/integration tests stay offline and deterministic even when .env has live keys."""
    settings = get_settings()
    for field in (
        "google_maps_api_key",
        "openai_api_key",
        "gemini_api_key",
        "anthropic_api_key",
        "crewai_url",
        "crewai_bearer_token",
        "webhook_url",
        "bearer_token",
    ):
        monkeypatch.setattr(settings, field, "")


@pytest.fixture(scope="session")
def test_db_url(tmp_path_factory) -> str:
    db_path = tmp_path_factory.mktemp("db") / "yatraverse_test.db"
    return f"sqlite:///{db_path.as_posix()}"


@pytest.fixture(scope="session")
def seeded_engine(test_db_url: str):
    eng = build_engine(test_db_url)
    init_db(eng)

    runner_path = ROOT_DIR / "data-engineering" / "scripts" / "run_pipeline.py"
    spec = importlib.util.spec_from_file_location("test_etl_runner", runner_path)
    mod = importlib.util.module_from_spec(spec)
    sys.modules["test_etl_runner"] = mod
    assert spec and spec.loader
    spec.loader.exec_module(mod)
    mod.run_pipeline(database_url=test_db_url)

    TestingSession = sessionmaker(bind=eng, autoflush=False, autocommit=False, expire_on_commit=False)
    with TestingSession() as db:
        db.add(UserProfile(
            email="admin@yatraverse.com",
            full_name="YatraVerse Admin",
            role="admin",
            password_hash=hash_password("AdminPass123!"),
            is_active=True,
        ))
        db.commit()

    return eng


@pytest.fixture()
def client(seeded_engine, monkeypatch):
    TestingSession = sessionmaker(bind=seeded_engine, autoflush=False, autocommit=False, expire_on_commit=False)

    def _override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    monkeypatch.setattr(main_module, "SessionLocal", TestingSession)
    monkeypatch.setattr(main_module, "init_db", lambda target_engine=None: init_db(target_engine or seeded_engine))
    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as tc:
        yield tc
    app.dependency_overrides.clear()
