"""Role-protected Admin Dashboard endpoints for CRUD, verification, moderation, duplicates, and ETL."""

from __future__ import annotations

import importlib.util
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from backend.app.core.database import get_db
from backend.app.core.security import require_admin
from backend.app.models.entities import (
    Attraction,
    AttractionImage,
    DataIngestionLog,
    DataSource,
    Destination,
    DestinationCategory,
    District,
    Review,
    State,
    TravelPlan,
    UserProfile,
)
from backend.app.services import catalog_service


router = APIRouter(prefix="/api/admin", tags=["Admin Dashboard"])


# --- Admin Request Schemas ---
class StateUpsertIn(BaseModel):
    code: str = Field(..., min_length=2, max_length=10)
    name: str
    slug: str
    local_name: Optional[str] = None
    territory_type: str = "state"
    region: str = "South"
    capital: str
    tagline: Optional[str] = None
    introduction: str
    recommended_duration_days: Optional[int] = 4
    best_visiting_season: Optional[str] = None
    best_season_source: Optional[str] = None
    best_season_qualification: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    verification_status: str = "verified"


class DistrictUpsertIn(BaseModel):
    state_id: uuid.UUID
    name: str
    slug: str
    local_name: Optional[str] = None
    tagline: Optional[str] = None
    aliases: List[str] = Field(default_factory=list)
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    verification_status: str = "verified"


class DestinationUpsertIn(BaseModel):
    state_id: uuid.UUID
    district_id: Optional[uuid.UUID] = None
    category_id: Optional[uuid.UUID] = None
    name: str
    slug: str
    local_name: Optional[str] = None
    summary: str
    description: str
    address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    estimated_visit_duration_minutes: Optional[int] = 180
    best_visiting_season: Optional[str] = None
    budget_tier: str = "moderate"
    activities: List[str] = Field(default_factory=list)
    hero_image_url: Optional[str] = None
    is_featured: bool = False
    is_trending: bool = False
    verification_status: str = "pending_review"
    source_id: Optional[uuid.UUID] = None


class AttractionUpsertIn(BaseModel):
    destination_id: uuid.UUID
    name: str
    slug: str
    local_name: Optional[str] = None
    description: str
    address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    estimated_visit_minutes: Optional[int] = 60
    visiting_hours: Optional[str] = None
    entry_fee_info: Optional[str] = None
    tips: Optional[str] = None
    verification_status: str = "pending_review"


class ImageCreateIn(BaseModel):
    destination_id: Optional[uuid.UUID] = None
    attraction_id: Optional[uuid.UUID] = None
    image_url: str
    caption: Optional[str] = None
    photographer: Optional[str] = None
    license_name: Optional[str] = None
    source_name: Optional[str] = None
    is_primary: bool = False


class SourceCreateIn(BaseModel):
    name: str
    source_type: str
    base_url: Optional[str] = None
    license_info: Optional[str] = None
    attribution_text: Optional[str] = None


class VerifyIn(BaseModel):
    verification_status: str = Field(..., pattern="^(verified|pending_review|unverified|archived)$")


class UserUpdateAdminIn(BaseModel):
    role: Optional[str] = Field(default=None, pattern="^(traveler|editor|admin)$")
    is_active: Optional[bool] = None


class ReviewModerateIn(BaseModel):
    moderation_status: str = Field(..., pattern="^(pending|approved|rejected)$")


