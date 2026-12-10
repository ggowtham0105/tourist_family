# YatraVerse AI — REST API Reference

Interactive OpenAPI / Swagger UI is served automatically by FastAPI at `/api/docs` (ReDoc at `/api/redoc`).

## System
- `GET /api/health` — Live database connectivity and configured external service flags (`supabase_configured`, `crewai_cloud_configured`, `google_maps_configured`, `openai_configured`).

## Geographic Catalog & Discovery
- `GET /api/states` — List all 28 Indian states & 8 union territories (`territory_type`, `region`, `q`).
- `GET /api/states/{state_id}` — State introduction, cities, cultural highlights, local food, best season with source/qualification, districts, destinations, and attractions.
- `GET /api/districts/{state_id}` — List districts in a state (`q` supports English, local scripts like Tamil, and colloquial aliases).
- `GET /api/categories` — List all 8 destination categories with destination counts.
- `GET /api/destinations` — Filter destinations (`state`, `district`, `city`, `category`, `budget_tier`, `season`, `q`, `featured`, `trending`, `sort_by`, `limit`, `offset`).
- `GET /api/destinations/{destination_id}` — Full destination record, verified attractions, nearby destinations, approved reviews, and data provenance.
- `GET /api/attractions/{attraction_id}` — Attraction details with nullable unverified hours/fees and source info.
- `POST /api/destinations/{destination_id}/reviews` *(Auth)* — Submit review into moderation queue.

## Trip Planning & CrewAI Orchestration
- `POST /api/trips/generate` — Run selective 7-agent workflow (`async_mode: true` returns job ID for `/api/trips/jobs/{job_id}`).
- `GET /api/trips/jobs/{job_id}` — Poll async generation progress.
- `GET /api/trips` *(Auth)* — List user's saved, upcoming, and completed trips.
- `GET /api/trips/{trip_id}` — Fetch trip by UUID or `share_slug` (enforces `is_public` or owner/admin authorization).
- `PUT /api/trips/{trip_id}` — Edit title, dates, public share status, or day stops.
- `POST /api/trips/{trip_id}/days/{day_number}/regenerate` — Refresh a single day using unused verified DB attractions.
- `DELETE /api/trips/{trip_id}` *(Auth)* — Delete owned trip.

## Maps, Routing, Weather & Local Discovery
- `POST /api/routes/compute` — Uses Google Maps Routes API v2 when `GOOGLE_MAPS_API_KEY` is configured; otherwise returns honest great-circle geodesic reference distances with `is_verified_road_route: false`.
- `GET /api/weather/{destination_id}` — Live 5-day weather outlook via Open-Meteo (`weather_available: false` on network failure).
- `GET /api/local-discovery` — Nearby `hotels`, `homestays`, `restaurants`, `petrol_bunks`, `ev_charging`, `hospitals`, `pharmacies`, `atms` via DB, Google Places API, or OpenStreetMap Overpass.

## Budget Manager & Group Splitting
- `POST /api/budget/calculate` — Deterministic `Decimal` cost breakdown across all 7 categories + per-person INR estimate.
- `GET/POST/DELETE /api/trips/{trip_id}/expenses` — Expense ledger CRUD.
- `GET/POST /api/trips/{trip_id}/members` — Group companion weights.
- `GET /api/trips/{trip_id}/budget-summary` — Estimated vs actual comparison and deterministic group split settlement.

## AI Travel Assistant
- `POST /api/assistant/chat` — Conversational assistant supporting `en` and `ta`, grounded in live DB records and deterministic calculations.

## Authentication & User Dashboard
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PUT /api/auth/me`
- `GET/POST/DELETE /api/saved-destinations`

## Admin Dashboard (`role === 'admin'` required)
- `GET /api/admin/analytics`
- `POST/PUT /api/admin/states`, `POST/DELETE /api/admin/districts`
- `GET/POST/PUT/DELETE /api/admin/destinations`, `PATCH /api/admin/destinations/{id}/verify`
- `POST /api/admin/attractions`, `PATCH /api/admin/attractions/{id}/verify`
- `POST/DELETE /api/admin/images`, `GET/POST /api/admin/sources`
- `GET /api/admin/duplicates`, `GET/PATCH /api/admin/users`, `GET/PATCH /api/admin/reviews`
- `GET /api/admin/etl-logs`, `POST /api/admin/etl-run`

