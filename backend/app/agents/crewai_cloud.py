"""CrewAI Cloud Enterprise API client preserving legacy Namma TN Guide integration."""

from __future__ import annotations

import asyncio
import json
import logging
from typing import Any, Dict, Optional

import httpx

from backend.app.core.config import get_settings


logger = logging.getLogger("yatraverse")

# Required by upstream CrewAI Cloud prompt templates containing literal JSON braces
CREWAI_REQUIRED_PLACEHOLDERS = [
    '{"guide_id": "...", "status": "FAILED", "error": "..."',
    '{"weather_available": false, "recommend_indoor": false, "warning": null, "date": "{travel_date',
    '{district data',
    'district data',
    '{"guide_id": "{guide_id',
    '{"name": "Place Name", "entry_fee": 50.0',
    '{"weather_available": false, "recommend_indoor": false, "warning": null',
    '{"km": null, "minutes": null',
    '{"guide_id": "...", "status": "VALID", "validated_input": {{...',
    '{"day": 1, "stops": [{{"place_id": "...", "name": "...", "score": ..., "visit_minutes": ..., "travel_minutes": ..., "type": "place"',
]


async def kickoff_and_poll_crewai(inputs: Dict[str, Any], timeout_s: float = 28.0) -> Optional[Dict[str, Any]]:
    """Trigger CrewAI Cloud /kickoff and poll /status/{id} safely within timeout."""
    settings = get_settings()
    base_url = settings.effective_crewai_url.rstrip("/")
    token = settings.effective_crewai_token
    if not base_url:
        return None

    if base_url.endswith("/kickoff"):
        base_url = base_url[: -len("/kickoff")]

    crew_inputs = dict(inputs)
    for key in CREWAI_REQUIRED_PLACEHOLDERS:
        crew_inputs.setdefault(key, "")

    headers = {"Content-Type": "application/json", "User-Agent": "YatraVerseAI-Backend/2.0"}
    if token:
        headers["Authorization"] = f"Bearer {token}"

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            kick_resp = await client.post(f"{base_url}/kickoff", json={"inputs": crew_inputs}, headers=headers)
            kick_resp.raise_for_status()
            kick_data = kick_resp.json()
            kickoff_id = kick_data.get("kickoff_id") or kick_data.get("id")
            if not kickoff_id:
                return None

            elapsed = 0.0
            poll_interval = 2.0
            while elapsed < timeout_s:
                await asyncio.sleep(poll_interval)
                elapsed += poll_interval
                st_resp = await client.get(f"{base_url}/status/{kickoff_id}", headers=headers)
                if st_resp.status_code != 200:
                    continue
                status_json = st_resp.json()
                state = str(status_json.get("state") or status_json.get("status") or "").upper()
                if state in {"SUCCESS", "COMPLETED", "FINISHED"} or status_json.get("result_json") or status_json.get("result"):
                    raw = status_json.get("result_json") or status_json.get("result")
                    if isinstance(raw, str):
                        try:
                            return json.loads(raw)
                        except json.JSONDecodeError:
                            return {"raw_text": raw}
                    if isinstance(raw, dict):
                        return raw
                if state in {"FAILED", "ERROR"}:
                    logger.warning('"CrewAI Cloud reported failure for kickoff_id=%s"', kickoff_id)
                    return None
    except Exception as exc:
        logger.warning('"CrewAI Cloud execution skipped/failed: %s"', exc)
    return None

