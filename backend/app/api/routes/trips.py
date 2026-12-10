"""Trip planning, async itinerary generation, editing, regeneration, and sharing endpoints."""

from __future__ import annotations

import asyncio
import secrets
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Dict, List, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from backend.app.agents.crew_orchestrator import GeneratedItineraryOutput, orchestrate_trip_generation
from backend.app.core.database import SessionLocal, get_db
from backend.app.core.security import get_current_user, get_optional_user
from backend.app.middleware.rate_limit import limiter
from backend.app.models.entities import (
    Attraction,
    Destination,
    ItineraryDay,
    ItineraryStop,
    TravelPlan,
    TripMember,
    UserProfile,
)
from backend.app.schemas.trips import (
    TripGenerateIn,
    TripJobOut,
    TripOut,
    TripUpdateIn,
)


router = APIRouter(prefix="/api/trips", tags=["Trips & AI Planner"])

# In-memory job registry for async long-running itinerary generation
TRIP_JOBS: Dict[str, TripJobOut] = {}


def _to_uuid(raw: str) -> Optional[uuid.UUID]:
    try:
        return uuid.UUID(raw)
    except (ValueError, TypeError):
        return None


def _persist_generated_plan(
    db: Session,
    req: TripGenerateIn,
    generated: GeneratedItineraryOutput,
    user: Optional[UserProfile],
) -> TravelPlan:
    slug_base = req.destination.lower().strip().replace(" ", "-")[:40]
    share_slug = f"{slug_base}-{secrets.token_hex(4)}"

    plan = TravelPlan(
        user_id=user.id if user else None,
        share_slug=share_slug,
        title=generated.title,
        starting_location=req.starting_location.strip(),
        destination_id=_to_uuid(generated.destination_id) if generated.destination_id else None,
        state_id=_to_uuid(generated.state_id) if generated.state_id else None,
        start_date=req.start_date,
        end_date=req.end_date,
        duration_days=(req.end_date - req.start_date).days + 1,
        adults=req.adults,
        children=req.children,
        total_budget_inr=req.total_budget or Decimal(str(generated.estimated_budget.get("total_inr", 0))),
        budget_tier=req.budget_tier,
        transport_mode=req.transport_mode,
        accommodation_preference=req.accommodation_preference,
        interests=req.travel_interests,
        preferred_language=req.preferred_language,
        status="planned",
        is_public=req.is_public or (user is None),
        ai_provider=generated.ai_provider,
        why_this_route=generated.why_this_route,
        warnings=generated.warnings,
        schedule_summary=generated.schedule_summary,
        estimated_budget_json=generated.estimated_budget,
        verification_status=generated.verification_status,
    )
    db.add(plan)
    db.flush()

    if user:
        db.add(TripMember(
            travel_plan_id=plan.id,
            user_id=user.id,
            name=user.full_name,
            email=user.email,
            role="owner",
            share_weight=Decimal("1.00"),
        ))

    for d_data in generated.days:
        day_obj = ItineraryDay(
            travel_plan_id=plan.id,
            day_number=d_data.day_number,
            trip_date=datetime.fromisoformat(d_data.trip_date).date(),
            theme=d_data.theme,
            notes=d_data.notes,
            estimated_day_cost_inr=Decimal(str(d_data.estimated_day_cost_inr)),
        )
        db.add(day_obj)
        db.flush()

        for s_data in d_data.stops:
            db.add(ItineraryStop(
                itinerary_day_id=day_obj.id,
                attraction_id=_to_uuid(s_data.attraction_id) if s_data.attraction_id else None,
                destination_id=_to_uuid(s_data.destination_id) if s_data.destination_id else None,
                stop_order=s_data.stop_order,
                time_slot=s_data.time_slot,
                title=s_data.title,
                category=s_data.category,
                description=s_data.description,
                duration_minutes=s_data.duration_minutes,
                travel_from_prev_km=s_data.travel_from_prev_km,
                travel_from_prev_minutes=s_data.travel_from_prev_minutes,
                transport_mode=s_data.transport_mode,
                latitude=s_data.latitude,
                longitude=s_data.longitude,
                is_verified_coords=s_data.is_verified_coords,
                estimated_cost_inr=Decimal(str(s_data.estimated_cost_inr)) if s_data.estimated_cost_inr is not None else None,
                notes=s_data.notes,
            ))

    db.commit()
    return _load_full_plan(db, plan.id)


