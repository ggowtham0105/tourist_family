-- ==============================================================================
-- YatraVerse AI — Migration 002: PostGIS Sync Triggers, Indexes & Supabase RLS
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Automatic PostGIS Point Synchronization Trigger
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_geom_from_lat_lng()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.latitude IS NOT NULL AND NEW.longitude IS NOT NULL
     AND NEW.latitude BETWEEN -90 AND 90
     AND NEW.longitude BETWEEN -180 AND 180 THEN
    NEW.geom = ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326)::geography;
  ELSE
    NEW.geom = NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['states', 'districts', 'cities', 'destinations', 'attractions', 'hotels', 'restaurants']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_geom ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_%s_geom BEFORE INSERT OR UPDATE OF latitude, longitude ON public.%I FOR EACH ROW EXECUTE FUNCTION public.sync_geom_from_lat_lng();', tbl, tbl);
  END LOOP;
END $$;

-- Attach updated_at triggers across tables
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'data_sources', 'states', 'districts', 'cities', 'destination_categories',
    'destinations', 'attractions', 'attraction_images', 'travel_routes',
    'hotels', 'restaurants', 'users_profiles', 'travel_plans',
    'itinerary_days', 'itinerary_stops', 'trip_members', 'expenses',
    'reviews', 'saved_destinations', 'data_ingestion_logs'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_%s_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();', tbl, tbl);
  END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 2. Performance & Spatial Indexes
-- ------------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_states_slug ON public.states(slug);
CREATE INDEX IF NOT EXISTS idx_states_type ON public.states(territory_type);
CREATE INDEX IF NOT EXISTS idx_states_geom ON public.states USING GIST(geom);

CREATE INDEX IF NOT EXISTS idx_districts_state_id ON public.districts(state_id);
CREATE INDEX IF NOT EXISTS idx_districts_slug ON public.districts(slug);
CREATE INDEX IF NOT EXISTS idx_districts_geom ON public.districts USING GIST(geom);

CREATE INDEX IF NOT EXISTS idx_cities_state_id ON public.cities(state_id);
CREATE INDEX IF NOT EXISTS idx_cities_district_id ON public.cities(district_id);
CREATE INDEX IF NOT EXISTS idx_cities_geom ON public.cities USING GIST(geom);

CREATE INDEX IF NOT EXISTS idx_destinations_state_id ON public.destinations(state_id);
CREATE INDEX IF NOT EXISTS idx_destinations_district_id ON public.destinations(district_id);
CREATE INDEX IF NOT EXISTS idx_destinations_city_id ON public.destinations(city_id);
CREATE INDEX IF NOT EXISTS idx_destinations_category_id ON public.destinations(category_id);
CREATE INDEX IF NOT EXISTS idx_destinations_verification ON public.destinations(verification_status);
CREATE INDEX IF NOT EXISTS idx_destinations_featured_trending ON public.destinations(is_featured, is_trending, popularity_score DESC);
CREATE INDEX IF NOT EXISTS idx_destinations_geom ON public.destinations USING GIST(geom);

CREATE INDEX IF NOT EXISTS idx_attractions_destination_id ON public.attractions(destination_id);
CREATE INDEX IF NOT EXISTS idx_attractions_category_id ON public.attractions(category_id);
CREATE INDEX IF NOT EXISTS idx_attractions_verification ON public.attractions(verification_status);
CREATE INDEX IF NOT EXISTS idx_attractions_geom ON public.attractions USING GIST(geom);

CREATE INDEX IF NOT EXISTS idx_attraction_images_attr_id ON public.attraction_images(attraction_id);
CREATE INDEX IF NOT EXISTS idx_attraction_images_dest_id ON public.attraction_images(destination_id);

