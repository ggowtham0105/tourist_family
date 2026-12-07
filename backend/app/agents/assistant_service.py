"""Multilingual AI Travel Assistant grounded in DB records & deterministic calculations."""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Optional

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from backend.app.core.config import get_settings
from backend.app.models.entities import Attraction, Destination, District, State
from backend.app.schemas.trips import AssistantChatIn, BudgetCalculateIn
from backend.app.services.budget_service import calculate_deterministic_budget
from backend.app.services.geo_service import haversine_km


logger = logging.getLogger("yatraverse")

# Extensible Indian language dictionary (English & Tamil active; ready for hi, ml, te, kn)
LANGUAGE_PACKS: Dict[str, Dict[str, str]] = {
    "en": {
        "no_match": "I could not find a matching verified destination in our current catalog for that query. Try asking about a state (Kerala, Rajasthan, Tamil Nadu), a city (Ooty, Madurai, Jaipur), budget trips, or December getaways.",
        "budget_header": "Deterministic Cost Estimate",
        "disclaimer": "All recommendations are grounded in verified YatraVerse records. Confirm local opening hours and fares before departure.",
    },
    "ta": {
        "no_match": "உங்கள் கேள்விக்குப் பொருத்தமான சரிபார்க்கப்பட்ட சுற்றுலா தலம் தற்போது பட்டியலில் கிடைக்கவில்லை. தமிழ்நாடு, கேரளா, ராஜஸ்தான், ஊட்டி, மதுரை அல்லது பட்ஜெட் பயணங்களைப் பற்றி கேளுங்கள்.",
        "budget_header": "உத்தேச செலவு கணக்கீடு",
        "disclaimer": "அனைத்து பரிந்துரைகளும் YatraVerse சரிபார்க்கப்பட்ட தரவுகளிலிருந்து வழங்கப்படுகின்றன. பயணத்திற்கு முன் நேரத்தை உறுதிசெய்யவும்.",
    },
}