def _load_full_plan(db: Session, plan_id: uuid.UUID) -> TravelPlan:
    return db.scalar(
        select(TravelPlan)
        .options(selectinload(TravelPlan.days).selectinload(ItineraryDay.stops))
        .where(TravelPlan.id == plan_id)
    )


async def _run_async_job(job_id: str, req: TripGenerateIn, user_id: Optional[uuid.UUID]) -> None:
    TRIP_JOBS[job_id].status = "running"
    TRIP_JOBS[job_id].progress_pct = 35
    TRIP_JOBS[job_id].current_agent = "Destination Research & Itinerary Agents"
    try:
        with SessionLocal() as db:
            user = db.scalar(select(UserProfile).where(UserProfile.id == user_id)) if user_id else None
            generated = await orchestrate_trip_generation(db, req)
            plan = _persist_generated_plan(db, req, generated, user)
            TRIP_JOBS[job_id].status = "completed"
            TRIP_JOBS[job_id].progress_pct = 100
            TRIP_JOBS[job_id].current_agent = "Final Response Agent"
            TRIP_JOBS[job_id].trip_id = plan.id
            TRIP_JOBS[job_id].trip = TripOut.model_validate(plan)
    except Exception as exc:
        TRIP_JOBS[job_id].status = "failed"
        TRIP_JOBS[job_id].error = str(exc)


