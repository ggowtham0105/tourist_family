"""Data cleaning, null handling, slugification, and deduplication transformations."""

from __future__ import annotations

import math
import re
from difflib import SequenceMatcher
from typing import Any, Dict, List, Optional, Tuple


CATEGORY_ALIAS_MAP = {
    "heritage": "historical-monuments",
    "monument": "historical-monuments",
    "monuments": "historical-monuments",
    "fort": "historical-monuments",
    "palace": "historical-monuments",
    "temple": "temples-religious",
    "temples": "temples-religious",
    "pilgrimage": "temples-religious",
    "religious": "temples-religious",
    "beach": "beaches-islands",
    "beaches": "beaches-islands",
    "island": "beaches-islands",
    "islands": "beaches-islands",
    "hill": "waterfalls-hills",
    "hills": "waterfalls-hills",
    "waterfall": "waterfalls-hills",
    "waterfalls": "waterfalls-hills",
    "wildlife": "wildlife-sanctuaries",
    "safari": "wildlife-sanctuaries",
    "nature": "waterfalls-hills",
    "adventure": "adventure",
    "culture": "cultural-heritage",
    "craft": "cultural-heritage",
    "food": "food-experiences",
    "culinary": "food-experiences",
}


def slugify(value: str) -> str:
    """Convert arbitrary text into a stable lowercase kebab-case slug."""
    cleaned = re.sub(r"[^a-zA-Z0-9]+", "-", (value or "").strip().lower())
    return cleaned.strip("-")


def clean_text(value: Any) -> Optional[str]:
    """Normalize whitespace and convert empty/NA markers to None."""
    if value is None:
        return None
    text = re.sub(r"\s+", " ", str(value)).strip()
    if not text or text.lower() in {"null", "none", "n/a", "na", "nan", "unknown"}:
        return None
    return text