CREATE INDEX IF NOT EXISTS idx_travel_routes_pair ON public.travel_routes(origin_destination_id, target_destination_id, transport_mode);
CREATE INDEX IF NOT EXISTS idx_hotels_dest_id ON public.hotels(destination_id);
CREATE INDEX IF NOT EXISTS idx_hotels_geom ON public.hotels USING GIST(geom);
CREATE INDEX IF NOT EXISTS idx_restaurants_dest_id ON public.restaurants(destination_id);
CREATE INDEX IF NOT EXISTS idx_restaurants_geom ON public.restaurants USING GIST(geom);

CREATE INDEX IF NOT EXISTS idx_travel_plans_user_id ON public.travel_plans(user_id);
CREATE INDEX IF NOT EXISTS idx_travel_plans_share_slug ON public.travel_plans(share_slug);
CREATE INDEX IF NOT EXISTS idx_itinerary_days_plan_id ON public.itinerary_days(travel_plan_id);
CREATE INDEX IF NOT EXISTS idx_itinerary_stops_day_id ON public.itinerary_stops(itinerary_day_id);
CREATE INDEX IF NOT EXISTS idx_expenses_plan_id ON public.expenses(travel_plan_id);
CREATE INDEX IF NOT EXISTS idx_trip_members_plan_id ON public.trip_members(travel_plan_id);
CREATE INDEX IF NOT EXISTS idx_reviews_dest_status ON public.reviews(destination_id, moderation_status);
CREATE INDEX IF NOT EXISTS idx_saved_dest_user ON public.saved_destinations(user_id);
CREATE INDEX IF NOT EXISTS idx_ingestion_logs_started ON public.data_ingestion_logs(started_at DESC);

-- ------------------------------------------------------------------------------
-- 3. Admin Role Helper & Row Level Security (RLS)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users_profiles
    WHERE id = auth.uid() AND role = 'admin' AND is_active = TRUE
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Enable RLS across all 20 tables
ALTER TABLE public.data_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.districts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.destination_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.destinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attractions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attraction_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.travel_routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hotels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.travel_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.itinerary_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.itinerary_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_destinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_ingestion_logs ENABLE ROW LEVEL SECURITY;

-- Public Read Policies for Catalog Tables (only non-archived / verified where appropriate)
CREATE POLICY "Public read states" ON public.states FOR SELECT USING (verification_status != 'archived' OR public.is_admin_user());
CREATE POLICY "Public read districts" ON public.districts FOR SELECT USING (verification_status != 'archived' OR public.is_admin_user());
CREATE POLICY "Public read cities" ON public.cities FOR SELECT USING (verification_status != 'archived' OR public.is_admin_user());
CREATE POLICY "Public read categories" ON public.destination_categories FOR SELECT USING (TRUE);
CREATE POLICY "Public read destinations" ON public.destinations FOR SELECT USING (verification_status = 'verified' OR public.is_admin_user());
CREATE POLICY "Public read attractions" ON public.attractions FOR SELECT USING (verification_status = 'verified' OR public.is_admin_user());
CREATE POLICY "Public read images" ON public.attraction_images FOR SELECT USING (verification_status = 'verified' OR public.is_admin_user());
CREATE POLICY "Public read routes" ON public.travel_routes FOR SELECT USING (TRUE);
CREATE POLICY "Public read hotels" ON public.hotels FOR SELECT USING (verification_status != 'archived' OR public.is_admin_user());
CREATE POLICY "Public read restaurants" ON public.restaurants FOR SELECT USING (verification_status != 'archived' OR public.is_admin_user());
CREATE POLICY "Public read sources" ON public.data_sources FOR SELECT USING (TRUE);

