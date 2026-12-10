"""Routing, weather, and nearby local discovery endpoints."""

from __future__ import annotations

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.schemas.trips import RouteComputeIn, RouteComputeOut
from backend.app.services import catalog_service, geo_service


router = APIRouter(prefix="/api", tags=["Maps, Weather & Local Discovery"])


@router.post("/routes/compute", response_model=RouteComputeOut)
async def compute_routes(payload: RouteComputeIn, db: Session = Depends(get_db)):
    """Compute verified routes and distances across multiple waypoints."""
    return await geo_service.compute_route(payload, db=db)


@router.get("/weather/{destination_id}")
async def get_destination_weather(destination_id: str, db: Session = Depends(get_db)):
    """Retrieve live weather conditions and 5-day forecast for a destination."""
    dest = catalog_service.get_destination_detail(db, destination_id)
    if not dest:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Destination not found.")
    return await geo_service.fetch_destination_weather(dest.latitude, dest.longitude, dest.name)


@router.get("/local-discovery")
async def get_local_discovery(
    latitude: float = Query(..., ge=-90, le=90),
    longitude: float = Query(..., ge=-180, le=180),
    service_type: str = Query(
        default="hotels",
        pattern="^(hotels|homestays|restaurants|petrol_bunks|ev_charging|hospitals|pharmacies|atms)$",
    ),
    radius_meters: int = Query(default=5000, ge=500, le=50000),
    db: Session = Depends(get_db),
):
    """Discover nearby essential traveler services using verified DB/Places/OSM records."""
    return await geo_service.discover_nearby_services(
        db=db,
        latitude=latitude,
        longitude=longitude,
        service_type=service_type,
        radius_meters=radius_meters,
    )

