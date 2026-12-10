import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Calendar, Clock, MapPin, Sparkles, Utensils, ShieldCheck, Landmark } from 'lucide-react';
import { api } from '../services/api';
import type { StateDetail } from '../types';
import { DestinationCard } from '../components/DestinationCard';
import { IndiaLeafletMap, type MapMarkerPoint } from '../components/map/IndiaLeafletMap';
import { Badge, Button, Card, ErrorBanner, Skeleton } from '../components/ui';
import { FALLBACK_CARD_IMAGE } from '../utils/geo';

export function StateDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [stateData, setStateData] = useState<StateDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadState = async () => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getStateDetail(slug);
      setStateData(data);
    } catch (err: any) {
      setError(err.message || 'Could not load state profile.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadState();
  }, [slug]);

  const markers = useMemo<MapMarkerPoint[]>(() => {
    if (!stateData) return [];
    const destPoints = stateData.destinations
      .filter((d) => d.latitude != null && d.longitude != null)
      .map((d, idx) => ({
        id: d.id,
        title: d.name,
        subtitle: d.category_name || stateData.name,
        latitude: d.latitude!,
        longitude: d.longitude!,
        order: idx + 1,
      }));
    if (destPoints.length > 0) return destPoints;
    if (stateData.latitude != null && stateData.longitude != null) {
      return [
        {
          id: stateData.id,
          title: stateData.name,
          subtitle: `Capital: ${stateData.capital}`,
          latitude: stateData.latitude,
          longitude: stateData.longitude,
        },
      ];
    }
    return [];
  }, [stateData]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (error || !stateData) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <ErrorBanner message={error || 'State not found.'} onRetry={loadState} />
      </div>
    );
  }

  return (
    <div>
      {/* Hero Banner */}
      <section className="relative bg-[#102C25] text-white">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-40"
          style={{ backgroundImage: `url('${stateData.hero_image_url || FALLBACK_CARD_IMAGE}')` }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#102C25] via-[#102C25]/75 to-transparent" />
        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-slate-300">
            <Link to="/" className="hover:text-[#D5A65B]">India</Link>
            <span>/</span>
            <Link to="/explore" className="hover:text-[#D5A65B]">Explore India</Link>
            <span>/</span>
            <span className="font-semibold text-white">{stateData.name}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="gold" className="bg-[#D5A65B]/20 text-[#f2d08f]">
              {stateData.territory_type === 'union_territory' ? 'Union Territory' : 'Indian State'} · {stateData.region} India
            </Badge>
            <Badge tone="slate" className="border-white/20 bg-white/15 text-white">Capital: {stateData.capital}</Badge>
          </div>
          <h1 className="heading-section mt-3 font-bold text-white">
            {stateData.name} {stateData.local_name ? <span className="font-normal text-slate-300">({stateData.local_name})</span> : null}
          </h1>
          {stateData.tagline && <p className="mt-2 max-w-3xl text-lg text-slate-200">{stateData.tagline}</p>}
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to={`/planner?destination=${encodeURIComponent(stateData.name)}`}>
              <Button variant="secondary"><Sparkles className="h-4 w-4" /> Plan {stateData.name} Trip</Button>
            </Link>
            <Link to={`/explore?state=${encodeURIComponent(stateData.slug)}`}>
              <Button variant="outline" className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white">
                Filter Destinations
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-12 px-4 py-12 sm:px-6">
        {/* Intro, Best Visiting Season (with Source & Qualification) & Map */}
        <div className="grid gap-8 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card className="p-6">
              <h2 className="text-xl font-bold text-[#101B35]">Introduction</h2>
              <p className="mt-2 leading-relaxed text-slate-700">{stateData.introduction}</p>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl bg-[#FAF8F2] p-4">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#246BCE]">
                    <Clock className="h-4 w-4" /> Recommended Duration
                  </div>
                  <div className="mt-1 text-lg font-bold text-[#101B35]">
                    {stateData.recommended_duration_days || 4}–{(stateData.recommended_duration_days || 4) + 2} Days
                  </div>
                </div>

                <div className="rounded-xl bg-[#FAF8F2] p-4">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#18A999]">
                    <Calendar className="h-4 w-4" /> Best Visiting Season
                  </div>
                  <div className="mt-1 text-lg font-bold text-[#101B35]">
                    {stateData.best_visiting_season || 'October to March'}
                  </div>
                  {stateData.best_season_source && (
                    <div className="mt-1 text-xs text-slate-500">Source: {stateData.best_season_source}</div>
                  )}
                  {stateData.best_season_qualification && (
                    <div className="mt-1 text-xs text-slate-600">{stateData.best_season_qualification}</div>
                  )}
                </div>
              </div>
            </Card>

            <div className="grid gap-6 sm:grid-cols-2">
              <Card className="p-6">
                <h3 className="flex items-center gap-2 font-bold text-[#101B35]">
                  <Landmark className="h-4 w-4 text-[#246BCE]" /> Cultural Highlights
                </h3>
                <ul className="mt-3 space-y-2 text-sm text-slate-700">
                  {stateData.cultural_highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#18A999]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card className="p-6">
                <h3 className="flex items-center gap-2 font-bold text-[#101B35]">
                  <Utensils className="h-4 w-4 text-[#18A999]" /> Local Food & Specialties
                </h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {stateData.local_food.map((food) => (
                    <Badge key={food} tone="navy">{food}</Badge>
                  ))}
                </div>
                <h4 className="mt-5 text-xs font-bold uppercase tracking-wider text-slate-500">Popular Cities & Hubs</h4>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {stateData.popular_cities.map((city) => (
                    <Badge key={city} tone="ocean">{city}</Badge>
                  ))}
                </div>
              </Card>
            </div>
          </div>

          <Card className="p-4">
            <h3 className="mb-3 flex items-center gap-2 font-bold text-[#101B35]">
              <MapPin className="h-4 w-4 text-[#246BCE]" /> Interactive {stateData.name} Map
            </h3>
            <IndiaLeafletMap markers={markers} heightClass="h-[380px]" />
          </Card>
        </div>

        {/* Districts Grid (Preserves all 38 TN districts on /states/tamil-nadu!) */}
        {stateData.districts.length > 0 && (
          <section>
            <h2 className="text-2xl font-extrabold text-[#101B35]">
              Districts in {stateData.name} ({stateData.districts.length})
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {stateData.districts.map((dist) => (
                <Link
                  key={dist.id}
                  to={`/district/${encodeURIComponent(dist.slug)}`}
                  className="rounded-xl border border-[#E8E6DF] bg-white p-3.5 transition hover:border-[#153D32] hover:shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#102C25]">{dist.name}</span>
                    {dist.local_name && <span className="text-xs font-semibold text-[#153D32]">{dist.local_name}</span>}
                  </div>
                  {dist.tagline && <p className="mt-1 line-clamp-2 text-xs text-[#777F79]">{dist.tagline}</p>}
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Famous Destinations */}
        <section>
          <h2 className="text-2xl font-extrabold text-[#101B35]">Famous Destinations in {stateData.name}</h2>
          <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {stateData.destinations.map((d) => (
              <DestinationCard key={d.id} destination={d} />
            ))}
          </div>
        </section>

        {/* Popular Attractions */}
        {stateData.popular_attractions.length > 0 && (
          <section>
            <h2 className="text-2xl font-extrabold text-[#101B35]">Popular Attractions</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {stateData.popular_attractions.map((attr) => (
                <Card key={attr.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-[#101B35]">{attr.name}</h3>
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#18A999]" />
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{attr.description}</p>
                  <div className="mt-3 text-[11px] font-medium text-slate-500">
                    Suggested visit: {attr.estimated_visit_minutes || 60} mins
                  </div>
                </Card>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