# --- Analytics (strictly real DB aggregations — zero fake statistics) ---
@router.get("/analytics")
def get_admin_analytics(
    _admin: UserProfile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Real database analytics across geographic catalog, trips, users, moderation, and ETL."""
    states_count = db.scalar(select(func.count(State.id))) or 0
    districts_count = db.scalar(select(func.count(District.id))) or 0
    dest_total = db.scalar(select(func.count(Destination.id))) or 0
    dest_verified = db.scalar(select(func.count(Destination.id)).where(Destination.verification_status == "verified")) or 0
    dest_pending = db.scalar(select(func.count(Destination.id)).where(Destination.verification_status == "pending_review")) or 0
    attractions_count = db.scalar(select(func.count(Attraction.id))) or 0
    trips_count = db.scalar(select(func.count(TravelPlan.id))) or 0
    users_count = db.scalar(select(func.count(UserProfile.id))) or 0
    pending_reviews = db.scalar(select(func.count(Review.id)).where(Review.moderation_status == "pending")) or 0
    sources_count = db.scalar(select(func.count(DataSource.id))) or 0
    etl_runs = db.scalar(select(func.count(DataIngestionLog.id))) or 0

    by_state_rows = db.execute(
        select(State.name, func.count(Destination.id))
        .outerjoin(Destination, Destination.state_id == State.id)
        .group_by(State.id, State.name)
        .order_by(func.count(Destination.id).desc())
        .limit(10)
    ).all()

    return {
        "counts": {
            "states_and_uts": int(states_count),
            "districts": int(districts_count),
            "destinations_total": int(dest_total),
            "destinations_verified": int(dest_verified),
            "destinations_pending": int(dest_pending),
            "attractions": int(attractions_count),
            "travel_plans": int(trips_count),
            "users": int(users_count),
            "pending_reviews": int(pending_reviews),
            "data_sources": int(sources_count),
            "etl_runs": int(etl_runs),
        },
        "top_states_by_destinations": [{"state": row[0], "destinations": int(row[1])} for row in by_state_rows],
    }


# --- State & District Management ---
@router.post("/states", status_code=status.HTTP_201_CREATED)
def admin_create_state(payload: StateUpsertIn, _admin: UserProfile = Depends(require_admin), db: Session = Depends(get_db)):
    obj = State(**payload.model_dump())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.put("/states/{state_id}")
def admin_update_state(state_id: uuid.UUID, payload: StateUpsertIn, _admin: UserProfile = Depends(require_admin), db: Session = Depends(get_db)):
    obj = db.scalar(select(State).where(State.id == state_id))
    if not obj:
        raise HTTPException(status_code=404, detail="State not found.")
    for k, v in payload.model_dump().items():
        setattr(obj, k, v)
    db.commit()
    db.refresh(obj)
    return obj


@router.post("/districts", status_code=status.HTTP_201_CREATED)
def admin_create_district(payload: DistrictUpsertIn, _admin: UserProfile = Depends(require_admin), db: Session = Depends(get_db)):
    obj = District(**payload.model_dump())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/districts/{district_id}", status_code=status.HTTP_204_NO_CONTENT)
def admin_delete_district(district_id: uuid.UUID, _admin: UserProfile = Depends(require_admin), db: Session = Depends(get_db)):
    obj = db.scalar(select(District).where(District.id == district_id))
    if not obj:
        raise HTTPException(status_code=404, detail="District not found.")
    db.delete(obj)
    db.commit()


# --- Destination & Attraction Management + Verification ---
@router.get("/destinations")
def admin_list_all_destinations(
    verification_status: Optional[str] = None,
    _admin: UserProfile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    stmt = select(Destination).options(selectinload(Destination.state), selectinload(Destination.district), selectinload(Destination.category))
    if verification_status:
        stmt = stmt.where(Destination.verification_status == verification_status)
    rows = db.scalars(stmt.order_by(Destination.updated_at.desc())).all()
    return [catalog_service.destination_to_summary(d) for d in rows]


@router.post("/destinations", status_code=status.HTTP_201_CREATED)
def admin_create_destination(payload: DestinationUpsertIn, _admin: UserProfile = Depends(require_admin), db: Session = Depends(get_db)):
    obj = Destination(**payload.model_dump())
    if obj.verification_status == "verified":
        obj.last_verified_at = datetime.now(timezone.utc)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.put("/destinations/{destination_id}")
def admin_update_destination(destination_id: uuid.UUID, payload: DestinationUpsertIn, _admin: UserProfile = Depends(require_admin), db: Session = Depends(get_db)):
    obj = db.scalar(select(Destination).where(Destination.id == destination_id))
    if not obj:
        raise HTTPException(status_code=404, detail="Destination not found.")
    for k, v in payload.model_dump().items():
        setattr(obj, k, v)
    if obj.verification_status == "verified":
        obj.last_verified_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(obj)
    return obj


@router.patch("/destinations/{destination_id}/verify")
def admin_verify_destination(destination_id: uuid.UUID, payload: VerifyIn, _admin: UserProfile = Depends(require_admin), db: Session = Depends(get_db)):
    obj = db.scalar(select(Destination).where(Destination.id == destination_id))
    if not obj:
        raise HTTPException(status_code=404, detail="Destination not found.")
    obj.verification_status = payload.verification_status
    if payload.verification_status == "verified":
        obj.last_verified_at = datetime.now(timezone.utc)
    db.commit()
    return {"id": str(obj.id), "verification_status": obj.verification_status}


@router.delete("/destinations/{destination_id}", status_code=status.HTTP_204_NO_CONTENT)
def admin_delete_destination(destination_id: uuid.UUID, _admin: UserProfile = Depends(require_admin), db: Session = Depends(get_db)):
    obj = db.scalar(select(Destination).where(Destination.id == destination_id))
    if not obj:
        raise HTTPException(status_code=404, detail="Destination not found.")
    db.delete(obj)
    db.commit()


@router.post("/attractions", status_code=status.HTTP_201_CREATED)
def admin_create_attraction(payload: AttractionUpsertIn, _admin: UserProfile = Depends(require_admin), db: Session = Depends(get_db)):
    obj = Attraction(**payload.model_dump())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.patch("/attractions/{attraction_id}/verify")
def admin_verify_attraction(attraction_id: uuid.UUID, payload: VerifyIn, _admin: UserProfile = Depends(require_admin), db: Session = Depends(get_db)):
    obj = db.scalar(select(Attraction).where(Attraction.id == attraction_id))
    if not obj:
        raise HTTPException(status_code=404, detail="Attraction not found.")
    obj.verification_status = payload.verification_status
    if payload.verification_status == "verified":
        obj.last_verified_at = datetime.now(timezone.utc)
    db.commit()
    return {"id": str(obj.id), "verification_status": obj.verification_status}


@router.post("/images", status_code=status.HTTP_201_CREATED)
def admin_add_image(payload: ImageCreateIn, _admin: UserProfile = Depends(require_admin), db: Session = Depends(get_db)):
    if not payload.destination_id and not payload.attraction_id:
        raise HTTPException(status_code=400, detail="Either destination_id or attraction_id is required.")
    obj = AttractionImage(**payload.model_dump(), thumbnail_url=payload.image_url, verification_status="verified")
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/images/{image_id}", status_code=status.HTTP_204_NO_CONTENT)
def admin_delete_image(image_id: uuid.UUID, _admin: UserProfile = Depends(require_admin), db: Session = Depends(get_db)):
    obj = db.scalar(select(AttractionImage).where(AttractionImage.id == image_id))
    if not obj:
        raise HTTPException(status_code=404, detail="Image not found.")
    db.delete(obj)
    db.commit()


# --- Sources, Duplicate Detection, Users, Reviews & ETL Monitoring ---
@router.get("/sources")
def admin_list_sources(_admin: UserProfile = Depends(require_admin), db: Session = Depends(get_db)):
    return db.scalars(select(DataSource).order_by(DataSource.name.asc())).all()


@router.post("/sources", status_code=status.HTTP_201_CREATED)
def admin_create_source(payload: SourceCreateIn, _admin: UserProfile = Depends(require_admin), db: Session = Depends(get_db)):
    obj = DataSource(**payload.model_dump())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.get("/duplicates")
def admin_detect_duplicates(_admin: UserProfile = Depends(require_admin), db: Session = Depends(get_db)):
    """Run live duplicate detection across all destination records in the database."""
    cleaner_path = Path(__file__).resolve().parents[4] / "data-engineering" / "transformations" / "cleaner.py"
    spec = importlib.util.spec_from_file_location("de_cleaner", cleaner_path)
    cleaner = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(cleaner)

    dests = db.scalars(select(Destination).options(selectinload(Destination.state))).all()
    payload = [
        {
            "slug": d.slug,
            "name": d.name,
            "state_code": d.state.code if d.state else "IN",
            "latitude": d.latitude,
            "longitude": d.longitude,
        }
        for d in dests
    ]
    _, duplicates = cleaner.detect_duplicate_destinations(payload, similarity_threshold=0.82)
    return {"checked_destinations": len(payload), "duplicate_candidates": duplicates}


@router.get("/users")
def admin_list_users(_admin: UserProfile = Depends(require_admin), db: Session = Depends(get_db)):
    users = db.scalars(select(UserProfile).order_by(UserProfile.created_at.desc())).all()
    return [
        {
            "id": str(u.id),
            "email": u.email,
            "full_name": u.full_name,
            "role": u.role,
            "is_active": u.is_active,
            "created_at": u.created_at,
        }
        for u in users
    ]


@router.patch("/users/{user_id}")
def admin_update_user(
    user_id: uuid.UUID,
    payload: UserUpdateAdminIn,
    admin_user: UserProfile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    u = db.scalar(select(UserProfile).where(UserProfile.id == user_id))
    if not u:
        raise HTTPException(status_code=404, detail="User not found.")
    if u.id == admin_user.id and payload.role and payload.role != "admin":
        raise HTTPException(status_code=400, detail="Cannot demote your own admin role.")
    if payload.role is not None:
        u.role = payload.role
    if payload.is_active is not None:
        u.is_active = payload.is_active
    db.commit()
    return {"id": str(u.id), "role": u.role, "is_active": u.is_active}


@router.get("/reviews")
def admin_list_reviews(
    moderation_status: Optional[str] = Query(default=None),
    _admin: UserProfile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    stmt = select(Review).order_by(Review.created_at.desc())
    if moderation_status:
        stmt = stmt.where(Review.moderation_status == moderation_status)
    return db.scalars(stmt).all()


@router.patch("/reviews/{review_id}")
def admin_moderate_review(
    review_id: uuid.UUID,
    payload: ReviewModerateIn,
    admin_user: UserProfile = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rev = db.scalar(select(Review).where(Review.id == review_id))
    if not rev:
        raise HTTPException(status_code=404, detail="Review not found.")
    rev.moderation_status = payload.moderation_status
    rev.moderated_by = admin_user.id
    rev.moderated_at = datetime.now(timezone.utc)
    db.commit()
    return {"id": str(rev.id), "moderation_status": rev.moderation_status}


@router.get("/etl-logs")
def admin_etl_logs(_admin: UserProfile = Depends(require_admin), db: Session = Depends(get_db)):
    return db.scalars(select(DataIngestionLog).order_by(DataIngestionLog.started_at.desc()).limit(50)).all()


@router.post("/etl-run")
def admin_trigger_etl(_admin: UserProfile = Depends(require_admin)):
    """Trigger an incremental ETL pipeline refresh safely."""
    runner_path = Path(__file__).resolve().parents[4] / "data-engineering" / "scripts" / "run_pipeline.py"
    spec = importlib.util.spec_from_file_location("etl_runner_script", runner_path)
    mod = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(mod)
    return mod.run_pipeline()