@router.post("/generate")
@limiter.limit("20/minute")
async def generate_trip(
    request: Request,
    payload: TripGenerateIn,
    background_tasks: BackgroundTasks,
    user: Optional[UserProfile] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """Generate a verified multi-day itinerary via CrewAI/DB agents (sync or async job)."""
    if payload.async_mode:
        job_id = f"job-{secrets.token_hex(6)}"
        TRIP_JOBS[job_id] = TripJobOut(
            job_id=job_id,
            status="queued",
            progress_pct=10,
            current_agent="Destination Research Agent",
        )
        background_tasks.add_task(_run_async_job, job_id, payload, user.id if user else None)
        return TRIP_JOBS[job_id]

    generated = await orchestrate_trip_generation(db, payload)
    plan = _persist_generated_plan(db, payload, generated, user)
    return {
        "trip": TripOut.model_validate(plan),
        "weather_summary": generated.weather_summary,
        "local_discovery_highlights": generated.local_discovery_highlights,
        "agent_telemetry": generated.agent_telemetry,
    }


@router.get("/jobs/{job_id}", response_model=TripJobOut)
def get_trip_generation_job(job_id: str):
    """Poll status of an asynchronous AI itinerary generation job."""
    job = TRIP_JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip generation job not found.")
    return job


@router.get("", response_model=List[TripOut])
def list_my_trips(
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List saved, upcoming, and completed trips belonging to the authenticated user."""
    plans = db.scalars(
        select(TravelPlan)
        .options(selectinload(TravelPlan.days).selectinload(ItineraryDay.stops))
        .where(TravelPlan.user_id == user.id)
        .order_by(TravelPlan.start_date.asc(), TravelPlan.created_at.desc())
    ).all()
    return [TripOut.model_validate(p) for p in plans]


@router.get("/{trip_id}", response_model=TripOut)
def get_trip(
    trip_id: str,
    user: Optional[UserProfile] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """Retrieve a trip by UUID or public share_slug."""
    uid = _to_uuid(trip_id)
    stmt = select(TravelPlan).options(selectinload(TravelPlan.days).selectinload(ItineraryDay.stops))
    plan = db.scalar(stmt.where(TravelPlan.id == uid)) if uid else db.scalar(stmt.where(TravelPlan.share_slug == trip_id))
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found.")

    if not plan.is_public and plan.user_id is not None and (user is None or (user.id != plan.user_id and user.role != "admin")):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have permission to view this private trip.")

    return TripOut.model_validate(plan)


@router.put("/{trip_id}", response_model=TripOut)
def update_trip(
    trip_id: str,
    payload: TripUpdateIn,
    user: Optional[UserProfile] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """Edit itinerary details, stops, status, or sharing permissions."""
    uid = _to_uuid(trip_id)
    stmt = select(TravelPlan).options(selectinload(TravelPlan.days).selectinload(ItineraryDay.stops))
    plan = db.scalar(stmt.where(TravelPlan.id == uid)) if uid else db.scalar(stmt.where(TravelPlan.share_slug == trip_id))
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found.")

    if plan.user_id is not None and (user is None or (user.id != plan.user_id and user.role != "admin")):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to edit this trip.")

    if payload.title is not None:
        plan.title = payload.title.strip()
    if payload.starting_location is not None:
        plan.starting_location = payload.starting_location.strip()
    if payload.start_date is not None:
        plan.start_date = payload.start_date
    if payload.end_date is not None:
        if payload.end_date < plan.start_date:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="end_date cannot precede start_date.")
        plan.end_date = payload.end_date
    plan.duration_days = (plan.end_date - plan.start_date).days + 1
    if payload.status is not None:
        plan.status = payload.status
    if payload.is_public is not None:
        plan.is_public = payload.is_public
    if payload.accommodation_preference is not None:
        plan.accommodation_preference = payload.accommodation_preference

    if payload.days is not None:
        # Replace days & stops cleanly
        for existing_day in list(plan.days):
            db.delete(existing_day)
        db.flush()
        for d_in in payload.days:
            day_obj = ItineraryDay(
                travel_plan_id=plan.id,
                day_number=d_in.day_number,
                trip_date=d_in.trip_date,
                theme=d_in.theme,
                notes=d_in.notes,
            )
            db.add(day_obj)
            db.flush()
            for s_in in d_in.stops:
                db.add(ItineraryStop(
                    itinerary_day_id=day_obj.id,
                    attraction_id=s_in.attraction_id,
                    destination_id=s_in.destination_id,
                    stop_order=s_in.stop_order,
                    time_slot=s_in.time_slot,
                    title=s_in.title,
                    category=s_in.category,
                    description=s_in.description,
                    duration_minutes=s_in.duration_minutes,
                    travel_from_prev_km=s_in.travel_from_prev_km,
                    travel_from_prev_minutes=s_in.travel_from_prev_minutes,
                    transport_mode=s_in.transport_mode or plan.transport_mode,
                    latitude=s_in.latitude,
                    longitude=s_in.longitude,
                    is_verified_coords=s_in.is_verified_coords,
                    estimated_cost_inr=s_in.estimated_cost_inr,
                    notes=s_in.notes,
                ))

    db.commit()
    return TripOut.model_validate(_load_full_plan(db, plan.id))


@router.post("/{trip_id}/days/{day_number}/regenerate", response_model=TripOut)
def regenerate_trip_day(
    trip_id: uuid.UUID,
    day_number: int,
    user: Optional[UserProfile] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """Regenerate a single day's stops using unused verified attractions from the DB."""
    plan = _load_full_plan(db, trip_id)
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found.")
    if plan.user_id is not None and (user is None or (user.id != plan.user_id and user.role != "admin")):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to modify this trip.")

    target_day = next((d for d in plan.days if d.day_number == day_number), None)
    if not target_day:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Day {day_number} not found.")

    used_titles = {s.title for d in plan.days if d.day_number != day_number for s in d.stops}
    candidates: List[Attraction] = []
    if plan.destination_id:
        candidates = db.scalars(
            select(Attraction).where(Attraction.destination_id == plan.destination_id, Attraction.verification_status == "verified")
        ).all()
    elif plan.state_id:
        dests = db.scalars(select(Destination).where(Destination.state_id == plan.state_id)).all()
        if dests:
            candidates = db.scalars(
                select(Attraction).where(Attraction.destination_id.in_([d.id for d in dests]), Attraction.verification_status == "verified")
            ).all()

    fresh = [a for a in candidates if a.name not in used_titles]
    pool = fresh or candidates
    if not pool:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No alternative verified attractions found in database.")

    for old_stop in list(target_day.stops):
        db.delete(old_stop)
    db.flush()

    slots = ["morning", "afternoon", "evening"]
    for idx, attr in enumerate(pool[:3]):
        db.add(ItineraryStop(
            itinerary_day_id=target_day.id,
            attraction_id=attr.id,
            destination_id=attr.destination_id,
            stop_order=idx + 1,
            time_slot=slots[idx],
            title=attr.name,
            category="Verified Attraction (Refreshed)",
            description=attr.description,
            duration_minutes=attr.estimated_visit_minutes or 90,
            transport_mode=plan.transport_mode,
            latitude=attr.latitude,
            longitude=attr.longitude,
            is_verified_coords=attr.latitude is not None and attr.longitude is not None,
            notes=attr.tips or "Verify local timings before visiting.",
        ))

    db.commit()
    return TripOut.model_validate(_load_full_plan(db, plan.id))


@router.delete("/{trip_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_trip(
    trip_id: uuid.UUID,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a saved travel plan owned by the authenticated user (or admin)."""
    plan = db.scalar(select(TravelPlan).where(TravelPlan.id == trip_id))
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found.")
    if plan.user_id != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to delete this trip.")
    db.delete(plan)
    db.commit()