def _find_matching_destinations(db: Session, query: str) -> List[Destination]:
    ql = query.lower()
    dests = db.scalars(
        select(Destination)
        .options(selectinload(Destination.state), selectinload(Destination.district), selectinload(Destination.category), selectinload(Destination.attractions))
        .where(Destination.verification_status == "verified")
    ).all()

    scored: List[tuple[int, Destination]] = []
    tokens = [t for t in re.findall(r"[a-zA-Z0-9\u0B80-\u0BFF]+", ql) if len(t) >= 3]

    # Season / budget / vibe filters extracted from natural language
    wants_budget = any(w in ql for w in ["budget", "cheap", "affordable", "சிக்கன", "குறைந்த"])
    wants_family = any(w in ql for w in ["family", "kids", "குடும்ப"])
    wants_december = any(w in ql for w in ["december", "winter", "டிசம்பர்", "குளிர்"])

    for d in dests:
        score = 0
        haystack = " ".join([
            d.name.lower(),
            (d.local_name or "").lower(),
            d.summary.lower(),
            d.state.name.lower() if d.state else "",
            d.district.name.lower() if d.district else "",
            " ".join(str(t).lower() for t in (d.tags or [])),
            " ".join(str(a).lower() for a in (d.activities or [])),
        ])
        for tok in tokens:
            if tok in haystack:
                score += 3
        if wants_budget and d.budget_tier == "budget":
            score += 4
        if wants_family and ("family" in (d.tags or []) or "family" in haystack):
            score += 3
        if wants_december and d.best_visiting_season and any(m in d.best_visiting_season.lower() for m in ["october", "november", "december", "january"]):
            score += 3
        if score > 0:
            scored.append((score + (d.popularity_score // 25), d))

    scored.sort(key=lambda x: (-x[0], x[1].name))
    return [d for _, d in scored[:5]]


async def handle_assistant_chat(db: Session, req: AssistantChatIn) -> Dict[str, Any]:
    """Answer user travel queries in English or Tamil using DB records, deterministic math, and optional LLM."""
    lang = req.language if req.language in LANGUAGE_PACKS else "en"
    pack = LANGUAGE_PACKS[lang]
    q = req.message.strip()
    ql = q.lower()

    suggestions: List[Dict[str, Any]] = []
    budget_estimate: Optional[Dict[str, Any]] = None

    # 1. Deterministic cost calculation intent (e.g., "bike trip")
    if any(w in ql for w in ["cost", "budget", "calculate", "expense", "bike", "செலவு", "பட்ஜெட்"]):
        mode = "bike" if "bike" in ql else ("train" if "train" in ql else ("bus" if "bus" in ql else "car"))
        days_match = re.search(r"(\d+)\s*-?\s*day", ql)
        days = int(days_match.group(1)) if days_match else 3
        days = max(1, min(15, days))
        budget_estimate = calculate_deterministic_budget(BudgetCalculateIn(
            duration_days=days,
            adults=2,
            children=0,
            transport_mode=mode,
            budget_tier="budget" if ("budget" in ql or mode == "bike") else "moderate",
            estimated_distance_km=250.0 if mode == "bike" else 180.0,
        ))

    # 2. Proximity / "near <city>" intent (e.g., "near Coimbatore", "near Ooty")
    near_match = re.search(r"near\s+([a-zA-Z\s]+)", ql)
    if near_match:
        target_name = near_match.group(1).strip().rstrip("?.!")
        # Try matching district or destination coordinates
        all_dests = db.scalars(
            select(Destination)
            .options(selectinload(Destination.state), selectinload(Destination.district), selectinload(Destination.attractions))
            .where(Destination.verification_status == "verified")
        ).all()
        anchor = next((d for d in all_dests if target_name in d.name.lower() or (d.district and target_name in d.district.name.lower())), None)
        anchor_lat = anchor.latitude if anchor else None
        anchor_lng = anchor.longitude if anchor else None
        if anchor_lat is None or anchor_lng is None:
            dist_row = db.scalars(select(District)).all()
            matched_dist = next(
                (dist for dist in dist_row if target_name in dist.name.lower() or any(target_name in str(a).lower() for a in (dist.aliases or []))),
                None,
            )
            if matched_dist:
                anchor_lat, anchor_lng = matched_dist.latitude, matched_dist.longitude
        if anchor_lat is not None and anchor_lng is not None:
            nearby = sorted(
                [d for d in all_dests if d.latitude is not None and d.longitude is not None],
                key=lambda d: haversine_km(anchor_lat, anchor_lng, d.latitude, d.longitude),
            )[:4]
            for d in nearby:
                dist = round(haversine_km(anchor_lat, anchor_lng, d.latitude, d.longitude), 1)
                suggestions.append({
                    "name": d.name,
                    "slug": d.slug,
                    "state": d.state.name if d.state else None,
                    "distance_km_from_anchor": dist,
                    "budget_tier": d.budget_tier,
                    "best_visiting_season": d.best_visiting_season,
                    "attractions": [a.name for a in d.attractions[:4]],
                })

    # 3. General DB search
    if not suggestions:
        matched = _find_matching_destinations(db, q)
        for d in matched:
            suggestions.append({
                "name": d.name,
                "slug": d.slug,
                "state": d.state.name if d.state else None,
                "budget_tier": d.budget_tier,
                "best_visiting_season": d.best_visiting_season,
                "summary": d.summary,
                "attractions": [a.name for a in d.attractions[:4]],
            })

    # 4. Compose deterministic grounded reply (plus optional LLM polish if key configured)
    settings = get_settings()
    reply_text = ""
    provider = "yatraverse_db_grounded"

    if settings.openai_api_key and (suggestions or budget_estimate):
        try:
            grounding = {"destinations": suggestions, "budget_estimate": budget_estimate}
            prompt = (
                f"You are YatraVerse AI Travel Assistant. Reply in language '{lang}' ({'Tamil' if lang == 'ta' else 'English'}). "
                f"Answer the user question using ONLY these verified database facts (never invent prices or attractions):\n{grounding}\n\n"
                f"User question: {q}"
            )
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.openai_api_key}"},
                    json={"model": settings.llm_model, "messages": [{"role": "user", "content": prompt}], "max_tokens": 350},
                )
                resp.raise_for_status()
                reply_text = resp.json()["choices"][0]["message"]["content"].strip()
                provider = f"openai:{settings.llm_model}"
        except Exception as exc:
            logger.warning('"Assistant OpenAI polish failed: %s"', exc)

    if not reply_text:
        parts: List[str] = []
        if suggestions:
            header = (
                "சரிபார்க்கப்பட்ட இடங்கள்:" if lang == "ta" else "Here are verified Indian destinations matching your request:"
            )
            parts.append(header)
            for s in suggestions:
                attrs = f" — Key spots: {', '.join(s['attractions'])}" if s.get("attractions") else ""
                season = f" (Best season: {s['best_visiting_season']})" if s.get("best_visiting_season") else ""
                dist_note = f" [{s['distance_km_from_anchor']} km away]" if s.get("distance_km_from_anchor") is not None else ""
                parts.append(f"• {s['name']} ({s.get('state', 'India')} | {s['budget_tier']}){dist_note}{season}{attrs}")
        if budget_estimate:
            cats = budget_estimate["categories"]
            parts.append(
                f"\n{pack['budget_header']} ({budget_estimate['duration_days']} days, 2 travelers, INR): "
                f"Total ≈ ₹{budget_estimate['total_inr']:,.0f} (₹{budget_estimate['per_person_inr']:,.0f}/person) — "
                f"Fuel ₹{cats['fuel']:,.0f}, Transport ₹{cats['transportation']:,.0f}, Stay ₹{cats['accommodation']:,.0f}, Food ₹{cats['food']:,.0f}."
            )
        if not parts:
            parts.append(pack["no_match"])
        parts.append(f"\n{pack['disclaimer']}")
        reply_text = "\n".join(parts)

    return {
        "reply": reply_text,
        "language": lang,
        "supported_languages": ["en", "ta"],
        "planned_language_extensions": ["hi", "ml", "te", "kn"],
        "provider": provider,
        "suggested_destinations": suggestions,
        "budget_estimate": budget_estimate,
    }
