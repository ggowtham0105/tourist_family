# YatraVerse AI — Database Architecture & Migration Guide

## Overview
YatraVerse AI migrates Namma TN Guide's 3-table schema (`districts`, `places`, `guides`) to a normalized **20-table India-wide spatial schema** built for **Supabase PostgreSQL 15+ with PostGIS** (and compatible with SQLite in local/test environments via SQLAlchemy).

## Hierarchy
`India` → `states` (28 States + 8 UTs) → `districts` → `cities` → `destinations` → `attractions` + `attraction_images`

## Table Inventory (20 Tables)

| # | Table | Purpose | Geographic / Provenance Columns |
|---|-------|---------|----------------------------------|
| 1 | `states` | All 28 Indian states & 8 union territories | `geom` (PostGIS Point), `best_season_source`, `verification_status` |
| 2 | `districts` | Districts per state/UT (preserves all 38 TN districts) | `geom`, `aliases` JSONB, `verification_status` |
| 3 | `cities` | Cities & transport hubs linked to state/district | `geom`, `is_major_hub`, `verification_status` |
| 4 | `destinations` | Curated travel destinations with activities, tags, season | `geom`, `source_id`, `last_verified_at`, `verification_status` |
| 5 | `attractions` | Specific monuments, temples, waterfalls, museums inside destinations | `geom`, nullable `visiting_hours`/`entry_fee_info`, `verification_status` |
| 6 | `attraction_images` | Verified, attributed images (photographer, license, source) | `license_name`, `source_name`, `verification_status` |
| 7 | `destination_categories` | Normalized travel categories (Temples, Beaches, Hill Stations, etc.) | `slug`, `display_order` |
| 8 | `travel_routes` | Cached verified route geometries, distances & durations | `route_provider`, `is_verified_route`, `computed_at` |
| 9 | `hotels` | Hotels & homestays with explicit estimate disclaimer | `geom`, `price_is_estimate`, `last_updated_at`, `source_id` |
| 10 | `restaurants` | Dining & local food venues | `geom`, `price_is_estimate`, `last_updated_at`, `source_id` |
| 11 | `users_profiles` | User profile & RBAC roles (`traveler`, `editor`, `admin`) | Linked to Supabase `auth.users(id)` |
| 12 | `travel_plans` | Saved & AI-generated multi-day itineraries + share slugs | `ai_provider`, `estimated_budget_json`, `is_public` |
| 13 | `itinerary_days` | Day-by-day themes & totals for a travel plan | `day_number`, `estimated_day_cost_inr` |
| 14 | `itinerary_stops` | Morning/Afternoon/Evening stops with verified coordinate flags | `is_verified_coords`, `time_slot`, `stop_order` |
| 15 | `expenses` | Estimated & actual trip expenses across 7 categories | Deterministic `NUMERIC(12,2)` INR values |
| 16 | `trip_members` | Companions for group expense splitting | `share_weight`, `role` |
| 17 | `reviews` | User destination/attraction reviews with moderation workflow | `moderation_status`, `moderated_by` |
| 18 | `saved_destinations` | User bookmarks & favourites | Unique `(user_id, destination_id)` |
| 19 | `data_sources` | Registry of official portals, APIs, and datasets | `source_type`, `license_info`, `attribution_text` |
| 20 | `data_ingestion_logs` | ETL stage counters, duplicate metrics & error telemetry | `records_extracted`, `records_validated`, `records_duplicates`, `records_loaded` |

## Security & RLS Rules
1. All 20 tables have **Row Level Security (RLS)** enabled in `002_indexes_triggers_rls.sql`.
2. Catalog tables allow public `SELECT` only for non-archived (`verified`) rows.
3. User tables (`travel_plans`, `expenses`, `saved_destinations`, `trip_members`) enforce `auth.uid() = user_id`.
4. Admin mutations and `data_ingestion_logs` require `public.is_admin_user()`.
5. Never expose `SUPABASE_SERVICE_ROLE_KEY` in client code.

## Running Migrations on Supabase
Execute in order via Supabase SQL Editor or `psql $DATABASE_URL`:
1. `database/migrations/001_initial_yatraverse_schema.sql`
2. `database/migrations/002_indexes_triggers_rls.sql`
3. `database/migrations/003_migrate_legacy_namma_tn.sql`

