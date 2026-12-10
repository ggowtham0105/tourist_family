import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  MapPin,
  Clock,
  ShieldCheck,
  Sparkles,
  CloudSun,
  Navigation,
  Star,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { DestinationDetail, WeatherResponse } from '../types';
import { DestinationCard } from '../components/DestinationCard';
import { IndiaLeafletMap, type MapMarkerPoint } from '../components/map/IndiaLeafletMap';
import { Badge, Button, Card, ErrorBanner, Skeleton } from '../components/ui';
import { FALLBACK_CARD_IMAGE } from '../utils/geo';

export function DestinationDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user } = useAuth();
  const { notify } = useToast();

  const [detail, setDetail] = useState<DestinationDetail | null>(null);
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [focusedAttractionId, setFocusedAttractionId] = useState<string | null>(null);

  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadAll = async () => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    try {
      const dest = await api.getDestinationDetail(slug);
      setDetail(dest);
      api.getWeather(dest.id).then(setWeather).catch(() => {});
    } catch (err: any) {
      setError(err.message || 'Could not load destination.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [slug]);

  const mapMarkers = useMemo<MapMarkerPoint[]>(() => {
    if (!detail) return [];
    const attrMarkers = detail.attractions
      .filter((a) => a.latitude != null && a.longitude != null)
      .map((a, idx) => ({
        id: a.id,
        title: a.name,
        subtitle: a.address || detail.name,
        latitude: a.latitude!,
        longitude: a.longitude!,
        order: idx + 1,
      }));
    if (attrMarkers.length > 0) return attrMarkers;
    if (detail.latitude != null && detail.longitude != null) {
      return [
        {
          id: detail.id,
          title: detail.name,
          subtitle: detail.address || detail.state_name || '',
          latitude: detail.latitude,
          longitude: detail.longitude,
        },
      ];
    }
    return [];
  }, [detail]);

  const unmappedAttractions = useMemo(
    () => (detail ? detail.attractions.filter((a) => a.latitude == null || a.longitude == null) : []),
    [detail]
  );

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setSubmittingReview(true);
    try {
      await api.submitReview(detail.id, {
        rating,
        title: reviewTitle || undefined,
        comment: reviewComment,
      });
      setReviewTitle('');
      setReviewComment('');
      notify('Review submitted to moderation queue. Thank you!', 'success');
    } catch (err: any) {
      notify(err.message || 'Unable to submit review.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6">
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-44 w-full" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <ErrorBanner message={error || 'Destination not found.'} onRetry={loadAll} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6">
      {/* Hierarchical Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-[#777F79]">
        <Link to="/" className="hover:text-[#153D32]">India</Link>
        <span>/</span>
        <Link to="/explore" className="hover:text-[#153D32]">Explore</Link>
        {detail.state_name && (
          <>
            <span>/</span>
            <Link to={`/states/${detail.state_slug || encodeURIComponent(detail.state_name)}`} className="hover:text-[#153D32]">
              {detail.state_name}
            </Link>
          </>
        )}
        {detail.district_name && (
          <>
            <span>/</span>
            <Link to={`/district/${encodeURIComponent(detail.district_name.toLowerCase().replace(/\s+/g, '-'))}`} className="hover:text-[#153D32]">
              {detail.district_name}
            </Link>
          </>
        )}
        <span>/</span>
        <span className="font-semibold text-[#102C25]">{detail.name}</span>
      </nav>

      {/* Hero & Core Facts */}
      <div className="overflow-hidden rounded-3xl border border-[#E8E6DF] bg-white shadow-sm">
        <div className="relative h-64 bg-[#F7F5EF] sm:h-80">
          <img
            src={detail.hero_image_url || FALLBACK_CARD_IMAGE}
            alt={detail.name}
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = FALLBACK_CARD_IMAGE;
            }}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#102C25]/92 via-[#102C25]/35 to-transparent" />
          <div className="absolute bottom-5 left-6 right-6 text-white">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="gold">{detail.state_name}</Badge>
              {detail.category_name && <Badge tone="forest" className="bg-white/90 text-[#102C25]">{detail.category_name}</Badge>}
              <Badge tone="navy" className="bg-white/20 text-white">
                <ShieldCheck className="h-3.5 w-3.5 text-[#D5A65B]" /> {detail.verification_status}
              </Badge>
            </div>
            <h1 className="heading-section mt-2 font-bold text-white">{detail.name}</h1>
            {detail.local_name && <p className="text-sm text-slate-200">{detail.local_name}</p>}
          </div>
          {detail.image_attribution && (
            <span className="absolute right-3 top-3 rounded-lg bg-black/50 px-2.5 py-1 text-[11px] text-white backdrop-blur-sm">
              Photo: {detail.image_attribution}
            </span>
          )}
        </div>

        <div className="grid gap-6 p-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <p className="leading-relaxed text-slate-700">{detail.description}</p>
            <div className="flex flex-wrap gap-2">
              {detail.activities.map((act) => (
                <Badge key={act} tone="slate">{act}</Badge>
              ))}
            </div>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to={`/planner?destination=${encodeURIComponent(detail.name)}`}>
                <Button variant="secondary"><Sparkles className="h-4 w-4" /> Plan Itinerary Here</Button>
              </Link>
              {detail.latitude != null && detail.longitude != null && (
                <Link to={`/local-discovery?lat=${detail.latitude}&lng=${detail.longitude}&label=${encodeURIComponent(detail.name)}`}>
                  <Button variant="outline"><Navigation className="h-4 w-4" /> Nearby Hotels, EV &amp; Hospitals</Button>
                </Link>
              )}
            </div>
          </div>

          <div className="space-y-3 rounded-2xl bg-[#FAF8F2] p-4 text-sm">
            <h3 className="font-bold text-[#101B35]">Visiting &amp; Provenance Info</h3>
            <div className="flex items-start gap-2 text-slate-600">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#246BCE]" />
              <span>{detail.address || `${detail.district_name || ''}, ${detail.state_name}`}</span>
            </div>
            {detail.latitude != null && detail.longitude != null && (
              <div className="text-xs text-slate-500">
                Coordinates: {detail.latitude.toFixed(4)}, {detail.longitude.toFixed(4)}
              </div>
            )}
            <div className="flex items-center gap-2 text-slate-600">
              <Clock className="h-4 w-4 text-[#18A999]" />
              <span>
                Suggested stay: {detail.recommended_duration_text || `${Math.round((detail.estimated_visit_duration_minutes || 240) / 60)} hrs`}
              </span>
            </div>
            {detail.best_visiting_season && (
              <div className="text-xs text-slate-600">
                <strong>Best Season:</strong> {detail.best_visiting_season}
                {detail.best_season_source ? ` (${detail.best_season_source})` : ''}
              </div>
            )}
            <div className="border-t border-slate-200 pt-2 text-xs text-slate-500">
              <div><strong>Source:</strong> {detail.source?.name || 'Verified Registry'}</div>
              {detail.last_verified_at && (
                <div><strong>Last Verified:</strong> {new Date(detail.last_verified_at).toLocaleDateString()}</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Weather Strip */}
      {weather && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-[#246BCE]/10 p-2.5 text-[#246BCE]">
                <CloudSun className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-bold text-[#101B35]">Live Weather &amp; 5-Day Outlook</h3>
                <p className="text-xs text-slate-500">Provider: {weather.provider}</p>
              </div>
            </div>
            {weather.weather_available && weather.current ? (
              <div className="flex flex-wrap gap-4 text-sm">
                <span><strong>Temp:</strong> {weather.current.temperature_c}°C</span>
                <span><strong>Humidity:</strong> {weather.current.humidity_pct}%</span>
                <span><strong>Wind:</strong> {weather.current.wind_speed_kmh} km/h</span>
              </div>
            ) : (
              <span className="text-xs text-slate-500">{weather.message || 'Live forecast unavailable.'}</span>
            )}
          </div>
          {weather.weather_available && weather.forecast.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {weather.forecast.map((day) => (
                <div key={day.date} className="rounded-xl bg-[#FAF8F2] p-2.5 text-center text-xs">
                  <div className="font-bold text-[#101B35]">{day.date}</div>
                  <div className="mt-1 text-slate-600">{day.temp_min_c}° – {day.temp_max_c}°C</div>
                  {day.rain_probability_pct != null && (
                    <div className="text-[11px] text-[#246BCE]">Rain: {day.rain_probability_pct}%</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Tourist Attractions & Map */}
      <div className="grid gap-8 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <h2 className="text-2xl font-extrabold text-[#101B35]">
            Tourist Attractions ({detail.attractions.length})
          </h2>
          {detail.attractions.map((attr, idx) => (
            <Card key={attr.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-bold uppercase text-[#246BCE]">Attraction #{idx + 1}</span>
                  <h3 className="text-lg font-bold text-[#101B35]">{attr.name}</h3>
                  {attr.local_name && <div className="text-xs text-slate-500">{attr.local_name}</div>}
                </div>
                <Badge tone="teal">{attr.estimated_visit_minutes || 60} mins</Badge>
              </div>
              <p className="mt-2 text-sm text-slate-700">{attr.description}</p>

              <div className="mt-3 grid gap-2 rounded-xl bg-[#F7F5EF] p-3 text-xs text-[#222B29] sm:grid-cols-2">
                <div><strong>Hours:</strong> {attr.visiting_hours || 'Information not available'}</div>
                <div><strong>Entry Fee:</strong> {attr.entry_fee_info || 'Information not available'}</div>
              </div>
              {attr.tips && (
                <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>{attr.tips}</span>
                </div>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                {attr.latitude != null && attr.longitude != null ? (
                  <Button size="sm" variant="outline" onClick={() => setFocusedAttractionId(attr.id)}>
                    <MapPin className="h-3.5 w-3.5" /> Locate on Map
                  </Button>
                ) : (
                  <a
                    href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(attr.name)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-[#246BCE]"
                  >
                    Search on OpenStreetMap <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </Card>
          ))}
        </div>

        <div className="lg:col-span-2">
          <div className="sticky top-24 space-y-4">
            <Card className="p-4">
              <h3 className="mb-3 font-bold text-[#101B35]">Verified Coordinates Map</h3>
              <IndiaLeafletMap markers={mapMarkers} focusedId={focusedAttractionId} heightClass="h-[380px]" />
              {unmappedAttractions.length > 0 && (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <strong>Places without verified coordinates:</strong>
                  <ul className="mt-1 list-disc pl-4">
                    {unmappedAttractions.map((u) => (
                      <li key={u.id}>{u.name} (strictly no placeholder coordinates)</li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          </div>
        </div>
      </div>

      {/* Nearby Destinations */}
      {detail.nearby_destinations.length > 0 && (
        <section>
          <h2 className="text-2xl font-extrabold text-[#101B35]">Nearby Destinations</h2>
          <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {detail.nearby_destinations.map((nd) => (
              <DestinationCard key={nd.id} destination={nd} />
            ))}
          </div>
        </section>
      )}

      {/* Traveler Reviews */}
      <section className="grid gap-8 lg:grid-cols-2">
        <Card className="p-6">
          <h3 className="text-xl font-bold text-[#101B35]">Traveler Reviews ({detail.reviews.length})</h3>
          {detail.reviews.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No moderated reviews published yet for this destination.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {detail.reviews.map((rev) => (
                <div key={rev.id} className="rounded-xl border border-slate-100 bg-[#FAF8F2] p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#101B35]">{rev.title || rev.author_name || 'Traveler'}</span>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600">
                      <Star className="h-3.5 w-3.5 fill-current" /> {rev.rating}/5
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-700">{rev.comment}</p>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-6">
          <h3 className="text-xl font-bold text-[#101B35]">Share Your Experience</h3>
          {!user ? (
            <p className="mt-2 text-sm text-slate-600">
              <Link to="/login" className="font-semibold text-[#246BCE] underline">Sign in</Link> to submit a traveler review. All reviews pass admin moderation before publication.
            </p>
          ) : (
            <form onSubmit={handleReviewSubmit} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-600">Rating</label>
                <select
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>{n} Star{n > 1 ? 's' : ''}</option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                placeholder="Review headline (optional)"
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <textarea
                required
                minLength={5}
                rows={3}
                placeholder="Share helpful tips, seasonal conditions, or accessibility notes..."
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <Button type="submit" disabled={submittingReview}>
                {submittingReview ? 'Submitting...' : 'Submit for Moderation'}
              </Button>
            </form>
          )}
        </Card>
      </section>
    </div>
  );
}

