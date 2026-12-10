"""Stage 5: Detect and quarantine duplicate destinations before loading."""

from __future__ import annotations

import importlib.util
from pathlib import Path
from typing import Any, Dict, List, Tuple

_ROOT = Path(__file__).resolve().parents[1]
_COMMON_SPEC = importlib.util.spec_from_file_location("etl_common", _ROOT / "pipelines" / "etl_common.py")
etl_common = importlib.util.module_from_spec(_COMMON_SPEC)
assert _COMMON_SPEC and _COMMON_SPEC.loader
_COMMON_SPEC.loader.exec_module(etl_common)

_CLEANER_SPEC = importlib.util.spec_from_file_location("cleaner", _ROOT / "transformations" / "cleaner.py")
cleaner = importlib.util.module_from_spec(_CLEANER_SPEC)
assert _CLEANER_SPEC and _CLEANER_SPEC.loader
_CLEANER_SPEC.loader.exec_module(cleaner)


def detect_duplicates(valid_records: List[Dict[str, Any]] | None = None) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Deduplicate validated destinations using slug, fuzzy name, and spatial proximity."""
    logger = etl_common.get_etl_logger("etl.detect_duplicates")
    records = (
        valid_records
        if valid_records is not None
        else etl_common.read_json(etl_common.STAGED_DIR / "destinations_valid.json")
    )
    curated, duplicates = cleaner.detect_duplicate_destinations(records)
    etl_common.write_json(etl_common.CURATED_DIR / "destinations_curated.json", curated)
    etl_common.write_json(etl_common.STAGED_DIR / "destinations_duplicates.json", duplicates)
    logger.info(f"Deduplication complete: {len(curated)} unique curated, {len(duplicates)} duplicates filtered")
    return curated, duplicates


if __name__ == "__main__":
    detect_duplicates()

