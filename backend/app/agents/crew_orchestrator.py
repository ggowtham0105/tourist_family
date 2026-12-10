"""7-Agent CrewAI-structured travel orchestration grounded in verified database records."""

from __future__ import annotations

import json
import logging
from datetime import timedelta
from decimal import Decimal
from typing import Any, Dict, List, Optional

import httpx
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from backend.app.agents.crewai_cloud import kickoff_and_poll_crewai
from backend.app.core.config import get_settings
from backend.app.models.entities import Attraction, Destination, District, Hotel, Restaurant, State
from backend.app.schemas.trips import BudgetCalculateIn, RouteComputeIn, TripGenerateIn, WaypointIn
from backend.app.services.budget_service import calculate_deterministic_budget
from backend.app.services.geo_service import compute_route, fetch_destination_weather, haversine_km


logger = logging.getLogger("yatraverse")


class PlannedStopSchema(BaseModel):
    attraction_id: Optional[str] = None
    destination_id: Optional[str] = None
    stop_order: int
    time_slot: str
    title: str
    category: str
    description: str
    duration_minutes: int = 90
    travel_from_prev_km: Optional[float] = None
    travel_from_prev_minutes: Optional[int] = None
    transport_mode: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    is_verified_coords: bool = False
    estimated_cost_inr: Optional[float] = None
    notes: Optional[str] = None


class PlannedDaySchema(BaseModel):
    day_number: int
    trip_date: str
    theme: str
    notes: Optional[str] = None
    estimated_day_cost_inr: float = 0.0
    stops: List[PlannedStopSchema] = Field(default_factory=list)


class GeneratedItineraryOutput(BaseModel):
    title: str
    destination_id: Optional[str] = None
    state_id: Optional[str] = None
    why_this_route: str
    warnings: List[str] = Field(default_factory=list)
    schedule_summary: Dict[str, Any] = Field(default_factory=dict)
    estimated_budget: Dict[str, Any] = Field(default_factory=dict)
    days: List[PlannedDaySchema] = Field(default_factory=list)
    local_discovery_highlights: Dict[str, Any] = Field(default_factory=dict)
    weather_summary: Dict[str, Any] = Field(default_factory=dict)
    agent_telemetry: Dict[str, Any] = Field(default_factory=dict)
    ai_provider: str
    verification_status: str


class DestinationResearchAgent:
    """Agent 1: Resolves verified destinations, districts, and attractions from database."""

    name = "Destination Research Agent"

    def run(self, db: Session, req: TripGenerateIn) -> Dict[str, Any]:
        ql = req.destination.strip().lower()
        dests = db.scalars(
            select(Destination)
            .options(
                selectinload(Destination.state),
                selectinload(Destination.district),
                selectinload(Destination.category),
                selectinload(Destination.attractions),
            )
            .where(Destination.verification_status == "verified")
        ).all()

        matched: List[Destination] = []
        for d in dests:
            if (
                ql in d.name.lower()
                or ql in d.slug.lower()
                or (d.district and (ql in d.district.name.lower() or ql in d.district.slug.lower() or any(ql in str(a).lower() for a in (d.district.aliases or []))))
                or (d.state and (ql in d.state.name.lower() or ql == d.state.code.lower()))
                or any(ql in str(t).lower() for t in (d.tags or []))
            ):
                matched.append(d)

        # Fallback to state-level match if destination string mentions a state
        matched.sort(key=lambda d: (-d.popularity_score, d.name))
        primary_dest = matched[0] if matched else None

        # Collect verified attractions prioritized by user travel interests
        interest_tokens = {t.strip().lower() for t in req.travel_interests}
        attractions: List[Attraction] = []
        for d in matched[:3]:
            attractions.extend([a for a in d.attractions if a.verification_status == "verified"])

        def _interest_score(attr: Attraction) -> int:
            txt = f"{attr.name} {attr.description}".lower()
            return sum(2 for tok in interest_tokens if tok in txt)

        attractions.sort(key=_interest_score, reverse=True)

        return {
            "found": primary_dest is not None,
            "primary_destination": primary_dest,
            "matched_destinations": matched[:4],
            "attractions": attractions,
            "unavailable_notice": None if primary_dest else f"No curated database entry matched '{req.destination}'. Review itinerary details manually before traveling.",
        }


