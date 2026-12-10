"""Tests for Python ETL validation, coordinate bounds checking, deduplication, and idempotent loading."""

from __future__ import annotations

import importlib.util
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.orm import sessionmaker

from backend.app.core.database import build_engine
from backend.app.models.entities import DataIngestionLog, Destination, District, State

ROOT_DIR = Path(__file__).resolve().parents[2]


def _load(rel_path: str, name: str):
    spec = importlib.util.spec_from_file_location(name, ROOT_DIR / rel_path)
    mod = importlib.util.module_from_spec(spec)
    import sys
    sys.modules[name] = mod
    assert spec and spec.loader
    spec.loader.exec_module(mod)
    return mod


def test_coordinate_bounds_and_schema_validation():
    validators = _load("data-engineering/validators/tourism_validators.py", "test_tv")
    assert validators.is_valid_india_coordinate(9.9195, 78.1193) is True
    assert validators.is_valid_india_coordinate(None, None) is True
    assert validators.is_valid_india_coordinate(51.5074, -0.1278) is False  # London rejected

    sample_batch = [
        {
            "state_code": "TN",
            "district_name": "Madurai",
            "district_slug": "madurai",
            "name": "Valid Place",
            "slug": "valid-place",
            "summary": "A valid heritage place in Tamil Nadu.",
            "description": "Detailed description of valid heritage place.",
            "latitude": 9.91,
            "longitude": 78.11,
        },
        {
            "state_code": "TN",
            "district_name": "Madurai",
            "district_slug": "madurai",
            "name": "Invalid Coords",
            "slug": "invalid-coords",
            "summary": "Should be rejected for out-of-India coords.",
            "description": "Out of bounds coordinates.",
            "latitude": 0.0,
            "longitude": 0.0,
        },
    ]
    valid, rejected = validators.validate_destination_batch(sample_batch)
    assert len(valid) == 1
    assert len(rejected) == 1
    assert rejected[0]["slug"] == "invalid-coords"


def test_duplicate_detection_catches_slug_and_fuzzy_matches():
    cleaner = _load("data-engineering/transformations/cleaner.py", "test_cl")
    records = [
        {"state_code": "RJ", "name": "Jaipur Pink City", "slug": "jaipur-pink-city", "latitude": 26.9124, "longitude": 75.7873},
        {"state_code": "RJ", "name": "Jaipur Pink City Clone", "slug": "jaipur-pink-city", "latitude": 26.9124, "longitude": 75.7873},
        {"state_code": "RJ", "name": "Jaipur — The Pink City", "slug": "jaipur-the-pink-city", "latitude": 26.9130, "longitude": 75.7875},
    ]
    unique, dups = cleaner.detect_duplicate_destinations(records)
    assert len(unique) == 1
    assert len(dups) == 2


def test_end_to_end_etl_pipeline_is_idempotent(tmp_path):
    runner = _load("data-engineering/scripts/run_pipeline.py", "test_run_pipe")
    db_url = f"sqlite:///{(tmp_path / 'etl_test.db').as_posix()}"

    first = runner.run_pipeline(database_url=db_url)
    second = runner.run_pipeline(database_url=db_url)

    assert first["rejected"] == 0
    assert second["states_extracted"] == 36
    assert second["tn_districts_extracted"] == 38

    eng = build_engine(db_url)
    Session = sessionmaker(bind=eng)
    with Session() as db:
        assert db.scalar(select(func.count(State.id))) == 36
        assert db.scalar(select(func.count(DataIngestionLog.id))) == 2
        tn = db.scalar(select(State).where(State.code == "TN"))
        assert db.scalar(select(func.count(District.id)).where(District.state_id == tn.id)) == 38

        dest_urls = [u for u in db.scalars(select(Destination.hero_image_url)).all() if u]
        state_urls = [u for u in db.scalars(select(State.hero_image_url)).all() if u]
        tn_dist_urls = [u for u in db.scalars(select(District.hero_image_url).where(District.state_id == tn.id)).all() if u]
        assert len(dest_urls) == db.scalar(select(func.count(Destination.id)))
        assert len(dest_urls) == len(set(dest_urls))
        assert len(state_urls) == 36 and len(set(state_urls)) == 36
        assert len(tn_dist_urls) == 38 and len(set(tn_dist_urls)) == 38

