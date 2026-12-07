"""Shared pytest fixtures creating an isolated seeded SQLite database for every test session."""

from __future__ import annotations

import importlib.util
from pathlib import Path
import sys

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.app.core.database import build_engine, get_db, init_db
from backend.app.core.security import hash_password
from backend.app.main import app
from backend.app.models.entities import UserProfile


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
def client(seeded_engine):
    TestingSession = sessionmaker(bind=seeded_engine, autoflush=False, autocommit=False, expire_on_commit=False)

    def _override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as tc:
        yield tc
    app.dependency_overrides.clear()
