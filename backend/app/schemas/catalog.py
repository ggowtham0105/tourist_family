"""Pydantic schemas for States, Districts, Categories, Destinations, Attractions, and Reviews."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field


class OrmSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class CategoryOut(OrmSchema):
    id: uuid.UUID
    slug: str
    name: str
    description: Optional[str] = None
    icon_name: Optional[str] = None
    display_order: int = 0
    destination_count: int = 0


class DataSourceOut(OrmSchema):
    id: uuid.UUID
    name: str
    source_type: str
    base_url: Optional[str] = None
    license_info: Optional[str] = None
    attribution_text: Optional[str] = None


class StateOut(OrmSchema):
    id: uuid.UUID
    code: str
    name: str
    slug: str
    local_name: Optional[str] = None
    territory_type: str
    region: str
    capital: str
    tagline: Optional[str] = None
    introduction: str
    popular_cities: List[str] = Field(default_factory=list)
    cultural_highlights: List[str] = Field(default_factory=list)
    local_food: List[str] = Field(default_factory=list)
    recommended_duration_days: Optional[int] = None
    best_visiting_season: Optional[str] = None
    best_season_source: Optional[str] = None
    best_season_qualification: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    hero_image_url: Optional[str] = None
    image_attribution: Optional[str] = None
    verification_status: str
    destination_count: int = 0


class DistrictOut(OrmSchema):
    id: uuid.UUID
    state_id: uuid.UUID
    name: str
    slug: str
    local_name: Optional[str] = None
    tagline: Optional[str] = None
    aliases: List[str] = Field(default_factory=list)
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    hero_image_url: Optional[str] = None
    verification_status: str


class AttractionImageOut(OrmSchema):
    id: uuid.UUID
    image_url: str
    thumbnail_url: Optional[str] = None
    caption: Optional[str] = None
    photographer: Optional[str] = None
    license_name: Optional[str] = None
    source_name: Optional[str] = None
    is_primary: bool = False


class AttractionSummaryOut(OrmSchema):
    id: uuid.UUID
    destination_id: uuid.UUID
    name: str
    slug: str
    local_name: Optional[str] = None
    description: str
    address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    estimated_visit_minutes: Optional[int] = None
    visiting_hours: Optional[str] = None
    entry_fee_info: Optional[str] = None
    tips: Optional[str] = None
    verification_status: str


class DestinationSummaryOut(OrmSchema):
    id: uuid.UUID
    state_id: uuid.UUID
    state_name: Optional[str] = None
    state_slug: Optional[str] = None
    state_code: Optional[str] = None
    district_id: Optional[uuid.UUID] = None
    district_name: Optional[str] = None
    city_name: Optional[str] = None
    category_slug: Optional[str] = None
    category_name: Optional[str] = None
    name: str
    slug: str
    local_name: Optional[str] = None
    summary: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    estimated_visit_duration_minutes: Optional[int] = None
    recommended_duration_text: Optional[str] = None
    best_visiting_season: Optional[str] = None
    budget_tier: str
    hero_image_url: Optional[str] = None
    is_featured: bool = False
    is_trending: bool = False
    popularity_score: int = 0
    verification_status: str


class ReviewOut(OrmSchema):
    id: uuid.UUID
    destination_id: uuid.UUID
    user_id: uuid.UUID
    author_name: Optional[str] = None
    rating: int
    title: Optional[str] = None
    comment: str
    visit_month: Optional[str] = None
    moderation_status: str
    created_at: datetime


class ReviewCreateIn(BaseModel):
    rating: int = Field(..., ge=1, le=5)
    title: Optional[str] = Field(default=None, max_length=180)
    comment: str = Field(..., min_length=5, max_length=2000)
    visit_month: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}$")
    attraction_id: Optional[uuid.UUID] = None


class DestinationDetailOut(DestinationSummaryOut):
    description: str
    address: Optional[str] = None
    best_season_source: Optional[str] = None
    activities: List[str] = Field(default_factory=list)
    tags: List[str] = Field(default_factory=list)
    visiting_info: Dict[str, Any] = Field(default_factory=dict)
    image_attribution: Optional[str] = None
    last_verified_at: Optional[datetime] = None
    source: Optional[DataSourceOut] = None
    attractions: List[AttractionSummaryOut] = Field(default_factory=list)
    images: List[AttractionImageOut] = Field(default_factory=list)
    nearby_destinations: List[DestinationSummaryOut] = Field(default_factory=list)
    reviews: List[ReviewOut] = Field(default_factory=list)


class AttractionDetailOut(AttractionSummaryOut):
    destination_name: Optional[str] = None
    destination_slug: Optional[str] = None
    state_name: Optional[str] = None
    source: Optional[DataSourceOut] = None
    images: List[AttractionImageOut] = Field(default_factory=list)
    last_verified_at: Optional[datetime] = None


class StateDetailOut(StateOut):
    districts: List[DistrictOut] = Field(default_factory=list)
    destinations: List[DestinationSummaryOut] = Field(default_factory=list)
    popular_attractions: List[AttractionSummaryOut] = Field(default_factory=list)


class FamousPlaceHighlightOut(BaseModel):
    id: str
    name: str
    kind: str
    subtitle: Optional[str] = None
    description: str
    district_name: Optional[str] = None
    state_name: Optional[str] = None
    state_code: Optional[str] = None
    destination_slug: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    popularity_score: int = 0
    is_primary_famous: bool = False


class DistrictSpotlightOut(BaseModel):
    district_name: str
    district_slug: str
    local_name: Optional[str] = None
    tagline: Optional[str] = None
    state_name: str
    state_code: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    aliases: List[str] = Field(default_factory=list)
    famous_places: List[FamousPlaceHighlightOut] = Field(default_factory=list)

