import React, { useEffect, useMemo, useState } from 'react';
import { Navigation, Route, Plus, Trash2, AlertCircle } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import type { DestinationSummary, RouteComputeResponse } from '../types';
import { IndiaLeafletMap, type MapMarkerPoint } from '../components/map/IndiaLeafletMap';
import { Badge, Button, Card } from '../components/ui';

export function InteractiveMapPage() {
  const { notify } = useToast();
  const [destinations, setDestinations] = useState<DestinationSummary[]>([]);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([]);
  const [transportMode, setTransportMode] = useState('car');
  const [optimizeOrder, setOptimizeOrder] = useState(true);
  const [routeResult, setRouteResult] = useState<RouteComputeResponse | null>(null);
  const [computing, setComputing] = useState(false);
  const [pickSlug, setPickSlug] = useState('');

  useEffect(() => {
    api.getDestinations({ limit: 100 }).then((r) => {
      const withCoords = r.items.filter((d) => d.latitude != null && d.longitude != null);
      setDestinations(withCoords);
      if (withCoords.length >= 2) {
        setSelectedSlugs([withCoords[0].slug, withCoords[1].slug]);
      }
    });
  }, []);

  const selectedDests = useMemo(
    () =>
      selectedSlugs
        .map((sl) => destinations.find((d) => d.slug === sl))
        .filter((d): d is DestinationSummary => Boolean(d)),
    [selectedSlugs, destinations]
  );

  const markers = useMemo<MapMarkerPoint[]>(() => {
    const ordered =
      routeResult && routeResult.optimized_order.length === selectedDests.length
        ? routeResult.optimized_order.map((idx) => selectedDests[idx])
        : selectedDests;

    if (ordered.length > 0) {
      return ordered.map((d, idx) => ({
        id: d.id,
        title: d.name,
        subtitle: `${d.state_name || ''} · Stop ${idx + 1}`,
        latitude: d.latitude!,
        longitude: d.longitude!,
        order: idx + 1,
      }));
    }
    return destinations.map((d) => ({
      id: d.id,
      title: d.name,
      subtitle: d.state_name || '',
      latitude: d.latitude!,
      longitude: d.longitude!,
    }));
  }, [selectedDests, destinations, routeResult]);

  const handleAddWaypoint = () => {
    if (!pickSlug || selectedSlugs.includes(pickSlug)) return;
    setSelectedSlugs((prev) => [...prev, pickSlug]);
    setRouteResult(null);
  };

  const handleComputeRoute = async () => {
    if (selectedDests.length < 2) {
      notify('Select at least 2 destinations to compute a route.', 'warning');
      return;
    }
    setComputing(true);
    try {
      const res = await api.computeRoutes({
        waypoints: selectedDests.map((d) => ({
          name: d.name,
          latitude: d.latitude!,
          longitude: d.longitude!,
        })),
        transport_mode: transportMode,
        optimize_waypoints: optimizeOrder,
      });
      setRouteResult(res);
    } catch (err: any) {
      notify(err.message || 'Route calculation failed.', 'error');
    } finally {
      setComputing(false);
    }
  };

  const gmapsDirUrl = useMemo(() => {
    if (selectedDests.length < 2) return '#';
    const origin = `${selectedDests[0].latitude},${selectedDests[0].longitude}`;
    const dest = `${selectedDests[selectedDests.length - 1].latitude},${selectedDests[selectedDests.length - 1].longitude}`;
    const wp = selectedDests
      .slice(1, -1)
      .map((d) => `${d.latitude},${d.longitude}`)
      .join('|');
    return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${dest}${wp ? `&waypoints=${encodeURIComponent(wp)}` : ''}`;
  }, [selectedDests]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6">
      <div>
        <Badge tone="ocean">Google Maps Routes Interface &amp; OpenStreetMap</Badge>
        <h1 className="mt-2 text-3xl font-extrabold text-[#101B35]">Interactive India Travel Map</h1>
        <p className="mt-1 text-sm text-slate-600">
          Visualize verified destinations, optimize multi-destination routes, and inspect authentic route distances.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="space-y-4 p-5 lg:col-span-4">
          <h2 className="font-bold text-[#101B35]">Multi-Destination Route Builder</h2>
          <div className="flex gap-2">
            <select
              value={pickSlug}
              onChange={(e) => setPickSlug(e.target.value)}
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">Choose destination to add...</option>
              {destinations.map((d) => (
                <option key={d.id} value={d.slug}>
                  {d.name} ({d.state_code})
                </option>
              ))}
            </select>
            <Button size="sm" variant="secondary" onClick={handleAddWaypoint}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>

          <div className="space-y-2">
            {selectedDests.map((d, idx) => (
              <div key={d.id} className="flex items-center justify-between rounded-xl bg-[#FAF8F2] px-3 py-2 text-sm">
                <div>
                  <span className="mr-2 font-bold text-[#246BCE]">#{idx + 1}</span>
                  <span className="font-semibold text-[#101B35]">{d.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSlugs((prev) => prev.filter((s) => s !== d.slug));
                    setRouteResult(null);
                  }}
                  className="text-slate-400 hover:text-rose-600"
                  aria-label="Remove waypoint"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-slate-600">Mode</label>
              <select
                value={transportMode}
                onChange={(e) => setTransportMode(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="car">Car / Drive</option>
                <option value="bike">Two-Wheeler / Bike</option>
                <option value="bus">Bus / Transit</option>
                <option value="train">Train</option>
                <option value="flight">Flight</option>
              </select>
            </div>
            <label className="flex items-center gap-2 pt-5 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={optimizeOrder}
                onChange={(e) => setOptimizeOrder(e.target.checked)}
              />
              Optimize waypoint order
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button onClick={handleComputeRoute} disabled={computing || selectedDests.length < 2} className="flex-1">
              <Route className="h-4 w-4" /> {computing ? 'Computing...' : 'Compute Route'}
            </Button>
            {selectedDests.length >= 2 && (
              <a
                href={gmapsDirUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-[#101B35] hover:border-[#246BCE]"
              >
                <Navigation className="h-4 w-4 text-[#246BCE]" /> Google Maps
              </a>
            )}
          </div>

          {routeResult && (
            <div className="space-y-3 border-t border-slate-100 pt-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#101B35]">Provider: {routeResult.route_provider}</span>
                <Badge tone={routeResult.is_verified_road_route ? 'teal' : 'amber'}>
                  {routeResult.is_verified_road_route ? 'Live Road Route' : 'Geodesic Reference'}
                </Badge>
              </div>
              <div className="text-sm font-bold text-[#101B35]">
                Total Distance: {routeResult.total_distance_km} km
                {routeResult.total_duration_minutes != null && ` · Est. ${routeResult.total_duration_minutes} mins`}
              </div>
              {routeResult.notice && (
                <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-2.5 text-amber-900">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>{routeResult.notice}</span>
                </div>
              )}
              <div className="space-y-1.5">
                {routeResult.segments.map((seg, i) => (
                  <div key={i} className="flex justify-between rounded-lg bg-slate-50 px-2.5 py-1.5">
                    <span>{seg.origin_name} → {seg.target_name}</span>
                    <strong>{seg.distance_km} km</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card className="p-4 lg:col-span-8">
          <IndiaLeafletMap markers={markers} connectRoute={selectedDests.length > 1} heightClass="h-[560px]" />
        </Card>
      </div>
    </div>
  );
}

