"""Stage 1 & 2: Extract India-wide curated destinations and attractions into raw staging."""

from __future__ import annotations

import importlib.util
from pathlib import Path
from typing import Any, Dict, List

_COMMON_PATH = Path(__file__).resolve().parents[1] / "pipelines" / "etl_common.py"
_SPEC = importlib.util.spec_from_file_location("etl_common", _COMMON_PATH)
etl_common = importlib.util.module_from_spec(_SPEC)
assert _SPEC and _SPEC.loader
_SPEC.loader.exec_module(etl_common)


def extract_destinations() -> List[Dict[str, Any]]:
    """Read curated verified destination catalog and persist raw extraction snapshot."""
    logger = etl_common.get_etl_logger("etl.extract_destinations")
    destinations = etl_common.read_json(etl_common.SOURCES_DIR / "india_destinations_catalog.json")
    out_path = etl_common.write_json(etl_common.RAW_DIR / "destinations_raw.json", destinations)
    logger.info(f"Extracted {len(destinations)} destination records -> {out_path.name}")
    return destinations


if __name__ == "__main__":
    extract_destinations()

