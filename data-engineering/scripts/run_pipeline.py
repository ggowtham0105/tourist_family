"""End-to-end YatraVerse AI Tourism Data Pipeline orchestrator (Stages 1 to 7)."""

from __future__ import annotations

import importlib.util
from pathlib import Path
from typing import Any, Dict, Optional

_SCRIPTS_DIR = Path(__file__).resolve().parent
_COMMON_SPEC = importlib.util.spec_from_file_location("etl_common", _SCRIPTS_DIR.parent / "pipelines" / "etl_common.py")
etl_common = importlib.util.module_from_spec(_COMMON_SPEC)
assert _COMMON_SPEC and _COMMON_SPEC.loader
_COMMON_SPEC.loader.exec_module(etl_common)


def _load_script(name: str):
    return etl_common.load_module(f"etl_script_{name}", _SCRIPTS_DIR / f"{name}.py")


def run_pipeline(database_url: Optional[str] = None) -> Dict[str, Any]:
    """Execute Extract -> Raw -> Transform -> Validate -> Deduplicate -> Load -> Monitor."""
    logger = etl_common.get_etl_logger("etl.run_pipeline")

    mod_extract_states = _load_script("extract_states")
    mod_extract_dests = _load_script("extract_destinations")
    mod_clean = _load_script("clean_destinations")
    mod_validate = _load_script("validate_records")
    mod_dedup = _load_script("detect_duplicates")
    mod_load = _load_script("load_supabase")

    states_raw = etl_common.with_retry(mod_extract_states.extract_states, logger=logger)
    dests_raw = etl_common.with_retry(mod_extract_dests.extract_destinations, logger=logger)
    cleaned = mod_clean.clean_destinations(dests_raw)
    valid, rejected = mod_validate.validate_records(cleaned)
    curated, duplicates = mod_dedup.detect_duplicates(valid)

    stats = {
        "extracted": len(dests_raw),
        "validated": len(valid),
        "rejected": len(rejected),
        "duplicates": len(duplicates),
    }
    loaded_counts = etl_common.with_retry(
        lambda: mod_load.load_curated_data(
            database_url=database_url,
            curated_destinations=curated,
            stats=stats,
        ),
        logger=logger,
    )

    summary = {
        "status": "completed",
        "states_extracted": len(states_raw["states"]),
        "tn_districts_extracted": len(states_raw["tn_districts"]),
        **stats,
        "loaded": loaded_counts,
    }
    etl_common.write_json(etl_common.CURATED_DIR / "pipeline_summary.json", summary)
    logger.info(f"ETL pipeline finished successfully: {summary}")
    return summary


if __name__ == "__main__":
    run_pipeline()
