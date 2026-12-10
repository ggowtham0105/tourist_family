"""Pydantic schema and India geographic coordinate validators for ETL records."""

from __future__ import annotations

import math
from typing import Any, List, Optional, Tuple
from pydantic import BaseModel, Field, field_validator, model_validator


INDIA_LAT_MIN = 6.4
INDIA_LAT_MAX = 37.6
INDIA_LNG_MIN = 68.0
INDIA_LNG_MAX = 97.5

VALID_CATEGORIES = {
    "historical-monuments",
    "temples-religious",
    "beaches-islands",
    "waterfalls-hills",
    "wildlife-sanctuaries",
    "adventure",
    "cultural-heritage",
    "food-experiences",
}

VALID_BUDGET_TIERS = {"budget", "moderate", "luxury"}


def is_valid_india_coordinate(lat: Optional[float], lng: Optional[float]) -> bool:
    """Validate WGS84 coordinates fall within India's geographic bounds."""
    if lat is None or lng is None:
        return True  # Nullable coordinates are allowed when unverified (no fake coords)
    if math.isnan(lat) or math.isnan(lng):
        return False
    return INDIA_LAT_MIN <= lat <= INDIA_LAT_MAX and INDIA_LNG_MIN <= lng <= INDIA_LNG_MAX


class StateRecord(BaseModel):
    code: str = Field(..., min_length=2, max_length=10)
    name: str = Field(..., min_length=2, max_length=120)
    slug: str = Field(..., min_length=2, max_length=120)
    local_name: Optional[str] = None
    territory_type: str
    region: str
    capital: str = Field(..., min_length=2)
    tagline: Optional[str] = None
    introduction: str = Field(..., min_length=10)
    popular_cities: List[str] = Field(default_factory=list)
    cultural_highlights: List[str] = Field(default_factory=list)
    local_food: List[str] = Field(default_factory=list)
    recommended_duration_days: Optional[int] = Field(default=None, ge=1, le=30)
    best_visiting_season: Optional[str] = None
    best_season_source: Optional[str] = None
    best_season_qualification: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    hero_image_url: Optional[str] = None
    image_attribution: Optional[str] = None

    @field_validator("territory_type")
    @classmethod
    def check_territory_type(cls, v: str) -> str:
        if v not in {"state", "union_territory"}:
            raise ValueError(f"Invalid territory_type: {v}")
        return v

    @model_validator(mode="after")
    def check_coordinates(self) -> "StateRecord":
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Latitude and longitude must both be provided or both be null.")
        if not is_valid_india_coordinate(self.latitude, self.longitude):
            raise ValueError(f"Coordinates ({self.latitude}, {self.longitude}) outside India bounds.")
        return self


class AttractionRecord(BaseModel):
    name: str = Field(..., min_length=2, max_length=200)
    slug: str = Field(..., min_length=2, max_length=200)
    local_name: Optional[str] = None
    category_slug: Optional[str] = None
    description: str = Field(..., min_length=8)
    address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    estimated_visit_minutes: Optional[int] = Field(default=60, ge=10, le=1440)
    visiting_hours: Optional[str] = None
    entry_fee_info: Optional[str] = None
    tips: Optional[str] = None

    @model_validator(mode="after")
    def check_coordinates(self) -> "AttractionRecord":
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Attraction latitude and longitude must both be set or both null.")
        if not is_valid_india_coordinate(self.latitude, self.longitude):
            raise ValueError(f"Attraction coordinates ({self.latitude}, {self.longitude}) outside India bounds.")
        return self


class DestinationRecord(BaseModel):
    state_code: str = Field(..., min_length=2, max_length=10)
    district_name: str = Field(..., min_length=2, max_length=140)
    district_slug: str = Field(..., min_length=2, max_length=140)
    city_name: Optional[str] = None
    name: str = Field(..., min_length=2, max_length=180)
    slug: str = Field(..., min_length=2, max_length=180)
    local_name: Optional[str] = None
    category_slug: str = "cultural-heritage"
    summary: str = Field(..., min_length=10)
    description: str = Field(..., min_length=10)
    address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    estimated_visit_duration_minutes: Optional[int] = Field(default=240, ge=15, le=10080)
    recommended_duration_text: Optional[str] = None
    best_visiting_season: Optional[str] = None
    best_season_source: Optional[str] = None
    budget_tier: str = "moderate"
    activities: List[str] = Field(default_factory=list)
    tags: List[str] = Field(default_factory=list)
    hero_image_url: Optional[str] = None
    image_attribution: Optional[str] = None
    is_featured: bool = False
    is_trending: bool = False
    popularity_score: int = Field(default=0, ge=0, le=100)
    source_name: str = "State & UT Tourism Portals Registry"
    attractions: List[AttractionRecord] = Field(default_factory=list)

    @field_validator("category_slug")
    @classmethod
    def check_category(cls, v: str) -> str:
        if v not in VALID_CATEGORIES:
            raise ValueError(f"Unsupported category_slug: {v}")
        return v

    @field_validator("budget_tier")
    @classmethod
    def check_budget_tier(cls, v: str) -> str:
        if v not in VALID_BUDGET_TIERS:
            raise ValueError(f"Unsupported budget_tier: {v}")
        return v

    @model_validator(mode="after")
    def check_coordinates(self) -> "DestinationRecord":
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Destination latitude and longitude must both be set or both null.")
        if not is_valid_india_coordinate(self.latitude, self.longitude):
            raise ValueError(f"Destination coordinates ({self.latitude}, {self.longitude}) outside India bounds.")
        return self


def validate_destination_batch(records: List[dict[str, Any]]) -> Tuple[List[dict[str, Any]], List[dict[str, Any]]]:
    """Validate destination dicts into valid and rejected lists with explicit reasons."""
    valid: List[dict[str, Any]] = []
    rejected: List[dict[str, Any]] = []
    for idx, rec in enumerate(records):
        try:
            validated = DestinationRecord.model_validate(rec)
            valid.append(validated.model_dump())
        except Exception as exc:
            rejected.append({
                "index": idx,
                "name": rec.get("name"),
                "slug": rec.get("slug"),
                "error": str(exc),
            })
    return valid, rejected

