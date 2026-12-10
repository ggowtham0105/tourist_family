"""Stage 3: Clean and normalize destination and attraction records."""

from __future__ import annotations

import importlib.util
from pathlib import Path
from typing import Any, Dict, List

_ROOT = Path(__file__).resolve().parents[1]
_COMMON_SPEC = importlib.util.spec_from_file_location("etl_common", _ROOT / "pipelines" / "etl_common.py")
etl_common = importlib.util.module_from_spec(_COMMON_SPEC)
assert _COMMON_SPEC and _COMMON_SPEC.loader
_COMMON_SPEC.loader.exec_module(etl_common)

_CLEANER_SPEC = importlib.util.spec_from_file_location("cleaner", _ROOT / "transformations" / "cleaner.py")
cleaner = importlib.util.module_from_spec(_CLEANER_SPEC)
assert _CLEANER_SPEC and _CLEANER_SPEC.loader
_CLEANER_SPEC.loader.exec_module(cleaner)


def clean_destinations(raw_records: List[Dict[str, Any]] | None = None) -> List[Dict[str, Any]]:
    """Normalize text, nulls, slugs, categories, and coordinates for extracted destinations."""
    logger = etl_common.get_etl_logger("etl.clean_destinations")
    records = raw_records if raw_records is not None else etl_common.read_json(etl_common.RAW_DIR / "destinations_raw.json")
    cleaned = [cleaner.clean_destination_record(rec) for rec in records]
    out_path = etl_common.write_json(etl_common.STAGED_DIR / "destinations_cleaned.json", cleaned)
    logger.info(f"Cleaned {len(cleaned)} destination records -> {out_path.name}")
    return cleaned


if __name__ == "__main__":
    clean_destinations()

