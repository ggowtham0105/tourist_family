"""Catalog & geographic discovery endpoints (states, districts, destinations, attractions, reviews)."""

from __future__ import annotations

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.core.security import get_current_user
from backend.app.models.entities import Review, UserProfile
from backend.app.schemas.catalog import (
    AttractionDetailOut,
    CategoryOut,
    DestinationDetailOut,
    DistrictOut,
    DistrictSpotlightOut,
    ReviewCreateIn,
    ReviewOut,
    StateDetailOut,
    StateOut,
)
from backend.app.services import catalog_service


router = APIRouter(prefix="/api", tags=["Catalog & Discovery"])


@router.get("/states", response_model=List[StateOut])
def get_states(
    territory_type: Optional[str] = Query(default=None, pattern="^(state|union_territory)$"),
    region: Optional[str] = None,
    q: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """List all 28 Indian states and 8 union territories with optional filters."""
    return catalog_service.list_states(db, territory_type=territory_type, region=region, q=q)


@router.get("/states/{state_id}", response_model=StateDetailOut)
def get_state_detail(state_id: str, db: Session = Depends(get_db)):
    """Retrieve complete state profile, cities, cultural highlights, food, and destinations."""
    detail = catalog_service.get_state_detail(db, state_id)
    if not detail:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"State '{state_id}' not found.")
    return detail


@router.get("/districts/highlights", response_model=List[DistrictSpotlightOut])
def get_district_highlights(
    q: str = Query(default="", max_length=100),
    limit: int = Query(default=6, ge=1, le=20),
    db: Session = Depends(get_db),
):
    """Search districts across India and return famous destinations & attractions to highlight."""
    return catalog_service.search_district_highlights(db, q=q, limit=limit)


@router.get("/districts/{state_id}", response_model=List[DistrictOut])
def get_districts_by_state(state_id: str, q: Optional[str] = None, db: Session = Depends(get_db)):
    """List verified districts within a given state (UUID, code, or slug)."""
    districts = catalog_service.list_districts_for_state(db, state_id, q=q)
    if districts is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"State '{state_id}' not found.")
    return districts


@router.get("/categories", response_model=List[CategoryOut])
def get_categories(db: Session = Depends(get_db)):
    """List all travel destination categories with verified counts."""
    return catalog_service.list_categories(db)


@router.get("/destinations")
def get_destinations(
    state: Optional[str] = None,
    district: Optional[str] = None,
    city: Optional[str] = None,
    category: Optional[str] = None,
    budget_tier: Optional[str] = Query(default=None, pattern="^(budget|moderate|luxury)$"),
    season: Optional[str] = None,
    q: Optional[str] = None,
    featured: Optional[bool] = None,
    trending: Optional[bool] = None,
    sort_by: str = Query(default="popularity", pattern="^(popularity|name|duration)$"),
    limit: int = Query(default=24, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    """Search and filter India-wide verified destinations."""
    total, items = catalog_service.search_destinations(
        db=db,
        state=state,
        district=district,
        city=city,
        category=category,
        budget_tier=budget_tier,
        season=season,
        q=q,
        featured=featured,
        trending=trending,
        sort_by=sort_by,
        limit=limit,
        offset=offset,
    )
    return {"total": total, "limit": limit, "offset": offset, "items": items}


@router.get("/destinations/{destination_id}", response_model=DestinationDetailOut)
def get_destination_detail(destination_id: str, db: Session = Depends(get_db)):
    """Retrieve complete destination details, verified attractions, nearby places, and reviews."""
    detail = catalog_service.get_destination_detail(db, destination_id)
    if not detail:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Destination '{destination_id}' not found.")
    return detail


@router.get("/attractions/{attraction_id}", response_model=AttractionDetailOut)
def get_attraction_detail(attraction_id: str, db: Session = Depends(get_db)):
    """Retrieve verified attraction record with parent destination and provenance."""
    detail = catalog_service.get_attraction_detail(db, attraction_id)
    if not detail:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Attraction '{attraction_id}' not found.")
    return detail


@router.post("/destinations/{destination_id}/reviews", response_model=ReviewOut, status_code=status.HTTP_201_CREATED)
def submit_destination_review(
    destination_id: str,
    payload: ReviewCreateIn,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Submit a traveler review (queued for admin moderation)."""
    dest = catalog_service.get_destination_detail(db, destination_id)
    if not dest:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Destination not found.")

    review = Review(
        destination_id=dest.id,
        attraction_id=payload.attraction_id,
        user_id=user.id,
        rating=payload.rating,
        title=payload.title,
        comment=payload.comment,
        visit_month=payload.visit_month,
        moderation_status="pending",
    )
    db.add(review)
    db.commit()
    db.refresh(review)
    return ReviewOut(
        id=review.id,
        destination_id=review.destination_id,
        user_id=review.user_id,
        author_name=user.full_name,
        rating=review.rating,
        title=review.title,
        comment=review.comment,
        visit_month=review.visit_month,
        moderation_status=review.moderation_status,
        created_at=review.created_at,
    )