class ItineraryPlanningAgent:
    """Agent 2: Builds balanced morning/afternoon/evening multi-day itinerary sequences."""

    name = "Itinerary Planning Agent"

    async def run(
        self,
        req: TripGenerateIn,
        research: Dict[str, Any],
        use_llm_enrichment: bool = True,
    ) -> Dict[str, Any]:
        duration_days = (req.end_date - req.start_date).days + 1
        primary: Optional[Destination] = research["primary_destination"]
        attractions: List[Attraction] = research["attractions"]
        slots = ["morning", "afternoon", "evening"]

        # Optional CrewAI Cloud / LLM narrative enrichment (strictly bounded and validated)
        llm_narrative: Optional[str] = None
        provider_used = "deterministic_db_planner"
        model_usage: Dict[str, Any] = {"provider": "local_db", "calls": 0}

        if use_llm_enrichment and primary is not None:
            llm_narrative, provider_used, model_usage = await self._try_llm_or_crewai_narrative(req, primary, attractions)

        days: List[PlannedDaySchema] = []
        idx = 0
        for d_num in range(1, duration_days + 1):
            cur_date = req.start_date + timedelta(days=d_num - 1)
            day_stops: List[PlannedStopSchema] = []
            max_minutes = int(req.available_hours_per_day * 60)
            used_minutes = 0

            # Distribute up to 3 slots per day from verified attractions without duplicating unnecessarily
            for slot_idx, slot in enumerate(slots):
                if idx < len(attractions):
                    attr = attractions[idx]
                    idx += 1
                    dur = attr.estimated_visit_minutes or 90
                    if used_minutes + dur > max_minutes and day_stops:
                        continue
                    used_minutes += dur
                    has_coords = attr.latitude is not None and attr.longitude is not None
                    day_stops.append(PlannedStopSchema(
                        attraction_id=str(attr.id),
                        destination_id=str(attr.destination_id),
                        stop_order=len(day_stops) + 1,
                        time_slot=slot,
                        title=attr.name,
                        category="Verified Attraction",
                        description=attr.description,
                        duration_minutes=dur,
                        transport_mode=req.transport_mode,
                        latitude=attr.latitude,
                        longitude=attr.longitude,
                        is_verified_coords=has_coords,
                        estimated_cost_inr=None,
                        notes=attr.tips or (f"Entry fee: {attr.entry_fee_info}" if attr.entry_fee_info else "Entry tariff & hours: verify locally before visiting."),
                    ))
                elif primary and slot_idx == 1 and d_num <= len(primary.activities or []):
                    act = primary.activities[d_num - 1]
                    day_stops.append(PlannedStopSchema(
                        destination_id=str(primary.id),
                        stop_order=len(day_stops) + 1,
                        time_slot=slot,
                        title=f"{act} — {primary.name}",
                        category="Local Experience",
                        description=f"Curated regional experience in {primary.name}: {act}.",
                        duration_minutes=90,
                        transport_mode=req.transport_mode,
                        latitude=None,
                        longitude=None,
                        is_verified_coords=False,
                        estimated_cost_inr=None,
                        notes="Unmapped activity — confirm exact local venue on arrival.",
                    ))

            if not day_stops and primary:
                day_stops.append(PlannedStopSchema(
                    destination_id=str(primary.id),
                    stop_order=1,
                    time_slot="morning",
                    title=f"Explore {primary.name} Local Markets & Cuisine",
                    category="Free Exploration",
                    description=primary.summary,
                    duration_minutes=120,
                    transport_mode=req.transport_mode,
                    latitude=primary.latitude,
                    longitude=primary.longitude,
                    is_verified_coords=primary.latitude is not None and primary.longitude is not None,
                    notes="Flexible day for regional dining and relaxation.",
                ))

            theme = (
                f"{primary.name}: Core Heritage & Landmarks" if (d_num == 1 and primary)
                else (f"{primary.name}: Culture, Food & Scenic Trails" if primary else f"{req.destination} Exploration Day {d_num}")
            )
            days.append(PlannedDaySchema(
                day_number=d_num,
                trip_date=cur_date.isoformat(),
                theme=theme,
                stops=day_stops,
            ))

        why_route = llm_narrative or (
            f"Grounded in verified YatraVerse records for {primary.name} ({primary.state.name if primary.state else 'India'}), "
            f"paced for {req.adults} adult(s){f' and {req.children} child(ren)' if req.children else ''} via {req.transport_mode.replace('_', ' ')}."
            if primary
            else f"Draft schedule for {req.destination}. This destination does not yet have verified attractions in our catalog."
        )

        return {
            "days": days,
            "why_this_route": why_route,
            "ai_provider": provider_used,
            "model_usage": model_usage,
        }

    async def _try_llm_or_crewai_narrative(
        self, req: TripGenerateIn, primary: Destination, attractions: List[Attraction]
    ) -> tuple[Optional[str], str, Dict[str, Any]]:
        settings = get_settings()
        attr_names = ", ".join(a.name for a in attractions[:8]) or primary.name

        if settings.openai_api_key:
            try:
                prompt = (
                    f"Write a concise 2-sentence travel rationale in language '{req.preferred_language}' "
                    f"for visiting {primary.name} ({primary.state.name if primary.state else 'India'}) "
                    f"covering only these verified attractions: {attr_names}. "
                    f"Transport mode: {req.transport_mode}. Do not invent any prices or opening hours."
                )
                async with httpx.AsyncClient(timeout=10.0) as client:
                    resp = await client.post(
                        "https://api.openai.com/v1/chat/completions",
                        headers={"Authorization": f"Bearer {settings.openai_api_key}"},
                        json={
                            "model": settings.llm_model,
                            "messages": [{"role": "user", "content": prompt}],
                            "max_tokens": 140,
                            "temperature": 0.4,
                        },
                    )
                    resp.raise_for_status()
                    data = resp.json()
                    txt = data["choices"][0]["message"]["content"].strip()
                    return txt, f"openai:{settings.llm_model}", {"provider": "openai", "usage": data.get("usage", {})}
            except Exception as exc:
                logger.warning('"OpenAI narrative enrichment failed: %s"', exc)

        # Fallback to CrewAI Cloud if configured and destination is in Tamil Nadu (legacy crew)
        if settings.effective_crewai_url and primary.state and primary.state.code == "TN":
            crew_res = await kickoff_and_poll_crewai({
                "district": primary.district.slug if primary.district else primary.slug,
                "travel_date": req.start_date.isoformat(),
                "days": (req.end_date - req.start_date).days + 1,
                "hours_per_day": req.available_hours_per_day,
                "adults": req.adults,
                "children": req.children,
                "transport": req.transport_mode,
                "budget": req.budget_tier,
                "interests": ", ".join(req.travel_interests),
                "language": "ta" if req.preferred_language == "ta" else "en",
                "guide_id": f"yv-{primary.slug}",
            }, timeout_s=12.0)
            if crew_res and crew_res.get("why_this_route"):
                return str(crew_res["why_this_route"]), "crewai_cloud", {"provider": "crewai_cloud", "calls": 1}

        return None, "deterministic_db_planner", {"provider": "local_db", "calls": 0}


