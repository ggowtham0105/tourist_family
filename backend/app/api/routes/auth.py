"""Authentication, profile management, and saved destinations endpoints."""

from __future__ import annotations

import uuid
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from backend.app.core.database import get_db
from backend.app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from backend.app.models.entities import Destination, SavedDestination, UserProfile
from backend.app.schemas.auth import (
    AuthTokenOut,
    SavedDestinationIn,
    SavedDestinationOut,
    UserLoginIn,
    UserProfileOut,
    UserProfileUpdateIn,
    UserRegisterIn,
)
from backend.app.services.catalog_service import destination_to_summary


router = APIRouter(prefix="/api", tags=["Auth & User"])


@router.post("/auth/register", response_model=AuthTokenOut, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegisterIn, db: Session = Depends(get_db)):
    """Register a new traveler account."""
    existing = db.scalar(select(UserProfile).where(UserProfile.email == payload.email.lower()))
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists.")

    user = UserProfile(
        email=payload.email.lower(),
        full_name=payload.full_name.strip(),
        role="traveler",
        preferred_language=payload.preferred_language,
        home_city=payload.home_city,
        password_hash=hash_password(payload.password),
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user.id, user.email, user.role)
    return AuthTokenOut(access_token=token, user=UserProfileOut.model_validate(user))


@router.post("/auth/login", response_model=AuthTokenOut)
def login(payload: UserLoginIn, db: Session = Depends(get_db)):
    """Authenticate an existing account and return a JWT token."""
    user = db.scalar(select(UserProfile).where(UserProfile.email == payload.email.lower()))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled.")

    token = create_access_token(user.id, user.email, user.role)
    return AuthTokenOut(access_token=token, user=UserProfileOut.model_validate(user))


@router.get("/auth/me", response_model=UserProfileOut)
def get_me(user: UserProfile = Depends(get_current_user)):
    """Return current authenticated user profile."""
    return UserProfileOut.model_validate(user)


@router.put("/auth/me", response_model=UserProfileOut)
def update_me(
    payload: UserProfileUpdateIn,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update authenticated user profile settings."""
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.preferred_language is not None:
        user.preferred_language = payload.preferred_language
    if payload.home_city is not None:
        user.home_city = payload.home_city
    db.commit()
    db.refresh(user)
    return UserProfileOut.model_validate(user)


@router.get("/saved-destinations", response_model=List[SavedDestinationOut])
def list_saved_destinations(
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List user's bookmarked and favorite destinations."""
    rows = db.scalars(
        select(SavedDestination)
        .where(SavedDestination.user_id == user.id)
        .order_by(SavedDestination.created_at.desc())
    ).all()
    dest_ids = [r.destination_id for r in rows]
    dest_map = {}
    if dest_ids:
        dests = db.scalars(
            select(Destination)
            .options(selectinload(Destination.state), selectinload(Destination.district), selectinload(Destination.city), selectinload(Destination.category))
            .where(Destination.id.in_(dest_ids))
        ).all()
        dest_map = {d.id: destination_to_summary(d) for d in dests}

    return [
        SavedDestinationOut(
            id=r.id,
            destination_id=r.destination_id,
            notes=r.notes,
            is_favorite=r.is_favorite,
            created_at=r.created_at,
            destination=dest_map.get(r.destination_id),
        )
        for r in rows
    ]


@router.post("/saved-destinations", response_model=SavedDestinationOut, status_code=status.HTTP_201_CREATED)
def save_destination(
    payload: SavedDestinationIn,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Bookmark or toggle favorite status for a destination."""
    dest = db.scalar(
        select(Destination)
        .options(selectinload(Destination.state), selectinload(Destination.district), selectinload(Destination.city), selectinload(Destination.category))
        .where(Destination.id == payload.destination_id)
    )
    if not dest:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Destination not found.")

    saved = db.scalar(
        select(SavedDestination).where(
            SavedDestination.user_id == user.id,
            SavedDestination.destination_id == payload.destination_id,
        )
    )
    if saved is None:
        saved = SavedDestination(
            user_id=user.id,
            destination_id=payload.destination_id,
            notes=payload.notes,
            is_favorite=payload.is_favorite,
        )
        db.add(saved)
    else:
        saved.notes = payload.notes
        saved.is_favorite = payload.is_favorite
    db.commit()
    db.refresh(saved)
    return SavedDestinationOut(
        id=saved.id,
        destination_id=saved.destination_id,
        notes=saved.notes,
        is_favorite=saved.is_favorite,
        created_at=saved.created_at,
        destination=destination_to_summary(dest),
    )


@router.delete("/saved-destinations/{destination_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_saved_destination(
    destination_id: uuid.UUID,
    user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Remove a saved destination from the authenticated user's bookmarks."""
    saved = db.scalar(
        select(SavedDestination).where(
            SavedDestination.user_id == user.id,
            SavedDestination.destination_id == destination_id,
        )
    )
    if not saved:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saved destination not found.")
    db.delete(saved)
    db.commit()

