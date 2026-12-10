"""Maps routing, live weather forecasts, and local discovery with truthful provenance."""

from __future__ import annotations

import logging
import math
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.core.config import get_settings
from backend.app.models.entities import Hotel, Restaurant, TravelRoute
from backend.app.schemas.trips import RouteComputeIn, RouteComputeOut, RouteSegmentOut, WaypointIn


logger = logging.getLogger("yatraverse")

GOOGLE_MODE_MAP = {
    "car": "DRIVE",
    "bike": "TWO_WHEELER",
    "bus": "TRANSIT",
    "train": "TRANSIT",
    "flight": None,
    "public_transport": "TRANSIT",
}

OSM_AMENITY_FILTERS = {
    "hotels": '["tourism"~"hotel|guest_house|resort"]',
    "homestays": '["tourism"~"guest_house|hostel|chalet"]',
    "restaurants": '["amenity"~"restaurant|cafe"]',
    "petrol_bunks": '["amenity"="fuel"]',
    "ev_charging": '["amenity"="charging_station"]',
    "hospitals": '["amenity"="hospital"]',
    "pharmacies": '["amenity"="pharmacy"]',
    "atms": '["amenity"="atm"]',
}

GOOGLE_PLACES_TYPE_MAP = {
    "hotels": ["lodging", "hotel"],
    "homestays": ["bed_and_breakfast", "guest_house"],
    "restaurants": ["restaurant"],
    "petrol_bunks": ["gas_station"],
    "ev_charging": ["electric_vehicle_charging_station"],
    "hospitals": ["hospital"],
    "pharmacies": ["pharmacy"],
    "atms": ["atm"],
}


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Compute exact WGS84 great-circle distance in kilometers."""
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    )
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _nearest_neighbor_order(waypoints: List[WaypointIn]) -> List[int]:
    """Optimize intermediate waypoint ordering starting at index 0."""
    n = len(waypoints)
    if n <= 2:
        return list(range(n))
    visited = [0]
    remaining = set(range(1, n))
    while remaining:
        last = waypoints[visited[-1]]
        nxt = min(remaining, key=lambda idx: haversine_km(last.latitude, last.longitude, waypoints[idx].latitude, waypoints[idx].longitude))
        visited.append(nxt)
        remaining.remove(nxt)
    return visited


async def compute_route(payload: RouteComputeIn, db: Optional[Session] = None) -> RouteComputeOut:
    """Compute route via Google Maps Routes API v2 when configured; otherwise honest geodesic reference."""
    settings = get_settings()
    order = _nearest_neighbor_order(payload.waypoints) if payload.optimize_waypoints else list(range(len(payload.waypoints)))
    ordered_wps = [payload.waypoints[i] for i in order]

    google_mode = GOOGLE_MODE_MAP.get(payload.transport_mode)
    if settings.google_maps_api_key and google_mode:
        try:
            res = await _call_google_routes_api(ordered_wps, google_mode, settings.google_maps_api_key)
            if db is not None:
                db.add(TravelRoute(
                    origin_label=ordered_wps[0].name,
                    target_label=ordered_wps[-1].name,
                    transport_mode=payload.transport_mode,
                    distance_km=res.total_distance_km,
                    duration_minutes=res.total_duration_minutes,
                    polyline_encoded=res.encoded_polyline,
                    route_provider="google_routes_api_v2",
                    is_verified_route=True,
                    raw_metadata={"waypoints": [w.model_dump() for w in ordered_wps]},
                ))
                db.commit()
            return res
        except Exception as exc:
            logger.warning('"Google Routes API failed: %s"', exc)

    # No fake road driving durations when route API is unavailable or mode is flight!
    segments: List[RouteSegmentOut] = []
    total_geodesic = 0.0
    for idx in range(len(ordered_wps) - 1):
        a, b = ordered_wps[idx], ordered_wps[idx + 1]
        km = round(haversine_km(a.latitude, a.longitude, b.latitude, b.longitude), 2)
        total_geodesic += km
        segments.append(RouteSegmentOut(
            origin_name=a.name,
            target_name=b.name,
            distance_km=km,
            duration_minutes=None,
            distance_type="geodesic_reference",
            is_verified_road_route=False,
        ))

    notice = (
        "Air corridor great-circle distance shown; check airline schedules for flight durations."
        if payload.transport_mode == "flight"
        else "Google Maps Routes API key is not configured. Showing straight-line geodesic reference distances only (no fabricated road durations). Configure GOOGLE_MAPS_API_KEY in .env for live road routes and traffic times."
    )
    return RouteComputeOut(
        transport_mode=payload.transport_mode,
        route_provider="unconfigured_geodesic_reference",
        is_verified_road_route=False,
        total_distance_km=round(total_geodesic, 2),
        total_duration_minutes=None,
        encoded_polyline=None,
        optimized_order=order,
        segments=segments,
        notice=notice,
    )


async def _call_google_routes_api(waypoints: List[WaypointIn], travel_mode: str, api_key: str) -> RouteComputeOut:
    """Invoke Google Maps Routes API v2 computeRoutes and validate response."""
    origin = waypoints[0]
    destination = waypoints[-1]
    intermediates = [
        {"location": {"latLng": {"latitude": w.latitude, "longitude": w.longitude}}}
        for w in waypoints[1:-1]
    ]
    body: Dict[str, Any] = {
        "origin": {"location": {"latLng": {"latitude": origin.latitude, "longitude": origin.longitude}}},
        "destination": {"location": {"latLng": {"latitude": destination.latitude, "longitude": destination.longitude}}},
        "travelMode": travel_mode,
        "units": "METRIC",
    }
    if intermediates:
        body["intermediates"] = intermediates

    headers = {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": api_key,
        "X-Goog-FieldMask": "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.legs.distanceMeters,routes.legs.duration",
    }
    async with httpx.AsyncClient(timeout=12.0) as client:
        resp = await client.post("https://routes.googleapis.com/directions/v2:computeRoutes", json=body, headers=headers)
        resp.raise_for_status()
        data = resp.json()

    routes = data.get("routes") or []
    if not routes:
        raise ValueError("Google Routes API returned no routes for these waypoints.")

    route = routes[0]
    legs = route.get("legs") or []
    segments: List[RouteSegmentOut] = []
    for i, leg in enumerate(legs):
        dist_m = float(leg.get("distanceMeters") or 0)
        dur_str = str(leg.get("duration") or "0s").rstrip("s")
        dur_min = max(1, round(float(dur_str) / 60)) if dur_str else None
        a_name = waypoints[i].name if i < len(waypoints) else "Origin"
        b_name = waypoints[i + 1].name if (i + 1) < len(waypoints) else "Destination"
        segments.append(RouteSegmentOut(
            origin_name=a_name,
            target_name=b_name,
            distance_km=round(dist_m / 1000.0, 2),
            duration_minutes=dur_min,
            distance_type="road_route",
            is_verified_road_route=True,
        ))

    total_m = float(route.get("distanceMeters") or 0)
    total_dur_s = str(route.get("duration") or "0s").rstrip("s")
    total_min = max(1, round(float(total_dur_s) / 60)) if total_dur_s else None

    return RouteComputeOut(
        transport_mode=travel_mode.lower(),
        route_provider="google_routes_api_v2",
        is_verified_road_route=True,
        total_distance_km=round(total_m / 1000.0, 2),
        total_duration_minutes=total_min,
        encoded_polyline=(route.get("polyline") or {}).get("encodedPolyline"),
        optimized_order=list(range(len(waypoints))),
        segments=segments,
        notice=None,
    )


async def fetch_destination_weather(latitude: Optional[float], longitude: Optional[float], label: str) -> Dict[str, Any]:
    """Fetch real weather forecast from Open-Meteo API with graceful fallback when offline."""
    if latitude is None or longitude is None:
        return {
            "weather_available": False,
            "destination": label,
            "provider": "open-meteo",
            "message": "Coordinates are unavailable for weather lookup.",
            "forecast": [],
        }
    url = (
        f"https://api.open-meteo.com/v1/forecast"
        f"?latitude={latitude}&longitude={longitude}"
        f"&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m"
        f"&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max"
        f"&timezone=Asia%2FKolkata&forecast_days=5"
    )
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            raw = resp.json()
        cur = raw.get("current") or {}
        daily = raw.get("daily") or {}
        dates = daily.get("time") or []
        max_t = daily.get("temperature_2m_max") or []
        min_t = daily.get("temperature_2m_min") or []
        precip = daily.get("precipitation_probability_max") or []

        forecast = []
        for i, dt in enumerate(dates):
            forecast.append({
                "date": dt,
                "temp_max_c": max_t[i] if i < len(max_t) else None,
                "temp_min_c": min_t[i] if i < len(min_t) else None,
                "rain_probability_pct": precip[i] if i < len(precip) else None,
            })

        return {
            "weather_available": True,
            "destination": label,
            "provider": "Open-Meteo (Asia/Kolkata)",
            "retrieved_at": datetime.now(timezone.utc).isoformat(),
            "current": {
                "temperature_c": cur.get("temperature_2m"),
                "humidity_pct": cur.get("relative_humidity_2m"),
                "wind_speed_kmh": cur.get("wind_speed_10m"),
                "weather_code": cur.get("weather_code"),
            },
            "forecast": forecast,
        }
    except Exception as exc:
        logger.warning('"Weather lookup failed for %s: %s"', label, exc)
        return {
            "weather_available": False,
            "destination": label,
            "provider": "open-meteo",
            "message": "Live weather service unreachable right now; please check IMD or local forecasts before departure.",
            "forecast": [],
        }


async def discover_nearby_services(
    db: Session,
    latitude: float,
    longitude: float,
    service_type: str,
    radius_meters: int = 5000,
) -> Dict[str, Any]:
    """Discover real nearby services using Google Places API (if configured), DB records, or OSM Overpass."""
    settings = get_settings()
    items: List[Dict[str, Any]] = []
    provider = "database_and_osm"
    notice: Optional[str] = None

    # 1. Include verified local database hotels/restaurants within radius
    if service_type in {"hotels", "homestays"}:
        rows = db.scalars(select(Hotel)).all()
        for h in rows:
            if h.latitude is not None and h.longitude is not None:
                dist_km = haversine_km(latitude, longitude, h.latitude, h.longitude)
                if dist_km * 1000 <= radius_meters:
                    items.append({
                        "name": h.name,
                        "service_type": h.accommodation_type,
                        "address": h.address,
                        "latitude": h.latitude,
                        "longitude": h.longitude,
                        "distance_km": round(dist_km, 2),
                        "estimated_price_inr": float(h.estimated_price_inr) if h.estimated_price_inr else None,
                        "price_is_estimate": h.price_is_estimate,
                        "rating": float(h.rating) if h.rating else None,
                        "last_updated_at": h.last_updated_at.isoformat() if h.last_updated_at else h.updated_at.isoformat(),
                        "source": "YatraVerse Database",
                    })
    elif service_type == "restaurants":
        rows = db.scalars(select(Restaurant)).all()
        for r in rows:
            if r.latitude is not None and r.longitude is not None:
                dist_km = haversine_km(latitude, longitude, r.latitude, r.longitude)
                if dist_km * 1000 <= radius_meters:
                    items.append({
                        "name": r.name,
                        "service_type": r.cuisine or "restaurant",
                        "address": r.address,
                        "latitude": r.latitude,
                        "longitude": r.longitude,
                        "distance_km": round(dist_km, 2),
                        "estimated_price_inr": float(r.estimated_avg_cost_inr) if r.estimated_avg_cost_inr else None,
                        "price_is_estimate": r.price_is_estimate,
                        "rating": float(r.rating) if r.rating else None,
                        "last_updated_at": r.last_updated_at.isoformat() if r.last_updated_at else r.updated_at.isoformat(),
                        "source": "YatraVerse Database",
                    })

    # 2. Query Google Places API if key is configured
    if settings.google_maps_api_key and service_type in GOOGLE_PLACES_TYPE_MAP:
        try:
            places_items = await _query_google_places(
                latitude, longitude, GOOGLE_PLACES_TYPE_MAP[service_type], radius_meters, settings.google_maps_api_key
            )
            items.extend(places_items)
            provider = "google_places_api_v1"
        except Exception as exc:
            logger.warning('"Google Places API lookup failed: %s"', exc)
            notice = "Google Places API call failed; falling back to OpenStreetMap records."

    # 3. Query OpenStreetMap Overpass API if no Google Places results yet
    if not items and service_type in OSM_AMENITY_FILTERS:
        try:
            osm_items = await _query_overpass_osm(latitude, longitude, service_type, radius_meters)
            items.extend(osm_items)
            provider = "openstreetmap_overpass"
        except Exception as exc:
            logger.warning('"OSM Overpass lookup failed: %s"', exc)
            notice = "Live nearby-service provider unavailable right now. Configure GOOGLE_MAPS_API_KEY or retry later."

    items.sort(key=lambda x: x.get("distance_km") if x.get("distance_km") is not None else 9999)
    return {
        "service_type": service_type,
        "provider": provider,
        "center": {"latitude": latitude, "longitude": longitude},
        "radius_meters": radius_meters,
        "count": len(items),
        "price_disclaimer": "Prices shown (where available) are estimates only; verify directly with the establishment.",
        "notice": notice,
        "items": items[:25],
    }


async def _query_google_places(
    lat: float, lng: float, included_types: List[str], radius_m: int, api_key: str
) -> List[Dict[str, Any]]:
    body = {
        "includedTypes": included_types,
        "maxResultCount": 15,
        "locationRestriction": {
            "circle": {"center": {"latitude": lat, "longitude": lng}, "radius": float(min(radius_m, 50000))}
        },
    }
    headers = {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": api_key,
        "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.priceLevel",
    }
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post("https://places.googleapis.com/v1/places:searchNearby", json=body, headers=headers)
        resp.raise_for_status()
        data = resp.json()

    now_iso = datetime.now(timezone.utc).isoformat()
    results = []
    for p in data.get("places") or []:
        loc = p.get("location") or {}
        plat, plng = loc.get("latitude"), loc.get("longitude")
        dist = round(haversine_km(lat, lng, plat, plng), 2) if (plat is not None and plng is not None) else None
        results.append({
            "name": (p.get("displayName") or {}).get("text") or "Unnamed Place",
            "service_type": included_types[0],
            "address": p.get("formattedAddress"),
            "latitude": plat,
            "longitude": plng,
            "distance_km": dist,
            "estimated_price_inr": None,
            "price_is_estimate": True,
            "rating": p.get("rating"),
            "last_updated_at": now_iso,
            "source": "Google Places API",
        })
    return results


async def _query_overpass_osm(lat: float, lng: float, service_type: str, radius_m: int) -> List[Dict[str, Any]]:
    osm_filter = OSM_AMENITY_FILTERS[service_type]
    query = f'[out:json][timeout:10];node{osm_filter}(around:{min(radius_m, 15000)},{lat},{lng});out body 20;'
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post("https://overpass-api.de/api/interpreter", data={"data": query})
        resp.raise_for_status()
        data = resp.json()

    now_iso = datetime.now(timezone.utc).isoformat()
    results = []
    for el in data.get("elements") or []:
        tags = el.get("tags") or {}
        name = tags.get("name") or tags.get("brand") or tags.get("operator")
        if not name:
            continue
        plat, plng = el.get("lat"), el.get("lon")
        dist = round(haversine_km(lat, lng, plat, plng), 2) if (plat is not None and plng is not None) else None
        addr_parts = [tags.get("addr:street"), tags.get("addr:city")]
        results.append({
            "name": name,
            "service_type": service_type,
            "address": ", ".join([p for p in addr_parts if p]) or None,
            "latitude": plat,
            "longitude": plng,
            "distance_km": dist,
            "estimated_price_inr": None,
            "price_is_estimate": True,
            "rating": None,
            "last_updated_at": now_iso,
            "source": "OpenStreetMap Overpass API",
        })
    return results