class RoutePlanningAgent:
    """Agent 3: Computes real distances & route optimization across verified coordinates."""

    name = "Route Planning Agent"

    async def run(self, db: Session, req: TripGenerateIn, days: List[PlannedDaySchema]) -> float:
        total_km = 0.0
        for day in days:
            coord_stops = [s for s in day.stops if s.is_verified_coords and s.latitude is not None and s.longitude is not None]
            if len(coord_stops) >= 2:
                waypoints = [WaypointIn(name=s.title, latitude=s.latitude, longitude=s.longitude) for s in coord_stops]
                route_res = await compute_route(
                    RouteComputeIn(waypoints=waypoints, transport_mode=req.transport_mode, optimize_waypoints=False),
                    db=db,
                )
                for seg_idx, seg in enumerate(route_res.segments):
                    target_stop = coord_stops[seg_idx + 1]
                    target_stop.travel_from_prev_km = seg.distance_km
                    target_stop.travel_from_prev_minutes = seg.duration_minutes
                total_km += route_res.total_distance_km or 0.0
        return round(total_km, 2)


class BudgetCalculationAgent:
    """Agent 4: Deterministic monetary estimator across all 7 categories."""

    name = "Budget Calculation Agent"

    def run(self, req: TripGenerateIn, days: List[PlannedDaySchema], route_km: float) -> Dict[str, Any]:
        duration_days = (req.end_date - req.start_date).days + 1
        budget = calculate_deterministic_budget(BudgetCalculateIn(
            duration_days=duration_days,
            adults=req.adults,
            children=req.children,
            transport_mode=req.transport_mode,
            budget_tier=req.budget_tier,
            estimated_distance_km=max(route_km, 40.0 * duration_days),
            accommodation_preference=req.accommodation_preference,
        ))
        per_day = round(budget["total_inr"] / max(1, duration_days), 2)
        for day in days:
            day.estimated_day_cost_inr = per_day
        if req.total_budget is not None:
            budget["user_target_budget_inr"] = float(req.total_budget)
            budget["within_target_budget"] = Decimal(str(budget["total_inr"])) <= req.total_budget
        return budget


