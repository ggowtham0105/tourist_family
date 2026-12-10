"""ORM entities mirroring the 20 normalized tables in database/migrations."""

from __future__ import annotations

import uuid
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Any, Optional

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class TimestampMixin:
    """Shared UTC created_at and updated_at timestamp columns."""

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class DataSource(Base, TimestampMixin):
    __tablename__ = "data_sources"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(200), unique=True, nullable=False)
    source_type: Mapped[str] = mapped_column(String(40), nullable=False)
    base_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    license_info: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    attribution_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_checked_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class State(Base, TimestampMixin):
    __tablename__ = "states"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(10), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)
    local_name: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    territory_type: Mapped[str] = mapped_column(String(30), nullable=False)
    region: Mapped[str] = mapped_column(String(40), nullable=False)
    capital: Mapped[str] = mapped_column(String(120), nullable=False)
    tagline: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    introduction: Mapped[str] = mapped_column(Text, nullable=False)
    popular_cities: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    cultural_highlights: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    local_food: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    recommended_duration_days: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    best_visiting_season: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    best_season_source: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    best_season_qualification: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    latitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    longitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    hero_image_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    image_attribution: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    verification_status: Mapped[str] = mapped_column(String(30), default="verified", nullable=False)
    source_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("data_sources.id", ondelete="SET NULL"))

    districts: Mapped[list["District"]] = relationship(back_populates="state", cascade="all, delete-orphan")
    destinations: Mapped[list["Destination"]] = relationship(back_populates="state", cascade="all, delete-orphan")


class District(Base, TimestampMixin):
    __tablename__ = "districts"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    state_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("states.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(140), nullable=False)
    slug: Mapped[str] = mapped_column(String(140), unique=True, nullable=False, index=True)
    local_name: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    tagline: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    aliases: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    latitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    longitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    hero_image_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    image_attribution: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    verification_status: Mapped[str] = mapped_column(String(30), default="verified", nullable=False)
    source_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("data_sources.id", ondelete="SET NULL"))

    state: Mapped["State"] = relationship(back_populates="districts")


class City(Base, TimestampMixin):
    __tablename__ = "cities"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    state_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("states.id", ondelete="CASCADE"), nullable=False, index=True)
    district_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("districts.id", ondelete="SET NULL"))
    name: Mapped[str] = mapped_column(String(140), nullable=False)
    slug: Mapped[str] = mapped_column(String(140), unique=True, nullable=False, index=True)
    is_major_hub: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    latitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    longitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    verification_status: Mapped[str] = mapped_column(String(30), default="verified", nullable=False)
    source_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("data_sources.id", ondelete="SET NULL"))


class DestinationCategory(Base, TimestampMixin):
    __tablename__ = "destination_categories"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    icon_name: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class Destination(Base, TimestampMixin):
    __tablename__ = "destinations"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    state_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("states.id", ondelete="CASCADE"), nullable=False, index=True)
    district_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("districts.id", ondelete="SET NULL"), index=True)
    city_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("cities.id", ondelete="SET NULL"))
    category_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("destination_categories.id", ondelete="SET NULL"), index=True)
    name: Mapped[str] = mapped_column(String(180), nullable=False)
    slug: Mapped[str] = mapped_column(String(180), unique=True, nullable=False, index=True)
    local_name: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    latitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    longitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    estimated_visit_duration_minutes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    recommended_duration_text: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    best_visiting_season: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    best_season_source: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    budget_tier: Mapped[str] = mapped_column(String(30), default="moderate", nullable=False)
    activities: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    tags: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    visiting_info: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    hero_image_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    image_attribution: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_trending: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    popularity_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    verification_status: Mapped[str] = mapped_column(String(30), default="verified", nullable=False, index=True)
    source_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("data_sources.id", ondelete="SET NULL"))
    last_verified_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    state: Mapped["State"] = relationship(back_populates="destinations")
    district: Mapped[Optional["District"]] = relationship()
    city: Mapped[Optional["City"]] = relationship()
    category: Mapped[Optional["DestinationCategory"]] = relationship()
    source: Mapped[Optional["DataSource"]] = relationship()
    attractions: Mapped[list["Attraction"]] = relationship(back_populates="destination", cascade="all, delete-orphan")
    images: Mapped[list["AttractionImage"]] = relationship(back_populates="destination", cascade="all, delete-orphan")


