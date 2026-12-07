"""Shared paths, JSON I/O, structured logging, and exponential-backoff retry helpers."""

from __future__ import annotations

import importlib.util
import json
import logging
import sys
import time
from pathlib import Path
from typing import Any, Callable, TypeVar


PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATA_ENG_DIR = PROJECT_ROOT / "data-engineering"
SOURCES_DIR = DATA_ENG_DIR / "datasets" / "sources"
RAW_DIR = DATA_ENG_DIR / "datasets" / "raw"
STAGED_DIR = DATA_ENG_DIR / "datasets" / "staged"
CURATED_DIR = DATA_ENG_DIR / "datasets" / "curated"

for _d in (RAW_DIR, STAGED_DIR, CURATED_DIR):
    _d.mkdir(parents=True, exist_ok=True)

if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

T = TypeVar("T")


def get_etl_logger(name: str) -> logging.Logger:
    """Configure a consistent structured console logger for ETL stages."""
    logger = logging.getLogger(name)
    if not logger.handlers:
        handler = logging.StreamHandler()
        formatter = logging.Formatter(
            '{"ts":"%(asctime)s","logger":"%(name)s","level":"%(levelname)s","msg":"%(message)s"}'
        )
        handler.setFormatter(formatter)
        logger.addHandler(handler)
        logger.setLevel(logging.INFO)
    return logger


def read_json(path: Path) -> Any:
    """Read UTF-8 JSON from disk."""
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, payload: Any) -> Path:
    """Write formatted UTF-8 JSON to disk, creating parent folders."""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return path


def load_module(module_name: str, file_path: Path):
    """Load module cleanly while registering it in sys.modules for Pydantic annotations."""
    if module_name in sys.modules:
        return sys.modules[module_name]
    spec = importlib.util.spec_from_file_location(module_name, file_path)
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = mod
    spec.loader.exec_module(mod)
    return mod


def with_retry(fn: Callable[[], T], max_attempts: int = 3, base_delay_s: float = 0.5, logger: logging.Logger | None = None) -> T:
    """Execute fn with exponential backoff retries on transient failures."""
    last_exc: Exception | None = None
    for attempt in range(1, max_attempts + 1):
        try:
            return fn()
        except Exception as exc:
            last_exc = exc
            if attempt >= max_attempts:
                break
            delay = base_delay_s * (2 ** (attempt - 1))
            if logger:
                logger.warning(f"Attempt {attempt} failed ({exc}); retrying in {delay:.1f}s")
            time.sleep(delay)
    raise last_exc  # type: ignore[misc]