class LocalDiscoveryAgent:
    """Agent 5: Queries database hotels & restaurants when accommodation/food context is needed."""

    name = "Local Discovery Agent"

    def run(self, db: Session, primary: Optional[Destination]) -> Dict[str, Any]:
        if not primary:
            return {"hotels": [], "restaurants": [], "note": "Local dining/stay lookup requires a verified destination."}
        hotels = db.scalars(select(Hotel).where(Hotel.destination_id == primary.id).limit(5)).all()
        restaurants = db.scalars(select(Restaurant).where(Restaurant.destination_id == primary.id).limit(5)).all()
        return {
            "hotels": [{"name": h.name, "type": h.accommodation_type, "price_is_estimate": h.price_is_estimate} for h in hotels],
            "restaurants": [{"name": r.name, "cuisine": r.cuisine, "price_is_estimate": r.price_is_estimate} for r in restaurants],
            "note": "Use the Local Discovery tab (/api/local-discovery) for live Google Places / OpenStreetMap hotels, restaurants, EV chargers, fuel pumps, and hospitals.",
        }


class TravelSafetyInformationAgent:
    """Agent 6: Produces verified destination seasonal, permit, and safety guidance."""

    name = "Travel Safety Information Agent"

    async def run(self, req: TripGenerateIn, primary: Optional[Destination], research: Dict[str, Any]) -> tuple[List[str], Dict[str, Any]]:
        warnings: List[str] = []
        if research.get("unavailable_notice"):
            warnings.append(research["unavailable_notice"])

        if primary and primary.state:
            code = primary.state.code
            if code in {"AR", "MZ", "NL"}:
                warnings.append(f"Permit Advisory: Domestic Indian visitors require an official Inner Line Permit (ILP) to enter {primary.state.name}.")
            if code == "LD":
                warnings.append("Permit Advisory: Non-resident visitors require an official Lakshadweep entry permit via authorized portals.")
            if code in {"LA", "SK"}:
                warnings.append("Altitude Advisory: Locations above 3,000m require gradual acclimatization and warm weather layers.")
            if primary.state.best_season_qualification:
                warnings.append(f"Seasonal Note ({primary.state.best_season_source or 'Official Tourism Portal'}): {primary.state.best_season_qualification}")

        if "temples" in {i.lower() for i in req.travel_interests} or (primary and primary.category and primary.category.slug == "temples-religious"):
            warnings.append("Temple Etiquette: Modest traditional attire is requested at many Indian shrines; verify sanctum darshan hours locally.")

        weather = (
            await fetch_destination_weather(primary.latitude, primary.longitude, primary.name)
            if primary
            else {"weather_available": False, "forecast": []}
        )
        return warnings, weather