class Attraction(Base, TimestampMixin):
    __tablename__ = "attractions"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    destination_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("destinations.id", ondelete="CASCADE"), nullable=False, index=True)
    category_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("destination_categories.id", ondelete="SET NULL"))
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    slug: Mapped[str] = mapped_column(String(200), unique=True, nullable=False, index=True)
    local_name: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    latitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    longitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    estimated_visit_minutes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    visiting_hours: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    entry_fee_info: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    tips: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    verification_status: Mapped[str] = mapped_column(String(30), default="verified", nullable=False)
    source_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("data_sources.id", ondelete="SET NULL"))
    last_verified_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    destination: Mapped["Destination"] = relationship(back_populates="attractions")
    category: Mapped[Optional["DestinationCategory"]] = relationship()
    source: Mapped[Optional["DataSource"]] = relationship()
    images: Mapped[list["AttractionImage"]] = relationship(back_populates="attraction", cascade="all, delete-orphan")


class AttractionImage(Base, TimestampMixin):
    __tablename__ = "attraction_images"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    attraction_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("attractions.id", ondelete="CASCADE"), nullable=True)
    destination_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("destinations.id", ondelete="CASCADE"), nullable=True)
    image_url: Mapped[str] = mapped_column(Text, nullable=False)
    thumbnail_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    caption: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    photographer: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    photographer_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    license_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    source_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    verification_status: Mapped[str] = mapped_column(String(30), default="verified", nullable=False)

    attraction: Mapped[Optional["Attraction"]] = relationship(back_populates="images")
    destination: Mapped[Optional["Destination"]] = relationship(back_populates="images")


class TravelRoute(Base, TimestampMixin):
    __tablename__ = "travel_routes"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    origin_destination_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("destinations.id", ondelete="SET NULL"))
    target_destination_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("destinations.id", ondelete="SET NULL"))
    origin_label: Mapped[str] = mapped_column(String(200), nullable=False)
    target_label: Mapped[str] = mapped_column(String(200), nullable=False)
    transport_mode: Mapped[str] = mapped_column(String(40), nullable=False)
    distance_km: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    duration_minutes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    polyline_encoded: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    route_provider: Mapped[str] = mapped_column(String(80), nullable=False)
    is_verified_route: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    raw_metadata: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    computed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class Hotel(Base, TimestampMixin):
    __tablename__ = "hotels"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    destination_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("destinations.id", ondelete="CASCADE"))
    city_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("cities.id", ondelete="SET NULL"))
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    accommodation_type: Mapped[str] = mapped_column(String(40), default="hotel", nullable=False)
    address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    latitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    longitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    price_tier: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    estimated_price_inr: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 2), nullable=True)
    price_is_estimate: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    rating: Mapped[Optional[Decimal]] = mapped_column(Numeric(3, 2), nullable=True)
    external_place_id: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    source_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("data_sources.id", ondelete="SET NULL"))
    last_updated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    verification_status: Mapped[str] = mapped_column(String(30), default="pending_review", nullable=False)


class Restaurant(Base, TimestampMixin):
    __tablename__ = "restaurants"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    destination_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("destinations.id", ondelete="CASCADE"))
    city_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("cities.id", ondelete="SET NULL"))
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    cuisine: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    latitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    longitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    price_tier: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    estimated_avg_cost_inr: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 2), nullable=True)
    price_is_estimate: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    rating: Mapped[Optional[Decimal]] = mapped_column(Numeric(3, 2), nullable=True)
    external_place_id: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    source_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("data_sources.id", ondelete="SET NULL"))
    last_updated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    verification_status: Mapped[str] = mapped_column(String(30), default="pending_review", nullable=False)


class UserProfile(Base, TimestampMixin):
    __tablename__ = "users_profiles"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    role: Mapped[str] = mapped_column(String(30), default="traveler", nullable=False)
    preferred_language: Mapped[str] = mapped_column(String(10), default="en", nullable=False)
    home_city: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    avatar_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    password_hash: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class TravelPlan(Base, TimestampMixin):
    __tablename__ = "travel_plans"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("users_profiles.id", ondelete="SET NULL"), nullable=True, index=True)
    share_slug: Mapped[str] = mapped_column(String(160), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    starting_location: Mapped[str] = mapped_column(String(200), nullable=False)
    destination_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("destinations.id", ondelete="SET NULL"))
    state_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("states.id", ondelete="SET NULL"))
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    duration_days: Mapped[int] = mapped_column(Integer, nullable=False)
    adults: Mapped[int] = mapped_column(Integer, default=2, nullable=False)
    children: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_budget_inr: Mapped[Optional[Decimal]] = mapped_column(Numeric(12, 2), nullable=True)
    budget_tier: Mapped[str] = mapped_column(String(30), default="moderate", nullable=False)
    transport_mode: Mapped[str] = mapped_column(String(40), nullable=False)
    accommodation_preference: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    interests: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    preferred_language: Mapped[str] = mapped_column(String(10), default="en", nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="planned", nullable=False)
    is_public: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    ai_provider: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    why_this_route: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    warnings: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    schedule_summary: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    estimated_budget_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    verification_status: Mapped[str] = mapped_column(String(30), default="verified", nullable=False)

    days: Mapped[list["ItineraryDay"]] = relationship(back_populates="travel_plan", cascade="all, delete-orphan", order_by="ItineraryDay.day_number")
    expenses: Mapped[list["Expense"]] = relationship(back_populates="travel_plan", cascade="all, delete-orphan")
    members: Mapped[list["TripMember"]] = relationship(back_populates="travel_plan", cascade="all, delete-orphan")


