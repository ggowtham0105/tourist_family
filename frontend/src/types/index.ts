export interface StateSummary {
  id: string;
  code: string;
  name: string;
  slug: string;
  local_name?: string | null;
  territory_type: 'state' | 'union_territory';
  region: string;
  capital: string;
  tagline?: string | null;
  introduction: string;
  popular_cities: string[];
  cultural_highlights: string[];
  local_food: string[];
  recommended_duration_days?: number | null;
  best_visiting_season?: string | null;
  best_season_source?: string | null;
  best_season_qualification?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  hero_image_url?: string | null;
  image_attribution?: string | null;
  verification_status: string;
  destination_count: number;
}

export interface District {
  id: string;
  state_id: string;
  name: string;
  slug: string;
  local_name?: string | null;
  tagline?: string | null;
  aliases: string[];
  latitude?: number | null;
  longitude?: number | null;
  hero_image_url?: string | null;
  verification_status: string;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description?: string | null;
  icon_name?: string | null;
  display_order: number;
  destination_count: number;
}

export interface Attraction {
  id: string;
  destination_id: string;
  name: string;
  slug: string;
  local_name?: string | null;
  description: string;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  estimated_visit_minutes?: number | null;
  visiting_hours?: string | null;
  entry_fee_info?: string | null;
  tips?: string | null;
  verification_status: string;
}

export interface DestinationSummary {
  id: string;
  state_id: string;
  state_name?: string | null;
  state_slug?: string | null;
  state_code?: string | null;
  district_id?: string | null;
  district_name?: string | null;
  city_name?: string | null;
  category_slug?: string | null;
  category_name?: string | null;
  name: string;
  slug: string;
  local_name?: string | null;
  summary: string;
  latitude?: number | null;
  longitude?: number | null;
  estimated_visit_duration_minutes?: number | null;
  recommended_duration_text?: string | null;
  best_visiting_season?: string | null;
  budget_tier: 'budget' | 'moderate' | 'luxury';
  hero_image_url?: string | null;
  is_featured: boolean;
  is_trending: boolean;
  popularity_score: number;
  verification_status: string;
}

export interface DataSource {
  id: string;
  name: string;
  source_type: string;
  base_url?: string | null;
  license_info?: string | null;
  attribution_text?: string | null;
}

export interface ReviewItem {
  id: string;
  destination_id: string;
  user_id: string;
  author_name?: string | null;
  rating: number;
  title?: string | null;
  comment: string;
  visit_month?: string | null;
  moderation_status: string;
  created_at: string;
}

export interface DestinationDetail extends DestinationSummary {
  description: string;
  address?: string | null;
  best_season_source?: string | null;
  activities: string[];
  tags: string[];
  visiting_info: Record<string, unknown>;
  image_attribution?: string | null;
  last_verified_at?: string | null;
  source?: DataSource | null;
  attractions: Attraction[];
  images: Array<{
    id: string;
    image_url: string;
    caption?: string | null;
    photographer?: string | null;
    license_name?: string | null;
    source_name?: string | null;
    is_primary: boolean;
  }>;
  nearby_destinations: DestinationSummary[];
  reviews: ReviewItem[];
}

export interface StateDetail extends StateSummary {
  districts: District[];
  destinations: DestinationSummary[];
  popular_attractions: Attraction[];
}

export interface FamousPlaceHighlight {
  id: string;
  name: string;
  kind: 'destination' | 'attraction' | 'district_highlight' | string;
  subtitle?: string | null;
  description: string;
  district_name?: string | null;
  state_name?: string | null;
  state_code?: string | null;
  destination_slug?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  popularity_score: number;
  is_primary_famous: boolean;
}

export interface DistrictSpotlight {
  district_name: string;
  district_slug: string;
  local_name?: string | null;
  tagline?: string | null;
  state_name: string;
  state_code?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  aliases: string[];
  famous_places: FamousPlaceHighlight[];
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: 'traveler' | 'editor' | 'admin';
  preferred_language: string;
  home_city?: string | null;
  avatar_url?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface ItineraryStop {
  id: string;
  itinerary_day_id: string;
  attraction_id?: string | null;
  destination_id?: string | null;
  stop_order: number;
  time_slot: 'morning' | 'afternoon' | 'evening';
  title: string;
  category?: string | null;
  description?: string | null;
  duration_minutes?: number | null;
  travel_from_prev_km?: number | null;
  travel_from_prev_minutes?: number | null;
  transport_mode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  is_verified_coords: boolean;
  estimated_cost_inr?: number | null;
  notes?: string | null;
  is_completed: boolean;
}

export interface ItineraryDay {
  id: string;
  day_number: number;
  trip_date?: string | null;
  theme?: string | null;
  notes?: string | null;
  estimated_day_cost_inr: number;
  stops: ItineraryStop[];
}

export interface TravelPlan {
  id: string;
  user_id?: string | null;
  share_slug: string;
  title: string;
  starting_location: string;
  destination_id?: string | null;
  state_id?: string | null;
  start_date: string;
  end_date: string;
  duration_days: number;
  adults: number;
  children: number;
  total_budget_inr?: number | null;
  budget_tier: string;
  transport_mode: string;
  accommodation_preference?: string | null;
  interests: string[];
  preferred_language: string;
  status: string;
  is_public: boolean;
  ai_provider?: string | null;
  why_this_route?: string | null;
  warnings: string[];
  schedule_summary: Record<string, unknown>;
  estimated_budget_json: {
    currency?: string;
    categories?: Record<string, number>;
    total_inr?: number;
    per_person_inr?: number;
    disclaimer?: string;
  };
  verification_status: string;
  created_at: string;
  days: ItineraryDay[];
}

export interface RouteComputeResponse {
  transport_mode: string;
  route_provider: string;
  is_verified_road_route: boolean;
  total_distance_km?: number | null;
  total_duration_minutes?: number | null;
  encoded_polyline?: string | null;
  optimized_order: number[];
  segments: Array<{
    origin_name: string;
    target_name: string;
    distance_km?: number | null;
    duration_minutes?: number | null;
    distance_type: string;
    is_verified_road_route: boolean;
  }>;
  notice?: string | null;
}

export interface LocalDiscoveryItem {
  name: string;
  service_type: string;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  distance_km?: number | null;
  estimated_price_inr?: number | null;
  price_is_estimate: boolean;
  rating?: number | null;
  last_updated_at?: string | null;
  source: string;
}

export interface WeatherResponse {
  weather_available: boolean;
  destination: string;
  provider: string;
  retrieved_at?: string;
  message?: string;
  current?: {
    temperature_c?: number;
    humidity_pct?: number;
    wind_speed_kmh?: number;
    weather_code?: number;
  };
  forecast: Array<{
    date: string;
    temp_max_c?: number;
    temp_min_c?: number;
    rain_probability_pct?: number;
  }>;
}

export interface ExpenseItem {
  id: string;
  travel_plan_id: string;
  category: string;
  description: string;
  amount_inr: number;
  expense_type: 'estimated' | 'actual';
  expense_date?: string | null;
  paid_by_member_id?: string | null;
  split_equally: boolean;
  notes?: string | null;
  created_at: string;
}

export interface TripMember {
  id: string;
  travel_plan_id: string;
  name: string;
  email?: string | null;
  share_weight: number;
  role: string;
}

