import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, ChevronRight, MapPin, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import type { DistrictSpotlight } from '../types';
import { IndiaLeafletMap, type MapMarkerPoint } from '../components/map/IndiaLeafletMap';
import { Badge, Button, Card, EmptyState, ErrorBanner, Skeleton } from '../components/ui';

export function DistrictDetailPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const [spotlights, setSpotlights] = useState<DistrictSpotlight[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);

  const loadDistrict = async () => {
    const cleanQuery = decodeURIComponent(slug).replace(/-/g, ' ').trim();
    if (!cleanQuery) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await api.getDistrictHighlights(cleanQuery, 4);
      setSpotlights(Array.isArray(list) ? list : []);
    } catch (err: any) {
      setError(err.message || 'Unable to load district details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDistrict();
  }, [slug]);

  const primary = spotlights[0] || null;

  const markers = useMemo<MapMarkerPoint[]>(() => {
    if (!primary) return [];
    return primary.famous_places
      .filter((fp) => fp.latitude != null && fp.longitude != null)
      .map((fp, idx) => ({
        id: fp.id,
        title: fp.name,
        subtitle: fp.subtitle || `${primary.district_name}, ${primary.state_name}`,
        latitude: fp.latitude!,
        longitude: fp.longitude!,
        order: idx + 1,
        badge: fp.is_primary_famous ? '★' : String(idx + 1),
        color: fp.is_primary_famous ? '#D5A65B' : '#153D32',
        isHighlighted: fp.is_primary_famous,
        href: fp.destination_slug ? `/destinations/${fp.destination_slug}` : undefined,
      }));
  }, [primary]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-12 sm:px-6">
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <ErrorBanner message={error} onRetry={loadDistrict} />
      </div>
    );
  }

  if (!primary) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <EmptyState
          title="District Not Found"
          description="We could not locate a verified district record matching that URL."
          action={
            <Link to="/explore">
              <Button>Explore All India</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-10 sm:px-6">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-[#777F79]">
        <Link to="/" className="hover:text-[#153D32]">India</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link to="/explore" className="hover:text-[#153D32]">Explore</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link
          to={`/explore?state=${encodeURIComponent(primary.state_code || primary.state_name)}`}
          className="hover:text-[#153D32]"
        >
          {primary.state_name}
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="font-semibold text-[#102C25]">{primary.district_name} District</span>
      </nav>

      {/* District Header Banner */}
      <Card className="bg-gradient-to-br from-[#102C25] to-[#153D32] p-7 text-white sm:p-10">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="gold" className="bg-[#D5A65B]/20 text-[#f2d08f]">
            {primary.state_name}
          </Badge>
          {primary.local_name && (
            <Badge tone="slate" className="border-white/20 bg-white/10 text-white">
              {primary.local_name}
            </Badge>
          )}
        </div>
        <h1 className="heading-section mt-3 font-bold text-white">{primary.district_name} District</h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-200">
          {primary.tagline || `Verified travel landmarks and regional attractions across ${primary.district_name}.`}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to={`/planner?destination=${encodeURIComponent(primary.district_name)}`}>
            <Button variant="secondary">
              <Sparkles className="h-4 w-4" /> Plan Trip to {primary.district_name}
            </Button>
          </Link>
          <Link to={`/explore?q=${encodeURIComponent(primary.district_name)}`}>
            <Button
              variant="outline"
              className="border-white/30 bg-white/10 text-white hover:border-[#D5A65B] hover:bg-white/20 hover:text-white"
            >
              Browse Related Destinations
            </Button>
          </Link>
        </div>
      </Card>

      {/* Famous Places & District Map */}
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-6">
          <h2 className="font-editorial text-2xl font-bold text-[#102C25]">
            Famous Places &amp; Highlights ({primary.famous_places.length})
          </h2>
          {primary.famous_places.map((fp) => (
            <Card key={fp.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  {fp.is_primary_famous && (
                    <Badge tone="gold" className="mb-1.5">★ Top Landmark in {primary.district_name}</Badge>
                  )}
                  <h3 className="font-editorial text-lg font-bold text-[#102C25]">{fp.name}</h3>
                  {fp.subtitle && <div className="text-xs text-[#777F79]">{fp.subtitle}</div>}
                </div>
                <Badge tone="forest" className="capitalize">{fp.kind.replace('_', ' ')}</Badge>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[#222B29]">{fp.description}</p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {fp.latitude != null && fp.longitude != null && (
                  <Button size="sm" variant="outline" onClick={() => setFocusedId(fp.id)}>
                    <MapPin className="h-3.5 w-3.5" /> Focus Pin
                  </Button>
                )}
                {fp.destination_slug && (
                  <Link to={`/destinations/${fp.destination_slug}`}>
                    <Button size="sm" variant="primary">
                      Open Guide <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                )}
              </div>
            </Card>
          ))}
        </div>

        <div className="lg:col-span-6">
          <Card className="sticky top-24 p-4">
            <h3 className="mb-3 font-bold text-[#102C25]">District Coordinate Map</h3>
            <IndiaLeafletMap markers={markers} focusedId={focusedId} heightClass="h-[460px]" />
          </Card>
        </div>
      </div>
    </div>
  );
}
