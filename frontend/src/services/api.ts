import type {
  Category,
  DataSource,
  DestinationDetail,
  DestinationSummary,
  District,
  DistrictSpotlight,
  ExpenseItem,
  LocalDiscoveryItem,
  ReviewItem,
  RouteComputeResponse,
  StateDetail,
  StateSummary,
  TravelPlan,
  TripMember,
  UserProfile,
  WeatherResponse,
} from '../types';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';
const TOKEN_STORAGE_KEY = 'yatraverse_token';

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage restriction
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  const token = getAuthToken();
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  const contentType = res.headers.get('content-type') || '';
  let data: any = null;

  if (text) {
    if (contentType.includes('text/html') || text.trimStart().startsWith('<!doctype') || text.trimStart().startsWith('<html')) {
      throw new Error(
        'Backend API returned HTML instead of JSON. Ensure BACKEND_API_URL (Vercel) or VITE_API_BASE_URL is configured to your FastAPI server.'
      );
    }
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`Invalid JSON response from API (${res.status}).`);
    }
  }

  if (!res.ok) {
    const msg = data?.message || data?.detail || `HTTP ${res.status}`;
    throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }
  return data as T;
}

export const api = {
  health: () => apiFetch<{ status: string; database_connected: boolean; integrations: Record<string, boolean> }>('/api/health'),

  // Catalog & Discovery
  getStates: (params?: { territory_type?: string; region?: string; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.territory_type) sp.set('territory_type', params.territory_type);
    if (params?.region) sp.set('region', params.region);
    if (params?.q) sp.set('q', params.q);
    const qs = sp.toString();
    return apiFetch<StateSummary[]>(`/api/states${qs ? `?${qs}` : ''}`);
  },
  getStateDetail: (stateRef: string) => apiFetch<StateDetail>(`/api/states/${encodeURIComponent(stateRef)}`),
  getDistricts: (stateRef: string, q?: string) =>
    apiFetch<District[]>(`/api/districts/${encodeURIComponent(stateRef)}${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  getDistrictHighlights: (q: string, limit = 6) =>
    apiFetch<DistrictSpotlight[]>(`/api/districts/highlights?q=${encodeURIComponent(q)}&limit=${limit}`),
  getCategories: () => apiFetch<Category[]>('/api/categories'),
  getDestinations: (params: Record<string, string | number | boolean | undefined> = {}) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== null) {
        sp.set(k, String(v));
      }
    });
    return apiFetch<{ total: number; limit: number; offset: number; items: DestinationSummary[] }>(
      `/api/destinations?${sp.toString()}`
    );
  },
  getDestinationDetail: (idOrSlug: string) =>
    apiFetch<DestinationDetail>(`/api/destinations/${encodeURIComponent(idOrSlug)}`),
  submitReview: (destId: string, body: { rating: number; title?: string; comment: string; visit_month?: string }) =>
    apiFetch(`/api/destinations/${encodeURIComponent(destId)}/reviews`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Auth & Dashboard
  register: (body: { email: string; password: string; full_name: string; preferred_language?: string; home_city?: string }) =>
    apiFetch<{ access_token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  login: (body: { email: string; password: string }) =>
    apiFetch<{ access_token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  me: () => apiFetch<UserProfile>('/api/auth/me'),
  updateMe: (body: { full_name?: string; preferred_language?: string; home_city?: string }) =>
    apiFetch<UserProfile>('/api/auth/me', { method: 'PUT', body: JSON.stringify(body) }),
  getSavedDestinations: () =>
    apiFetch<Array<{ id: string; destination_id: string; notes?: string; is_favorite: boolean; destination?: DestinationSummary }>>(
      '/api/saved-destinations'
    ),
  saveDestination: (destination_id: string, is_favorite = true, notes?: string) =>
    apiFetch('/api/saved-destinations', {
      method: 'POST',
      body: JSON.stringify({ destination_id, is_favorite, notes }),
    }),
  removeSavedDestination: (destination_id: string) =>
    apiFetch<void>(`/api/saved-destinations/${destination_id}`, { method: 'DELETE' }),

  // Trip Planner
  generateTrip: (body: Record<string, unknown>) =>
    apiFetch<{ trip: TravelPlan; weather_summary: WeatherResponse; local_discovery_highlights: Record<string, unknown>; agent_telemetry: Record<string, unknown> }>(
      '/api/trips/generate',
      { method: 'POST', body: JSON.stringify(body) }
    ),
  getMyTrips: () => apiFetch<TravelPlan[]>('/api/trips'),
  getTrip: (idOrSlug: string) => apiFetch<TravelPlan>(`/api/trips/${encodeURIComponent(idOrSlug)}`),
  updateTrip: (tripId: string, body: Record<string, unknown>) =>
    apiFetch<TravelPlan>(`/api/trips/${encodeURIComponent(tripId)}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  regenerateTripDay: (tripId: string, dayNumber: number) =>
    apiFetch<TravelPlan>(`/api/trips/${encodeURIComponent(tripId)}/days/${dayNumber}/regenerate`, {
      method: 'POST',
    }),
  deleteTrip: (tripId: string) => apiFetch<void>(`/api/trips/${encodeURIComponent(tripId)}`, { method: 'DELETE' }),

  // Maps, Weather & Local Discovery
  computeRoutes: (body: { waypoints: Array<{ name: string; latitude: number; longitude: number }>; transport_mode: string; optimize_waypoints: boolean }) =>
    apiFetch<RouteComputeResponse>('/api/routes/compute', { method: 'POST', body: JSON.stringify(body) }),
  getWeather: (destinationId: string) =>
    apiFetch<WeatherResponse>(`/api/weather/${encodeURIComponent(destinationId)}`),
  getLocalDiscovery: (params: { latitude: number; longitude: number; service_type: string; radius_meters?: number }) => {
    const sp = new URLSearchParams({
      latitude: String(params.latitude),
      longitude: String(params.longitude),
      service_type: params.service_type,
      radius_meters: String(params.radius_meters || 5000),
    });
    return apiFetch<{
      service_type: string;
      provider: string;
      count: number;
      price_disclaimer: string;
      notice?: string | null;
      items: LocalDiscoveryItem[];
    }>(`/api/local-discovery?${sp.toString()}`);
  },

  // Budget & Expenses
  calculateBudget: (body: Record<string, unknown>) =>
    apiFetch<{
      currency: string;
      total_inr: number;
      per_person_inr: number;
      nights: number;
      categories: Record<string, number>;
      disclaimer: string;
    }>('/api/budget/calculate', { method: 'POST', body: JSON.stringify(body) }),
  getExpenses: (tripId: string) => apiFetch<ExpenseItem[]>(`/api/trips/${tripId}/expenses`),
  addExpense: (tripId: string, body: Record<string, unknown>) =>
    apiFetch<ExpenseItem>(`/api/trips/${tripId}/expenses`, { method: 'POST', body: JSON.stringify(body) }),
  deleteExpense: (tripId: string, expenseId: string) =>
    apiFetch<void>(`/api/trips/${tripId}/expenses/${expenseId}`, { method: 'DELETE' }),
  getMembers: (tripId: string) => apiFetch<TripMember[]>(`/api/trips/${tripId}/members`),
  addMember: (tripId: string, body: { name: string; email?: string; share_weight?: number }) =>
    apiFetch<TripMember>(`/api/trips/${tripId}/members`, { method: 'POST', body: JSON.stringify(body) }),
  getBudgetSummary: (tripId: string) =>
    apiFetch<{
      total_estimated_inr: number;
      total_actual_inr: number;
      remaining_budget_inr: number;
      per_person_actual_inr: number;
      categories: Array<{ category: string; estimated_inr: number; actual_inr: number; variance_inr: number }>;
      member_settlements: Array<{ member_id: string; name: string; paid_inr: number; fair_share_inr: number; net_balance_inr: number; status: string }>;
    }>(`/api/trips/${tripId}/budget-summary`),

  // AI Assistant
  assistantChat: (body: { message: string; language: string }) =>
    apiFetch<{
      reply: string;
      language: string;
      provider: string;
      suggested_destinations: Array<{
        name: string;
        slug: string;
        state?: string;
        distance_km_from_anchor?: number;
        budget_tier: string;
        best_visiting_season?: string;
        attractions: string[];
      }>;
      budget_estimate?: {
        duration_days: number;
        total_inr: number;
        per_person_inr: number;
        categories: Record<string, number>;
      } | null;
    }>('/api/assistant/chat', { method: 'POST', body: JSON.stringify(body) }),

  // Admin
  getAdminAnalytics: () =>
    apiFetch<{
      counts: Record<string, number>;
      top_states_by_destinations: Array<{ state: string; destinations: number }>;
    }>('/api/admin/analytics'),
  adminGetDestinations: (statusFilter?: string) =>
    apiFetch<DestinationSummary[]>(`/api/admin/destinations${statusFilter ? `?verification_status=${statusFilter}` : ''}`),
  adminVerifyDestination: (id: string, verification_status: string) =>
    apiFetch(`/api/admin/destinations/${id}/verify`, { method: 'PATCH', body: JSON.stringify({ verification_status }) }),
  adminCreateDestination: (body: Record<string, unknown>) =>
    apiFetch('/api/admin/destinations', { method: 'POST', body: JSON.stringify(body) }),
  adminDeleteDestination: (id: string) => apiFetch<void>(`/api/admin/destinations/${id}`, { method: 'DELETE' }),
  adminGetDuplicates: () =>
    apiFetch<{ checked_destinations: number; duplicate_candidates: Array<Record<string, unknown>> }>('/api/admin/duplicates'),
  adminGetSources: () => apiFetch<DataSource[]>('/api/admin/sources'),
  adminGetUsers: () =>
    apiFetch<Array<{ id: string; email: string; full_name: string; role: string; is_active: boolean; created_at: string }>>('/api/admin/users'),
  adminUpdateUser: (id: string, body: { role?: string; is_active?: boolean }) =>
    apiFetch(`/api/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  adminGetReviews: () => apiFetch<ReviewItem[]>('/api/admin/reviews'),
  adminModerateReview: (id: string, moderation_status: string) =>
    apiFetch(`/api/admin/reviews/${id}`, { method: 'PATCH', body: JSON.stringify({ moderation_status }) }),
  adminGetEtlLogs: () => apiFetch<Array<Record<string, any>>>('/api/admin/etl-logs'),
  adminRunEtl: () => apiFetch<Record<string, any>>('/api/admin/etl-run', { method: 'POST' }),
};
