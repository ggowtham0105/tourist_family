"""Pydantic schemas for AI Trip Planner, Itinerary CRUD, Budget, Geo, Assistant, and Admin."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator


TransportMode = Literal["bike", "car", "bus", "train", "flight", "public_transport"]
BudgetTier = Literal["budget", "moderate", "luxury"]
TimeSlot = Literal["morning", "afternoon", "evening"]
ExpenseCategory = Literal[
    "fuel", "transportation", "accommodation", "food",
    "entry_tickets", "shopping", "miscellaneous"
]


class TripGenerateIn(BaseModel):
    starting_location: str = Field(..., min_length=2, max_length=200)
    destination: str = Field(..., min_length=2, max_length=200)
    start_date: date
    end_date: date
    adults: int = Field(default=2, ge=1, le=30)
    children: int = Field(default=0, ge=0, le=20)
    total_budget: Optional[Decimal] = Field(default=None, ge=0)
    budget_tier: BudgetTier = "moderate"
    transport_mode: TransportMode = "car"
    accommodation_preference: str = Field(default="midrange_hotel", max_length=80)
    travel_interests: List[str] = Field(default_factory=lambda: ["history", "food"])
    preferred_language: str = Field(default="en", max_length=10)
    available_hours_per_day: float = Field(default=8.0, ge=2.0, le=16.0)
    is_public: bool = False
    async_mode: bool = False

    @model_validator(mode="after")
    def validate_dates(self) -> "TripGenerateIn":
        if self.end_date < self.start_date:
            raise ValueError("end_date must be on or after start_date.")
        span = (self.end_date - self.start_date).days + 1
        if span > 30:
            raise ValueError("Trip duration cannot exceed 30 days.")
        return self


class ItineraryStopIn(BaseModel):
    attraction_id: Optional[uuid.UUID] = None
    destination_id: Optional[uuid.UUID] = None
    stop_order: int = Field(..., ge=1)
    time_slot: TimeSlot = "morning"
    title: str = Field(..., min_length=2, max_length=220)
    category: Optional[str] = None
    description: Optional[str] = None
    duration_minutes: Optional[int] = Field(default=90, ge=10, le=720)
    travel_from_prev_km: Optional[float] = Field(default=None, ge=0)
    travel_from_prev_minutes: Optional[int] = Field(default=None, ge=0)
    transport_mode: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    is_verified_coords: bool = False
    estimated_cost_inr: Optional[Decimal] = Field(default=None, ge=0)
    notes: Optional[str] = None


class ItineraryStopOut(ItineraryStopIn):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    itinerary_day_id: uuid.UUID
    is_completed: bool = False


class ItineraryDayIn(BaseModel):
    day_number: int = Field(..., ge=1)
    trip_date: Optional[date] = None
    theme: Optional[str] = None
    notes: Optional[str] = None
    stops: List[ItineraryStopIn] = Field(default_factory=list)


class ItineraryDayOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    day_number: int
    trip_date: Optional[date] = None
    theme: Optional[str] = None
    notes: Optional[str] = None
    estimated_day_cost_inr: Decimal = Decimal("0.00")
    stops: List[ItineraryStopOut] = Field(default_factory=list)


class TripUpdateIn(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=240)
    starting_location: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    status: Optional[Literal["draft", "planned", "upcoming", "completed", "cancelled", "needs_review"]] = None
    is_public: Optional[bool] = None
    accommodation_preference: Optional[str] = None
    days: Optional[List[ItineraryDayIn]] = None


class TripOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    user_id: Optional[uuid.UUID] = None
    share_slug: str
    title: str
    starting_location: str
    destination_id: Optional[uuid.UUID] = None
    state_id: Optional[uuid.UUID] = None
    start_date: date
    end_date: date
    duration_days: int
    adults: int
    children: int
    total_budget_inr: Optional[Decimal] = None
    budget_tier: str
    transport_mode: str
    accommodation_preference: Optional[str] = None
    interests: List[str] = Field(default_factory=list)
    preferred_language: str
    status: str
    is_public: bool
    ai_provider: Optional[str] = None
    why_this_route: Optional[str] = None
    warnings: List[str] = Field(default_factory=list)
    schedule_summary: Dict[str, Any] = Field(default_factory=dict)
    estimated_budget_json: Dict[str, Any] = Field(default_factory=dict)
    verification_status: str
    created_at: datetime
    days: List[ItineraryDayOut] = Field(default_factory=list)


class TripJobOut(BaseModel):
    job_id: str
    status: Literal["queued", "running", "completed", "failed"]
    progress_pct: int = 0
    current_agent: Optional[str] = None
    trip_id: Optional[uuid.UUID] = None
    trip: Optional[TripOut] = None
    error: Optional[str] = None


# --- Route Computation & Geo ---
class WaypointIn(BaseModel):
    name: str
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)


class RouteComputeIn(BaseModel):
    waypoints: List[WaypointIn] = Field(..., min_length=2, max_length=15)
    transport_mode: TransportMode = "car"
    optimize_waypoints: bool = True


class RouteSegmentOut(BaseModel):
    origin_name: str
    target_name: str
    distance_km: Optional[float] = None
    duration_minutes: Optional[int] = None
    distance_type: Literal["road_route", "geodesic_reference"]
    is_verified_road_route: bool


class RouteComputeOut(BaseModel):
    transport_mode: str
    route_provider: str
    is_verified_road_route: bool
    total_distance_km: Optional[float] = None
    total_duration_minutes: Optional[int] = None
    encoded_polyline: Optional[str] = None
    optimized_order: List[int] = Field(default_factory=list)
    segments: List[RouteSegmentOut] = Field(default_factory=list)
    notice: Optional[str] = None


# --- Deterministic Budget Manager ---
class BudgetCalculateIn(BaseModel):
    duration_days: int = Field(..., ge=1, le=30)
    adults: int = Field(default=2, ge=1, le=30)
    children: int = Field(default=0, ge=0, le=20)
    transport_mode: TransportMode = "car"
    budget_tier: BudgetTier = "moderate"
    estimated_distance_km: float = Field(default=120.0, ge=0, le=20000)
    accommodation_preference: str = "midrange_hotel"
    custom_overrides: Dict[str, Decimal] = Field(default_factory=dict)


class ExpenseIn(BaseModel):
    category: ExpenseCategory
    description: str = Field(..., min_length=2, max_length=240)
    amount_inr: Decimal = Field(..., ge=0)
    expense_type: Literal["estimated", "actual"] = "actual"
    expense_date: Optional[date] = None
    paid_by_member_id: Optional[uuid.UUID] = None
    split_equally: bool = True
    notes: Optional[str] = None


class ExpenseOut(ExpenseIn):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    travel_plan_id: uuid.UUID
    created_at: datetime


class TripMemberIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    email: Optional[str] = None
    share_weight: Decimal = Field(default=Decimal("1.00"), gt=0)


class TripMemberOut(TripMemberIn):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    travel_plan_id: uuid.UUID
    role: str


# --- AI Travel Assistant ---
class AssistantChatIn(BaseModel):
    message: str = Field(..., min_length=2, max_length=1500)
    language: str = Field(default="en", max_length=10)
    context_state: Optional[str] = None
    context_destination: Optional[str] = None
    history: List[Dict[str, str]] = Field(default_factory=list)

