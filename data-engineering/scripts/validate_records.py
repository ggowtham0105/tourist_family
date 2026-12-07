"""Stage 4: Validate cleaned states and destinations against Pydantic & India coordinate schemas."""

from __future__ import annotations

import importlib.util
from pathlib import Path
from typing import Any, Dict, List, Tuple

_ROOT = Path(__file__).resolve().parents[1]
_COMMON_SPEC = importlib.util.spec_from_file_location("etl_common", _ROOT / "pipelines" / "etl_common.py")
etl_common = importlib.util.module_from_spec(_COMMON_SPEC)
assert _COMMON_SPEC and _COMMON_SPEC.loader
_COMMON_SPEC.loader.exec_module(etl_common)

_VAL_SPEC = importlib.util.spec_from_file_location("tourism_validators", _ROOT / "validators" / "tourism_validators.py")
validators = importlib.util.module_from_spec(_VAL_SPEC)
assert _VAL_SPEC and _VAL_SPEC.loader
import sys
sys.modules["tourism_validators"] = validators
_VAL_SPEC.loader.exec_module(validators)


def validate_records(cleaned_records: List[Dict[str, Any]] | None = None) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Validate destination and state records; separate valid vs rejected records."""
    logger = etl_common.get_etl_logger("etl.validate_records")
    states_raw = etl_common.read_json(etl_common.RAW_DIR / "states_raw.json")["states"]
    for st in states_raw:
        validators.StateRecord.model_validate(st)

    records = (
        cleaned_records
        if cleaned_records is not None
        else etl_common.read_json(etl_common.STAGED_DIR / "destinations_cleaned.json")
    )
    valid, rejected = validators.validate_destination_batch(records)

    etl_common.write_json(etl_common.STAGED_DIR / "destinations_valid.json", valid)
    etl_common.write_json(etl_common.STAGED_DIR / "destinations_rejected.json", rejected)
    logger.info(f"Validation complete: {len(valid)} valid, {len(rejected)} rejected")
    return valid, rejected


if __name__ == "__main__":
    validate_records()