class ItineraryDay(Base, TimestampMixin):
    __tablename__ = "itinerary_days"
    __table_args__ = (UniqueConstraint("travel_plan_id", "day_number", name="uq_plan_day"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    travel_plan_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("travel_plans.id", ondelete="CASCADE"), nullable=False)
    day_number: Mapped[int] = mapped_column(Integer, nullable=False)
    trip_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    theme: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    estimated_day_cost_inr: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)

    travel_plan: Mapped["TravelPlan"] = relationship(back_populates="days")
    stops: Mapped[list["ItineraryStop"]] = relationship(back_populates="itinerary_day", cascade="all, delete-orphan", order_by="ItineraryStop.stop_order")


class ItineraryStop(Base, TimestampMixin):
    __tablename__ = "itinerary_stops"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    itinerary_day_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("itinerary_days.id", ondelete="CASCADE"), nullable=False)
    attraction_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("attractions.id", ondelete="SET NULL"))
    destination_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("destinations.id", ondelete="SET NULL"))
    stop_order: Mapped[int] = mapped_column(Integer, nullable=False)
    time_slot: Mapped[str] = mapped_column(String(20), nullable=False)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    category: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    duration_minutes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    travel_from_prev_km: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    travel_from_prev_minutes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    transport_mode: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    latitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    longitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    is_verified_coords: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    estimated_cost_inr: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 2), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    itinerary_day: Mapped["ItineraryDay"] = relationship(back_populates="stops")


class TripMember(Base, TimestampMixin):
    __tablename__ = "trip_members"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    travel_plan_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("travel_plans.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("users_profiles.id", ondelete="SET NULL"))
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    role: Mapped[str] = mapped_column(String(30), default="member", nullable=False)
    share_weight: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("1.00"), nullable=False)

    travel_plan: Mapped["TravelPlan"] = relationship(back_populates="members")


class Expense(Base, TimestampMixin):
    __tablename__ = "expenses"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    travel_plan_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("travel_plans.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("users_profiles.id", ondelete="SET NULL"))
    paid_by_member_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("trip_members.id", ondelete="SET NULL"))
    category: Mapped[str] = mapped_column(String(40), nullable=False)
    description: Mapped[str] = mapped_column(String(240), nullable=False)
    amount_inr: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    expense_type: Mapped[str] = mapped_column(String(20), default="actual", nullable=False)
    expense_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    split_equally: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    travel_plan: Mapped["TravelPlan"] = relationship(back_populates="expenses")


class Review(Base, TimestampMixin):
    __tablename__ = "reviews"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    destination_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("destinations.id", ondelete="CASCADE"), nullable=False)
    attraction_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("attractions.id", ondelete="CASCADE"))
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users_profiles.id", ondelete="CASCADE"), nullable=False)
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    comment: Mapped[str] = mapped_column(Text, nullable=False)
    visit_month: Mapped[Optional[str]] = mapped_column(String(7), nullable=True)
    moderation_status: Mapped[str] = mapped_column(String(30), default="pending", nullable=False)
    moderated_by: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("users_profiles.id", ondelete="SET NULL"))
    moderated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class SavedDestination(Base, TimestampMixin):
    __tablename__ = "saved_destinations"
    __table_args__ = (UniqueConstraint("user_id", "destination_id", name="uq_saved_user_dest"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users_profiles.id", ondelete="CASCADE"), nullable=False)
    destination_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("destinations.id", ondelete="CASCADE"), nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_favorite: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class DataIngestionLog(Base, TimestampMixin):
    __tablename__ = "data_ingestion_logs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    source_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("data_sources.id", ondelete="SET NULL"))
    pipeline_name: Mapped[str] = mapped_column(String(120), nullable=False)
    stage: Mapped[str] = mapped_column(String(80), nullable=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False)
    records_extracted: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    records_validated: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    records_duplicates: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    records_loaded: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    records_rejected: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    error_summary: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    metadata_json: Mapped[dict[str, Any]] = mapped_column("metadata", JSON, default=dict, nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    finished_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

