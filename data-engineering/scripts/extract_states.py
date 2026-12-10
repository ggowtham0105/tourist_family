"""Stage 1 & 2: Extract Indian States, Union Territories, TN legacy districts, categories, and sources."""

from __future__ import annotations

import importlib.util
from pathlib import Path
from typing import Any, Dict

_COMMON_PATH = Path(__file__).resolve().parents[1] / "pipelines" / "etl_common.py"
_SPEC = importlib.util.spec_from_file_location("etl_common", _COMMON_PATH)
etl_common = importlib.util.module_from_spec(_SPEC)
assert _SPEC and _SPEC.loader
_SPEC.loader.exec_module(etl_common)


def extract_states() -> Dict[str, Any]:
    """Load verified State/UT registry, categories, sources, and TN 38 districts into raw storage."""
    logger = etl_common.get_etl_logger("etl.extract_states")
    states = etl_common.read_json(etl_common.SOURCES_DIR / "states_and_uts.json")
    meta = etl_common.read_json(etl_common.SOURCES_DIR / "categories_and_sources.json")
    tn_districts = etl_common.read_json(etl_common.SOURCES_DIR / "tn_districts_legacy.json")

    raw_payload = {
        "states": states,
        "categories": meta["categories"],
        "sources": meta["sources"],
        "tn_districts": tn_districts,
    }
    out_path = etl_common.write_json(etl_common.RAW_DIR / "states_raw.json", raw_payload)
    logger.info(
        f"Extracted {len(states)} states/UTs, {len(tn_districts)} TN districts, "
        f"{len(meta['categories'])} categories -> {out_path.name}"
    )
    return raw_payload


if __name__ == "__main__":
    extract_states()

