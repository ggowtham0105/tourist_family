-- ==============================================================================
-- YatraVerse AI — Migration 003: Non-Destructive Legacy Namma TN Data Migration
-- Safely preserves existing `places`, `guides`, and `districts` records if present,
-- mapping Tamil Nadu legacy data into the new India-wide normalized schema.
-- ==============================================================================

-- 1. Ensure Tamil Nadu state entry exists before migrating legacy districts/places
INSERT INTO public.data_sources (name, source_type, base_url, license_info, attribution_text)
VALUES (
  'Namma TN Guide Legacy Curated Dataset',
  'admin_verified',
  'https://tourist-family-i6za.vercel.app/',
  'Curated Open Attribution',
  'Migrated from verified Namma TN Guide v1 records'
)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.states (
  code, name, slug, local_name, territory_type, region, capital,
  tagline, introduction, popular_cities, cultural_highlights, local_food,
  recommended_duration_days, best_visiting_season, best_season_source,
  best_season_qualification, latitude, longitude, verification_status
)
VALUES (
  'TN',
  'Tamil Nadu',
  'tamil-nadu',
  'தமிழ்நாடு',
  'state',
  'South',
  'Chennai',
  'Cradle of Dravidian Temple Architecture, Classical Arts & Misty Hill Stations',
  'Tamil Nadu bridges ancient Sangam-era heritage, UNESCO Great Living Chola Temples, misty Western Ghats hill retreats such as Ooty and Kodaikanal, and a 1,076 km coastline along the Bay of Bengal and Indian Ocean.',
  '["Chennai", "Madurai", "Coimbatore", "Thanjavur", "Tiruchirappalli", "Ooty", "Kodaikanal", "Kanyakumari", "Rameswaram"]'::jsonb,
  '["UNESCO Great Living Chola Temples", "Bharatanatyam & Carnatic Music", "Chettinad Heritage Mansions", "Pongal Harvest Traditions"]'::jsonb,
  '["Madurai Jigarthanda", "Chettinad Cuisine", "Filter Coffee", "Kanchipuram Idli", "Tirunelveli Halwa"]'::jsonb,
  7,
  'October to March',
  'Tamil Nadu Tourism Development Corporation (TTDC)',
  'Coastal and temple plains enjoy milder temperatures (20–30°C) after the northeast monsoon recedes; hill stations (Nilgiris, Kodaikanal) are pleasant year-round except heavy June–August monsoon showers.',
  11.1271,
  78.6569,
  'verified'
)
ON CONFLICT (slug) DO NOTHING;

-- 2. Backfill state_id and slug on any pre-existing legacy districts rows
UPDATE public.districts d
SET
  state_id = COALESCE(d.state_id, (SELECT id FROM public.states WHERE slug = 'tamil-nadu' LIMIT 1)),
  slug = COALESCE(d.slug, LOWER(REGEXP_REPLACE(d.name, '[^a-zA-Z0-9]+', '-', 'g'))),
  verification_status = COALESCE(d.verification_status, 'verified')
WHERE d.state_id IS NULL OR d.slug IS NULL;

-- 3. Safely copy records from legacy `places` table (if it exists) into `destinations`/`attractions`
DO $$
DECLARE
  tn_state_id UUID;
  legacy_src_id UUID;
BEGIN
  SELECT id INTO tn_state_id FROM public.states WHERE slug = 'tamil-nadu' LIMIT 1;
  SELECT id INTO legacy_src_id FROM public.data_sources WHERE name = 'Namma TN Guide Legacy Curated Dataset' LIMIT 1;

  IF to_regclass('public.places') IS NOT NULL AND tn_state_id IS NOT NULL THEN
    -- Ensure a destination exists per legacy district_slug
    INSERT INTO public.destinations (
      state_id, district_id, name, slug, summary, description,
      estimated_visit_duration_minutes, verification_status, source_id, last_verified_at
    )
    SELECT DISTINCT
      tn_state_id,
      (SELECT id FROM public.districts dist WHERE LOWER(dist.slug) = LOWER(p.district_slug) LIMIT 1),
      INITCAP(p.district_slug),
      LOWER(REGEXP_REPLACE(p.district_slug, '[^a-zA-Z0-9]+', '-', 'g')) || '-hub',
      'Migrated Tamil Nadu regional destination hub from Namma TN Guide.',
      'Preserved destination hub migrated from verified Namma TN Guide records.',
      120,
      'verified',
      legacy_src_id,
      NOW()
    FROM public.places p
    WHERE p.district_slug IS NOT NULL
    ON CONFLICT (slug) DO NOTHING;

    -- Migrate individual legacy places as attractions linked to their destination
    INSERT INTO public.attractions (
      destination_id, name, slug, description, estimated_visit_minutes,
      visiting_hours, entry_fee_info, verification_status, source_id, last_verified_at
    )
    SELECT
      (SELECT id FROM public.destinations dest WHERE dest.slug = LOWER(REGEXP_REPLACE(p.district_slug, '[^a-zA-Z0-9]+', '-', 'g')) || '-hub' LIMIT 1),
      p.name,
      LOWER(REGEXP_REPLACE(p.district_slug || '-' || p.name, '[^a-zA-Z0-9]+', '-', 'g')),
      COALESCE(p.description, 'Verified heritage attraction.'),
      COALESCE(p.visit_minutes, 60),
      p.opening_info,
      p.entry_fee,
      'verified',
      legacy_src_id,
      NOW()
    FROM public.places p
    WHERE p.name IS NOT NULL AND p.district_slug IS NOT NULL
    ON CONFLICT (slug) DO NOTHING;
  END IF;
END $$;