def coerce_float(value: Any) -> Optional[float]:
    """Safely convert numeric values while treating blanks/NaN as None."""
    if value is None or value == "":
        return None
    try:
        num = float(value)
        return None if math.isnan(num) or math.isinf(num) else num
    except (TypeError, ValueError):
        return None


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance in kilometers between two WGS84 coordinates."""
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    )
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def normalize_category_slug(raw_category: Optional[str]) -> str:
    """Map free-form category strings onto canonical destination_categories slugs."""
    if not raw_category:
        return "cultural-heritage"
    slug = slugify(raw_category)
    if slug in {
        "historical-monuments", "temples-religious", "beaches-islands",
        "waterfalls-hills", "wildlife-sanctuaries", "adventure",
        "cultural-heritage", "food-experiences",
    }:
        return slug
    for token, canonical in CATEGORY_ALIAS_MAP.items():
        if token in slug:
            return canonical
    return "cultural-heritage"


def clean_destination_record(raw: Dict[str, Any]) -> Dict[str, Any]:
    """Apply null handling, text normalization, and schema alignment to a destination."""
    name = clean_text(raw.get("name")) or ""
    district_name = clean_text(raw.get("district_name")) or name
    slug = clean_text(raw.get("slug")) or slugify(f"{raw.get('state_code', '')}-{name}")
    district_slug = clean_text(raw.get("district_slug")) or slugify(district_name)

    activities = [clean_text(a) for a in (raw.get("activities") or [])]
    tags = [slugify(t) for t in (raw.get("tags") or []) if clean_text(t)]

    cleaned_attractions = []
    for attr in raw.get("attractions") or []:
        attr_name = clean_text(attr.get("name"))
        if not attr_name:
            continue
        cleaned_attractions.append({
            "name": attr_name,
            "slug": clean_text(attr.get("slug")) or slugify(f"{slug}-{attr_name}"),
            "local_name": clean_text(attr.get("local_name")),
            "category_slug": normalize_category_slug(clean_text(attr.get("category_slug"))),
            "description": clean_text(attr.get("description")) or f"Verified attraction in {name}.",
            "address": clean_text(attr.get("address")),
            "latitude": coerce_float(attr.get("latitude")),
            "longitude": coerce_float(attr.get("longitude")),
            "estimated_visit_minutes": int(attr.get("estimated_visit_minutes") or 60),
            "visiting_hours": clean_text(attr.get("visiting_hours")),
            "entry_fee_info": clean_text(attr.get("entry_fee_info")),
            "tips": clean_text(attr.get("tips")),
        })

    budget_tier = (clean_text(raw.get("budget_tier")) or "moderate").lower()
    if budget_tier not in {"budget", "moderate", "luxury"}:
        budget_tier = "moderate"

    return {
        "state_code": (clean_text(raw.get("state_code")) or "").upper(),
        "district_name": district_name,
        "district_slug": district_slug,
        "city_name": clean_text(raw.get("city_name")),
        "name": name,
        "slug": slug,
        "local_name": clean_text(raw.get("local_name")),
        "category_slug": normalize_category_slug(clean_text(raw.get("category_slug"))),
        "summary": clean_text(raw.get("summary")) or "",
        "description": clean_text(raw.get("description")) or "",
        "address": clean_text(raw.get("address")),
        "latitude": coerce_float(raw.get("latitude")),
        "longitude": coerce_float(raw.get("longitude")),
        "estimated_visit_duration_minutes": int(raw.get("estimated_visit_duration_minutes") or 240),
        "recommended_duration_text": clean_text(raw.get("recommended_duration_text")),
        "best_visiting_season": clean_text(raw.get("best_visiting_season")),
        "best_season_source": clean_text(raw.get("best_season_source")),
        "budget_tier": budget_tier,
        "activities": [a for a in activities if a],
        "tags": list(dict.fromkeys(tags)),
        "hero_image_url": clean_text(raw.get("hero_image_url")),
        "image_attribution": clean_text(raw.get("image_attribution")),
        "is_featured": bool(raw.get("is_featured", False)),
        "is_trending": bool(raw.get("is_trending", False)),
        "popularity_score": max(0, min(100, int(raw.get("popularity_score") or 0))),
        "source_name": clean_text(raw.get("source_name")) or "State & UT Tourism Portals Registry",
        "attractions": cleaned_attractions,
    }


def detect_duplicate_destinations(
    records: List[Dict[str, Any]],
    similarity_threshold: float = 0.88,
    proximity_km: float = 0.5,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Identify exact-slug, fuzzy-name, and close-proximity duplicates within a state."""
    unique: List[Dict[str, Any]] = []
    duplicates: List[Dict[str, Any]] = []
    seen_slugs = set()

    for rec in records:
        slug = rec["slug"]
        if slug in seen_slugs:
            duplicates.append({"slug": slug, "name": rec["name"], "reason": "exact_slug_match"})
            continue

        matched_existing = None
        reason = None
        for existing in unique:
            if existing["state_code"] != rec["state_code"]:
                continue
            ratio = SequenceMatcher(None, existing["name"].lower(), rec["name"].lower()).ratio()
            if ratio >= similarity_threshold:
                matched_existing = existing["slug"]
                reason = f"fuzzy_name_match({ratio:.2f})"
                break
            if (
                existing.get("latitude") is not None
                and rec.get("latitude") is not None
                and existing.get("longitude") is not None
                and rec.get("longitude") is not None
            ):
                dist = haversine_km(
                    existing["latitude"], existing["longitude"],
                    rec["latitude"], rec["longitude"],
                )
                if dist <= proximity_km and ratio >= 0.65:
                    matched_existing = existing["slug"]
                    reason = f"spatial_proximity({dist:.2f}km)"
                    break

        if matched_existing:
            duplicates.append({
                "slug": slug,
                "name": rec["name"],
                "duplicate_of": matched_existing,
                "reason": reason,
            })
        else:
            seen_slugs.add(slug)
            unique.append(rec)

    return unique, duplicates

