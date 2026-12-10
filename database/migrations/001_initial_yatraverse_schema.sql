-- ==============================================================================
-- YatraVerse AI — Migration 001: Core India-Wide Spatial & Tourism Schema
-- Non-destructive migration preserving any existing legacy tables (places/guides).
-- Target: Supabase PostgreSQL 15+ with PostGIS & pgcrypto extensions.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

-- Generic updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 19. data_sources (referenced by catalog tables for full data provenance)
CREATE TABLE IF NOT EXISTS public.data_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  source_type TEXT NOT NULL CHECK (source_type IN ('govt_portal', 'state_tourism', 'open_dataset', 'licensed_api', 'admin_verified')),
  base_url TEXT,
  license_info TEXT,
  attribution_text TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_checked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1. states (All 28 Indian States + 8 Union Territories)
CREATE TABLE IF NOT EXISTS public.states (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(10) NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  local_name TEXT,
  territory_type TEXT NOT NULL CHECK (territory_type IN ('state', 'union_territory')),
  region TEXT NOT NULL CHECK (region IN ('North', 'South', 'East', 'West', 'Central', 'Northeast', 'Islands')),
  capital TEXT NOT NULL,
  tagline TEXT,
  introduction TEXT NOT NULL,
  popular_cities JSONB NOT NULL DEFAULT '[]'::jsonb,
  cultural_highlights JSONB NOT NULL DEFAULT '[]'::jsonb,
  local_food JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommended_duration_days INTEGER CHECK (recommended_duration_days >= 1 AND recommended_duration_days <= 30),
  best_visiting_season TEXT,
  best_season_source TEXT,
  best_season_qualification TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  geom GEOGRAPHY(Point, 4326),
  hero_image_url TEXT,
  image_attribution TEXT,
  verification_status TEXT NOT NULL DEFAULT 'verified' CHECK (verification_status IN ('verified', 'pending_review', 'unverified', 'archived')),
  source_id UUID REFERENCES public.data_sources(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. districts (Non-destructive enhancement if legacy districts table already exists)
CREATE TABLE IF NOT EXISTS public.districts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  state_id UUID REFERENCES public.states(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  local_name TEXT,
  tagline TEXT,
  aliases JSONB NOT NULL DEFAULT '[]'::jsonb,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  geom GEOGRAPHY(Point, 4326),
  hero_image_url TEXT,
  image_attribution TEXT,
  verification_status TEXT NOT NULL DEFAULT 'verified' CHECK (verification_status IN ('verified', 'pending_review', 'unverified', 'archived')),
  source_id UUID REFERENCES public.data_sources(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure legacy districts table columns exist if migrating in-place
ALTER TABLE public.districts ADD COLUMN IF NOT EXISTS state_id UUID REFERENCES public.states(id) ON DELETE CASCADE;
ALTER TABLE public.districts ADD COLUMN IF NOT EXISTS slug TEXT;
ALTER TABLE public.districts ADD COLUMN IF NOT EXISTS local_name TEXT;
ALTER TABLE public.districts ADD COLUMN IF NOT EXISTS aliases JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.districts ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE public.districts ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
ALTER TABLE public.districts ADD COLUMN IF NOT EXISTS geom GEOGRAPHY(Point, 4326);
ALTER TABLE public.districts ADD COLUMN IF NOT EXISTS hero_image_url TEXT;
ALTER TABLE public.districts ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'verified';
ALTER TABLE public.districts ADD COLUMN IF NOT EXISTS source_id UUID REFERENCES public.data_sources(id) ON DELETE SET NULL;
ALTER TABLE public.districts ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.districts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- 3. cities
CREATE TABLE IF NOT EXISTS public.cities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  state_id UUID NOT NULL REFERENCES public.states(id) ON DELETE CASCADE,
  district_id UUID REFERENCES public.districts(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  is_major_hub BOOLEAN NOT NULL DEFAULT FALSE,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  geom GEOGRAPHY(Point, 4326),
  verification_status TEXT NOT NULL DEFAULT 'verified' CHECK (verification_status IN ('verified', 'pending_review', 'unverified', 'archived')),
  source_id UUID REFERENCES public.data_sources(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. destination_categories
CREATE TABLE IF NOT EXISTS public.destination_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  icon_name TEXT,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. destinations
CREATE TABLE IF NOT EXISTS public.destinations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  state_id UUID NOT NULL REFERENCES public.states(id) ON DELETE CASCADE,
  district_id UUID REFERENCES public.districts(id) ON DELETE SET NULL,
  city_id UUID REFERENCES public.cities(id) ON DELETE SET NULL,
  category_id UUID REFERENCES public.destination_categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  local_name TEXT,
  summary TEXT NOT NULL,
  description TEXT NOT NULL,
  address TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  geom GEOGRAPHY(Point, 4326),
  estimated_visit_duration_minutes INTEGER CHECK (estimated_visit_duration_minutes > 0),
  recommended_duration_text TEXT,
  best_visiting_season TEXT,
  best_season_source TEXT,
  budget_tier TEXT NOT NULL DEFAULT 'moderate' CHECK (budget_tier IN ('budget', 'moderate', 'luxury')),
  activities JSONB NOT NULL DEFAULT '[]'::jsonb,
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  visiting_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  hero_image_url TEXT,
  image_attribution TEXT,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_trending BOOLEAN NOT NULL DEFAULT FALSE,
  popularity_score INTEGER NOT NULL DEFAULT 0,
  verification_status TEXT NOT NULL DEFAULT 'verified' CHECK (verification_status IN ('verified', 'pending_review', 'unverified', 'archived')),
  source_id UUID REFERENCES public.data_sources(id) ON DELETE SET NULL,
  last_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. attractions
CREATE TABLE IF NOT EXISTS public.attractions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  destination_id UUID NOT NULL REFERENCES public.destinations(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.destination_categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  local_name TEXT,
  description TEXT NOT NULL,
  address TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  geom GEOGRAPHY(Point, 4326),
  estimated_visit_minutes INTEGER CHECK (estimated_visit_minutes > 0),
  visiting_hours TEXT,
  entry_fee_info TEXT,
  tips TEXT,
  verification_status TEXT NOT NULL DEFAULT 'verified' CHECK (verification_status IN ('verified', 'pending_review', 'unverified', 'archived')),
  source_id UUID REFERENCES public.data_sources(id) ON DELETE SET NULL,
  last_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. attraction_images
CREATE TABLE IF NOT EXISTS public.attraction_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attraction_id UUID REFERENCES public.attractions(id) ON DELETE CASCADE,
  destination_id UUID REFERENCES public.destinations(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  thumbnail_url TEXT,
  caption TEXT,
  photographer TEXT,
  photographer_url TEXT,
  license_name TEXT,
  source_name TEXT,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  verification_status TEXT NOT NULL DEFAULT 'verified' CHECK (verification_status IN ('verified', 'pending_review', 'unverified', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (attraction_id IS NOT NULL OR destination_id IS NOT NULL)
);

-- 8. travel_routes
CREATE TABLE IF NOT EXISTS public.travel_routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  origin_destination_id UUID REFERENCES public.destinations(id) ON DELETE SET NULL,
  target_destination_id UUID REFERENCES public.destinations(id) ON DELETE SET NULL,
  origin_label TEXT NOT NULL,
  target_label TEXT NOT NULL,
  transport_mode TEXT NOT NULL CHECK (transport_mode IN ('bike', 'car', 'bus', 'train', 'flight', 'public_transport', 'walking')),
  distance_km DOUBLE PRECISION CHECK (distance_km >= 0),
  duration_minutes INTEGER CHECK (duration_minutes >= 0),
  polyline_encoded TEXT,
  route_provider TEXT NOT NULL,
  is_verified_route BOOLEAN NOT NULL DEFAULT FALSE,
  raw_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. hotels
CREATE TABLE IF NOT EXISTS public.hotels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  destination_id UUID REFERENCES public.destinations(id) ON DELETE CASCADE,
  city_id UUID REFERENCES public.cities(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  accommodation_type TEXT NOT NULL DEFAULT 'hotel' CHECK (accommodation_type IN ('hotel', 'homestay', 'resort', 'hostel', 'guesthouse')),
  address TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  geom GEOGRAPHY(Point, 4326),
  price_tier TEXT CHECK (price_tier IN ('budget', 'moderate', 'luxury')),
  estimated_price_inr NUMERIC(10, 2),
  price_is_estimate BOOLEAN NOT NULL DEFAULT TRUE,
  rating NUMERIC(3, 2),
  external_place_id TEXT,
  source_id UUID REFERENCES public.data_sources(id) ON DELETE SET NULL,
  last_updated_at TIMESTAMPTZ,
  verification_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (verification_status IN ('verified', 'pending_review', 'unverified', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. restaurants
CREATE TABLE IF NOT EXISTS public.restaurants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  destination_id UUID REFERENCES public.destinations(id) ON DELETE CASCADE,
  city_id UUID REFERENCES public.cities(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  cuisine TEXT,
  address TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  geom GEOGRAPHY(Point, 4326),
  price_tier TEXT CHECK (price_tier IN ('budget', 'moderate', 'luxury')),
  estimated_avg_cost_inr NUMERIC(10, 2),
  price_is_estimate BOOLEAN NOT NULL DEFAULT TRUE,
  rating NUMERIC(3, 2),
  external_place_id TEXT,
  source_id UUID REFERENCES public.data_sources(id) ON DELETE SET NULL,
  last_updated_at TIMESTAMPTZ,
  verification_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (verification_status IN ('verified', 'pending_review', 'unverified', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. users_profiles
CREATE TABLE IF NOT EXISTS public.users_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'traveler' CHECK (role IN ('traveler', 'editor', 'admin')),
  preferred_language TEXT NOT NULL DEFAULT 'en',
  home_city TEXT,
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. travel_plans
CREATE TABLE IF NOT EXISTS public.travel_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users_profiles(id) ON DELETE SET NULL,
  share_slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  starting_location TEXT NOT NULL,
  destination_id UUID REFERENCES public.destinations(id) ON DELETE SET NULL,
  state_id UUID REFERENCES public.states(id) ON DELETE SET NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  duration_days INTEGER NOT NULL CHECK (duration_days >= 1 AND duration_days <= 30),
  adults INTEGER NOT NULL DEFAULT 2 CHECK (adults >= 1),
  children INTEGER NOT NULL DEFAULT 0 CHECK (children >= 0),
  total_budget_inr NUMERIC(12, 2),
  budget_tier TEXT NOT NULL DEFAULT 'moderate' CHECK (budget_tier IN ('budget', 'moderate', 'luxury')),
  transport_mode TEXT NOT NULL CHECK (transport_mode IN ('bike', 'car', 'bus', 'train', 'flight', 'public_transport')),
  accommodation_preference TEXT,
  interests JSONB NOT NULL DEFAULT '[]'::jsonb,
  preferred_language TEXT NOT NULL DEFAULT 'en',
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('draft', 'generating', 'planned', 'upcoming', 'completed', 'cancelled', 'needs_review')),
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  ai_provider TEXT,
  why_this_route TEXT,
  warnings JSONB NOT NULL DEFAULT '[]'::jsonb,
  schedule_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  estimated_budget_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  verification_status TEXT NOT NULL DEFAULT 'verified' CHECK (verification_status IN ('verified', 'needs_review', 'unverified')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_date >= start_date)
);

-- 13. itinerary_days
CREATE TABLE IF NOT EXISTS public.itinerary_days (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  travel_plan_id UUID NOT NULL REFERENCES public.travel_plans(id) ON DELETE CASCADE,
  day_number INTEGER NOT NULL CHECK (day_number >= 1),
  trip_date DATE,
  theme TEXT,
  notes TEXT,
  estimated_day_cost_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (travel_plan_id, day_number)
);

-- 14. itinerary_stops
CREATE TABLE IF NOT EXISTS public.itinerary_stops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  itinerary_day_id UUID NOT NULL REFERENCES public.itinerary_days(id) ON DELETE CASCADE,
  attraction_id UUID REFERENCES public.attractions(id) ON DELETE SET NULL,
  destination_id UUID REFERENCES public.destinations(id) ON DELETE SET NULL,
  stop_order INTEGER NOT NULL CHECK (stop_order >= 1),
  time_slot TEXT NOT NULL CHECK (time_slot IN ('morning', 'afternoon', 'evening')),
  title TEXT NOT NULL,
  category TEXT,
  description TEXT,
  duration_minutes INTEGER CHECK (duration_minutes > 0),
  travel_from_prev_km DOUBLE PRECISION,
  travel_from_prev_minutes INTEGER,
  transport_mode TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  is_verified_coords BOOLEAN NOT NULL DEFAULT FALSE,
  estimated_cost_inr NUMERIC(10, 2),
  notes TEXT,
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. trip_members (created before expenses so expenses can reference paid_by_member_id)
CREATE TABLE IF NOT EXISTS public.trip_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  travel_plan_id UUID NOT NULL REFERENCES public.travel_plans(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.users_profiles(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'editor', 'member')),
  share_weight NUMERIC(5, 2) NOT NULL DEFAULT 1.0 CHECK (share_weight > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. expenses
CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  travel_plan_id UUID NOT NULL REFERENCES public.travel_plans(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.users_profiles(id) ON DELETE SET NULL,
  paid_by_member_id UUID REFERENCES public.trip_members(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (category IN ('fuel', 'transportation', 'accommodation', 'food', 'entry_tickets', 'shopping', 'miscellaneous')),
  description TEXT NOT NULL,
  amount_inr NUMERIC(12, 2) NOT NULL CHECK (amount_inr >= 0),
  expense_type TEXT NOT NULL DEFAULT 'actual' CHECK (expense_type IN ('estimated', 'actual')),
  expense_date DATE,
  split_equally BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. reviews
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  destination_id UUID NOT NULL REFERENCES public.destinations(id) ON DELETE CASCADE,
  attraction_id UUID REFERENCES public.attractions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users_profiles(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  title TEXT,
  comment TEXT NOT NULL,
  visit_month VARCHAR(7),
  moderation_status TEXT NOT NULL DEFAULT 'pending' CHECK (moderation_status IN ('pending', 'approved', 'rejected')),
  moderated_by UUID REFERENCES public.users_profiles(id) ON DELETE SET NULL,
  moderated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. saved_destinations
CREATE TABLE IF NOT EXISTS public.saved_destinations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users_profiles(id) ON DELETE CASCADE,
  destination_id UUID NOT NULL REFERENCES public.destinations(id) ON DELETE CASCADE,
  notes TEXT,
  is_favorite BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, destination_id)
);

-- 20. data_ingestion_logs
CREATE TABLE IF NOT EXISTS public.data_ingestion_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID REFERENCES public.data_sources(id) ON DELETE SET NULL,
  pipeline_name TEXT NOT NULL,
  stage TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running', 'completed', 'failed', 'partial')),
  records_extracted INTEGER NOT NULL DEFAULT 0,
  records_validated INTEGER NOT NULL DEFAULT 0,
  records_duplicates INTEGER NOT NULL DEFAULT 0,
  records_loaded INTEGER NOT NULL DEFAULT 0,
  records_rejected INTEGER NOT NULL DEFAULT 0,
  error_summary TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