class FinalResponseAgent:
    """Agent 7: Validates final JSON payload and records orchestration telemetry."""

    name = "Final Response Agent"

    def run(
        self,
        req: TripGenerateIn,
        research: Dict[str, Any],
        itinerary: Dict[str, Any],
        budget: Dict[str, Any],
        local_info: Dict[str, Any],
        warnings: List[str],
        weather: Dict[str, Any],
        agents_executed: List[str],
    ) -> GeneratedItineraryOutput:
        primary: Optional[Destination] = research["primary_destination"]
        duration_days = (req.end_date - req.start_date).days + 1
        days: List[PlannedDaySchema] = itinerary["days"]
        total_mins = sum(sum(s.duration_minutes for s in d.stops) for d in days)

        title = f"{duration_days}-Day {primary.name} Trip" if primary else f"{duration_days}-Day {req.destination} Plan"
        verification_status = "verified" if primary else "needs_review"

        return GeneratedItineraryOutput(
            title=title,
            destination_id=str(primary.id) if primary else None,
            state_id=str(primary.state_id) if primary else None,
            why_this_route=itinerary["why_this_route"],
            warnings=warnings,
            schedule_summary={
                "fits_schedule": total_mins <= int(duration_days * req.available_hours_per_day * 60),
                "total_activity_minutes": total_mins,
                "available_minutes": int(duration_days * req.available_hours_per_day * 60),
                "message": f"Planned {total_mins} activity mins across {duration_days} day(s).",
            },
            estimated_budget=budget,
            days=days,
            local_discovery_highlights=local_info,
            weather_summary=weather,
            agent_telemetry={
                "agents_executed": agents_executed,
                "model_usage": itinerary["model_usage"],
            },
            ai_provider=itinerary["ai_provider"],
            verification_status=verification_status,
        )


async def orchestrate_trip_generation(db: Session, req: TripGenerateIn) -> GeneratedItineraryOutput:
    """Execute selective multi-agent CrewAI workflow grounded in DB & real APIs."""
    agents_executed: List[str] = []

    research_agent = DestinationResearchAgent()
    research = research_agent.run(db, req)
    agents_executed.append(research_agent.name)

    plan_agent = ItineraryPlanningAgent()
    itinerary = await plan_agent.run(req, research, use_llm_enrichment=True)
    agents_executed.append(plan_agent.name)

    route_agent = RoutePlanningAgent()
    route_km = await route_agent.run(db, req, itinerary["days"])
    agents_executed.append(route_agent.name)

    budget_agent = BudgetCalculationAgent()
    budget = budget_agent.run(req, itinerary["days"], route_km)
    agents_executed.append(budget_agent.name)

    # Selective invocation: only invoke LocalDiscoveryAgent when food/stay/shopping preferences apply
    local_info: Dict[str, Any] = {}
    if req.accommodation_preference or any(i in {"food", "shopping", "family"} for i in req.travel_interests):
        local_agent = LocalDiscoveryAgent()
        local_info = local_agent.run(db, research["primary_destination"])
        agents_executed.append(local_agent.name)

    safety_agent = TravelSafetyInformationAgent()
    warnings, weather = await safety_agent.run(req, research["primary_destination"], research)
    agents_executed.append(safety_agent.name)

    final_agent = FinalResponseAgent()
    agents_executed.append(final_agent.name)
    return final_agent.run(
        req=req,
        research=research,
        itinerary=itinerary,
        budget=budget,
        local_info=local_info,
        warnings=warnings,
        weather=weather,
        agents_executed=agents_executed,
    )