-- Admin Write Policies on Catalog & Ingestion Tables
CREATE POLICY "Admin manage states" ON public.states FOR ALL USING (public.is_admin_user()) WITH CHECK (public.is_admin_user());
CREATE POLICY "Admin manage districts" ON public.districts FOR ALL USING (public.is_admin_user()) WITH CHECK (public.is_admin_user());
CREATE POLICY "Admin manage cities" ON public.cities FOR ALL USING (public.is_admin_user()) WITH CHECK (public.is_admin_user());
CREATE POLICY "Admin manage categories" ON public.destination_categories FOR ALL USING (public.is_admin_user()) WITH CHECK (public.is_admin_user());
CREATE POLICY "Admin manage destinations" ON public.destinations FOR ALL USING (public.is_admin_user()) WITH CHECK (public.is_admin_user());
CREATE POLICY "Admin manage attractions" ON public.attractions FOR ALL USING (public.is_admin_user()) WITH CHECK (public.is_admin_user());
CREATE POLICY "Admin manage images" ON public.attraction_images FOR ALL USING (public.is_admin_user()) WITH CHECK (public.is_admin_user());
CREATE POLICY "Admin manage sources" ON public.data_sources FOR ALL USING (public.is_admin_user()) WITH CHECK (public.is_admin_user());
CREATE POLICY "Admin read/write ingestion logs" ON public.data_ingestion_logs FOR ALL USING (public.is_admin_user()) WITH CHECK (public.is_admin_user());

-- User Profiles
CREATE POLICY "Users read own profile or admin" ON public.users_profiles FOR SELECT USING (auth.uid() = id OR public.is_admin_user());
CREATE POLICY "Users update own profile" ON public.users_profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY "Users insert own profile" ON public.users_profiles FOR INSERT WITH CHECK (auth.uid() = id);

-- Travel Plans & Child Records
CREATE POLICY "Read own or public travel plans" ON public.travel_plans
  FOR SELECT USING (is_public = TRUE OR auth.uid() = user_id OR public.is_admin_user());
CREATE POLICY "Insert own travel plans" ON public.travel_plans
  FOR INSERT WITH CHECK (auth.uid() = user_id OR user_id IS NULL);
CREATE POLICY "Update own travel plans" ON public.travel_plans
  FOR UPDATE USING (auth.uid() = user_id OR public.is_admin_user()) WITH CHECK (auth.uid() = user_id OR public.is_admin_user());
CREATE POLICY "Delete own travel plans" ON public.travel_plans
  FOR DELETE USING (auth.uid() = user_id OR public.is_admin_user());

CREATE POLICY "Access itinerary days via plan" ON public.itinerary_days
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.travel_plans tp
      WHERE tp.id = travel_plan_id AND (tp.user_id = auth.uid() OR tp.is_public = TRUE OR public.is_admin_user())
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.travel_plans tp
      WHERE tp.id = travel_plan_id AND (tp.user_id = auth.uid() OR public.is_admin_user())
    )
  );

CREATE POLICY "Access itinerary stops via day/plan" ON public.itinerary_stops
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.itinerary_days d
      JOIN public.travel_plans tp ON tp.id = d.travel_plan_id
      WHERE d.id = itinerary_day_id AND (tp.user_id = auth.uid() OR tp.is_public = TRUE OR public.is_admin_user())
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.itinerary_days d
      JOIN public.travel_plans tp ON tp.id = d.travel_plan_id
      WHERE d.id = itinerary_day_id AND (tp.user_id = auth.uid() OR public.is_admin_user())
    )
  );

CREATE POLICY "Manage own trip members" ON public.trip_members
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.travel_plans tp
      WHERE tp.id = travel_plan_id AND (tp.user_id = auth.uid() OR public.is_admin_user())
    )
  );

CREATE POLICY "Manage own trip expenses" ON public.expenses
  FOR ALL USING (
    user_id = auth.uid() OR public.is_admin_user() OR EXISTS (
      SELECT 1 FROM public.travel_plans tp WHERE tp.id = travel_plan_id AND tp.user_id = auth.uid()
    )
  );

-- Saved Destinations
CREATE POLICY "Manage own saved destinations" ON public.saved_destinations
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Reviews
CREATE POLICY "Read approved reviews or own" ON public.reviews
  FOR SELECT USING (moderation_status = 'approved' OR auth.uid() = user_id OR public.is_admin_user());
CREATE POLICY "Insert own reviews" ON public.reviews
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Moderate reviews admin" ON public.reviews
  FOR UPDATE USING (auth.uid() = user_id OR public.is_admin_user());

