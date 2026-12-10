import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  MapPin,
  Navigation,
  Plus,
  Route,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import type {
  DestinationSummary,
  DistrictSpotlight,
  FamousPlaceHighlight,
  RouteComputeResponse,
} from '../types';
import { IndiaLeafletMap, type MapMarkerPoint } from '../components/map/IndiaLeafletMap';
import { Badge, Button, Card } from '../components/ui';

interface RouteWaypoint {
  id: string;
  name: string;
  subtitle: string;
  latitude: number;
  longitude: number;
  slug?: string;
}

const SAMPLE_DISTRICTS = ['Madurai', 'Chengalpattu', 'Coimbatore', 'Ariyalur', 'Jaipur', 'Agra'];

export function InteractiveMapPage() {
  const { notify } = useToast();
  const [destinations, setDestinations] = useState<DestinationSummary[]>([]);
  const [waypoints, setWaypoints] = useState<RouteWaypoint[]>([]);
  const [transportMode, setTransportMode] = useState('car');
  const [optimizeOrder, setOptimizeOrder] = useState(true);
  const [routeResult, setRouteResult] = useState<RouteComputeResponse | null>(null);
  const [computing, setComputing] = useState(false);

  // Quick picker states
  const [pickSlug, setPickSlug] = useState('');
  const [placeFilter, setPlaceFilter] = useState('');

  // District search & famous place highlights state
  const [districtInput, setDistrictInput] = useState('');
  const [activeDistrictQuery, setActiveDistrictQuery] = useState('');
  const [spotlights, setSpotlights] = useState<DistrictSpotlight[]>([]);
  const [loadingDistrict, setLoadingDistrict] = useState(false);
  const [focusedMarkerId, setFocusedMarkerId] = useState<string | null>(null);
  const [focusHighlighted, setFocusHighlighted] = useState(false);

  useEffect(() => {
    api
      .getDestinations({ limit: 100 })
      .then((r) => {
        const items = Array.isArray(r?.items) ? r.items : [];
        const withCoords = items.filter((d) => d.latitude != null && d.longitude != null);
        setDestinations(withCoords);
        if (withCoords.length >= 2) {
          setWaypoints(
            withCoords.slice(0, 2).map((d) => ({
              id: d.id,
              name: d.name,
              subtitle: `${d.district_name ? `${d.district_name}, ` : ''}${d.state_name || ''}`,
              latitude: d.latitude!,
              longitude: d.longitude!,
              slug: d.slug,
            }))
          );
        }
      })
      .catch((err: any) => {
        notify(err.message || 'Unable to load destinations.', 'error');
      });
  }, []);

  const runDistrictSearch = async (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    setActiveDistrictQuery(trimmed);
    if (!trimmed) {
      setSpotlights([]);
      setFocusHighlighted(false);
      setFocusedMarkerId(null);
      return;
    }
    setLoadingDistrict(true);
    try {
      const results = await api.getDistrictHighlights(trimmed, 6);
      const list = Array.isArray(results) ? results : [];
      setSpotlights(list);
      const firstPin = list.flatMap((s) => s.famous_places).find((p) => p.latitude != null && p.longitude != null);
      if (firstPin) {
        setFocusHighlighted(true);
        setFocusedMarkerId(`hl-${firstPin.id}`);
      } else {
        setFocusHighlighted(false);
      }
    } catch (err: any) {
      notify(err.message || 'District search failed.', 'error');
    } finally {
      setLoadingDistrict(false);
    }
  };

  useEffect(() => {
    const trimmed = districtInput.trim();
    if (!trimmed) {
      if (activeDistrictQuery) {
        setSpotlights([]);
        setActiveDistrictQuery('');
        setFocusHighlighted(false);
        setFocusedMarkerId(null);
      }
      return;
    }
    const timer = setTimeout(() => {
      void runDistrictSearch(trimmed);
    }, 300);
    return () => clearTimeout(timer);
  }, [districtInput]);

  const addStop = (stop: RouteWaypoint) => {
    const already = waypoints.some(
      (w) =>
        w.id === stop.id ||
        (w.name.toLowerCase() === stop.name.toLowerCase() &&
          Math.abs(w.latitude - stop.latitude) < 0.001 &&
          Math.abs(w.longitude - stop.longitude) < 0.001)
    );
    if (already) return;
    setWaypoints((prev) => [...prev, stop]);
    setRouteResult(null);
    setFocusHighlighted(false);
  };

  const toggleDestination = (d: DestinationSummary) => {
    if (d.latitude == null || d.longitude == null) return;
    const exists = waypoints.some((w) => w.id === d.id);
    if (exists) {
      setWaypoints((prev) => prev.filter((w) => w.id !== d.id));
      setRouteResult(null);
    } else {
      addStop({
        id: d.id,
        name: d.name,
        subtitle: `${d.district_name ? `${d.district_name}, ` : ''}${d.state_name || ''}`,
        latitude: d.latitude,
        longitude: d.longitude,
        slug: d.slug,
      });
    }
  };

  const addHighlightToRoute = (fp: FamousPlaceHighlight) => {
    if (fp.latitude == null || fp.longitude == null) return;
    addStop({
      id: fp.id,
      name: fp.name,
      subtitle: fp.subtitle || `${fp.district_name || ''} · ${fp.state_name || ''}`,
      latitude: fp.latitude,
      longitude: fp.longitude,
      slug: fp.destination_slug || undefined,
    });
    notify(`Added "${fp.name}" to route stops.`, 'success');
  };

  const moveWaypoint = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= waypoints.length) return;
    setWaypoints((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(targetIdx, 0, item);
      return next;
    });
    setRouteResult(null);
  };

  const handleAddFromDropdown = () => {
    if (!pickSlug) return;
    const found = destinations.find((d) => d.slug === pickSlug);
    if (!found || found.latitude == null || found.longitude == null) return;
    addStop({
      id: found.id,
      name: found.name,
      subtitle: `${found.district_name ? `${found.district_name}, ` : ''}${found.state_name || ''}`,
      latitude: found.latitude,
      longitude: found.longitude,
      slug: found.slug,
    });
    setPickSlug('');
  };

  const orderedWaypoints = useMemo(() => {
    if (routeResult && routeResult.optimized_order.length === waypoints.length) {
      return routeResult.optimized_order.map((idx) => waypoints[idx]);
    }
    return waypoints;
  }, [waypoints, routeResult]);

  const highlightedPlaces = useMemo(
    () =>
      spotlights.flatMap((s) =>
        s.famous_places
          .filter((fp) => fp.latitude != null && fp.longitude != null)
          .map((fp) => ({ district: s, place: fp }))
      ),
    [spotlights]
  );

  const markers = useMemo<MapMarkerPoint[]>(() => {
    const pts: MapMarkerPoint[] = [];

    if (orderedWaypoints.length > 0) {
      orderedWaypoints.forEach((w, idx) => {
        pts.push({
          id: w.id,
          title: w.name,
          subtitle: `${w.subtitle ? `${w.subtitle} · ` : ''}Stop #${idx + 1}`,
          latitude: w.latitude,
          longitude: w.longitude,
          order: idx + 1,
          isRouteStop: true,
          metaTag: `Route Stop #${idx + 1}`,
          href: w.slug ? `/destinations/${w.slug}` : undefined,
        });
      });
    } else if (highlightedPlaces.length === 0) {
      destinations.forEach((d) => {
        pts.push({
          id: d.id,
          title: d.name,
          subtitle: `${d.district_name ? `${d.district_name}, ` : ''}${d.state_name || ''}`,
          latitude: d.latitude!,
          longitude: d.longitude!,
          href: `/destinations/${d.slug}`,
        });
      });
    }

    highlightedPlaces.forEach(({ district, place }) => {
      pts.push({
        id: `hl-${place.id}`,
        title: place.name,
        subtitle: place.subtitle || `${district.district_name}, ${district.state_name}`,
        latitude: place.latitude!,
        longitude: place.longitude!,
        badge: '★',
        color: '#D97706',
        isHighlighted: true,
        isRouteStop: false,
        metaTag: place.is_primary_famous
          ? `Famous in ${district.district_name}`
          : `${district.district_name} Highlight`,
        href: place.destination_slug ? `/destinations/${place.destination_slug}` : undefined,
      });
    });

    return pts;
  }, [orderedWaypoints, destinations, highlightedPlaces]);

  const filteredDestinations = useMemo(() => {
    const q = placeFilter.trim().toLowerCase();
    if (!q) return destinations;
    return destinations.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        (d.district_name || '').toLowerCase().includes(q) ||
        (d.city_name || '').toLowerCase().includes(q) ||
        (d.state_name || '').toLowerCase().includes(q) ||
        (d.state_code || '').toLowerCase().includes(q)
    );
  }, [destinations, placeFilter]);

  const handleComputeRoute = async () => {
    if (waypoints.length < 2) {
      notify('Select at least 2 places to compute a route.', 'warning');
      return;
    }
    setComputing(true);
    try {
      const res = await api.computeRoutes({
        waypoints: waypoints.map((d) => ({
          name: d.name,
          latitude: d.latitude,
          longitude: d.longitude,
        })),
        transport_mode: transportMode,
        optimize_waypoints: optimizeOrder,
      });
      setRouteResult(res);
      setFocusHighlighted(false);
    } catch (err: any) {
      notify(err.message || 'Route calculation failed.', 'error');
    } finally {
      setComputing(false);
    }
  };

  const gmapsDirUrl = useMemo(() => {
    if (orderedWaypoints.length < 2) return '#';
    const origin = `${orderedWaypoints[0].latitude},${orderedWaypoints[0].longitude}`;
    const dest = `${orderedWaypoints[orderedWaypoints.length - 1].latitude},${orderedWaypoints[orderedWaypoints.length - 1].longitude}`;
    const wp = orderedWaypoints
      .slice(1, -1)
      .map((d) => `${d.latitude},${d.longitude}`)
      .join('|');
    return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${dest}${wp ? `&waypoints=${encodeURIComponent(wp)}` : ''}`;
  }, [orderedWaypoints]);

  const isStopInRoute = (id: string) => waypoints.some((w) => w.id === id);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6">
      <div>
        <Badge tone="ocean">Google Maps Routes Interface &amp; OpenStreetMap</Badge>
        <h1 className="mt-2 text-3xl font-extrabold text-[#101B35]">Interactive India Travel Map</h1>
        <p className="mt-1 text-sm text-slate-600">
          Search any district to highlight its famous places, select multiple stops, and compute authentic multi-destination routes.
        </p>
      </div>

      {/* District Search & Famous Place Highlighter */}
      <Card className="p-4 sm:p-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runDistrictSearch(districtInput);
          }}
          className="flex flex-col gap-3 sm:flex-row sm:items-center"
        >
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={districtInput}
              onChange={(e) => setDistrictInput(e.target.value)}
              placeholder="Enter district name to highlight famous places (e.g. Madurai, Chengalpattu, Ariyalur, Coimbatore, Jaipur)..."
              aria-label="Search district famous places"
              className="w-full rounded-xl border border-slate-200 bg-[#FAF8F2]/60 py-2 pl-9 pr-8 text-sm text-[#101B35] focus:border-[#246BCE] focus:bg-white focus:outline-none"
            />
            {districtInput && (
              <button
                type="button"
                onClick={() => {
                  setDistrictInput('');
                  void runDistrictSearch('');
                }}
                aria-label="Clear district search"
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <Button type="submit" size="md" className="shrink-0" disabled={loadingDistrict}>
            <Sparkles className="h-4 w-4" />
            {loadingDistrict ? 'Searching...' : 'Highlight District'}
          </Button>
        </form>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-semibold text-slate-500">Quick districts:</span>
          {SAMPLE_DISTRICTS.map((dist) => (
            <button
              key={dist}
              type="button"
              onClick={() => {
                setDistrictInput(dist);
                void runDistrictSearch(dist);
              }}
              className={`rounded-full px-2.5 py-1 font-semibold transition-colors ${
                activeDistrictQuery.toLowerCase() === dist.toLowerCase()
                  ? 'bg-amber-500 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-amber-100 hover:text-amber-900'
              }`}
            >
              {dist}
            </button>
          ))}
        </div>

        {activeDistrictQuery && !loadingDistrict && spotlights.length === 0 && (
          <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
            No matching district highlights found for &ldquo;{activeDistrictQuery}&rdquo;. Try another district or city name.
          </div>
        )}

        {spotlights.length > 0 && (
          <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-700">
                <Sparkles className="h-4 w-4" />
                <span>Highlighted Famous Places in Matching Districts</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDistrictInput('');
                  void runDistrictSearch('');
                }}
                className="text-xs font-semibold text-slate-500 hover:text-[#101B35]"
              >
                Clear Highlights
              </button>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {spotlights.map((spot) => (
                <div
                  key={`${spot.state_code || spot.state_name}-${spot.district_slug}`}
                  className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#101B35]">
                        {spot.district_name} District · <span className="text-[#246BCE]">{spot.state_name}</span>
                      </div>
                      {spot.tagline && <p className="mt-0.5 text-xs text-slate-600">{spot.tagline}</p>}
                    </div>
                    <Badge tone="amber">{spot.famous_places.length} spots</Badge>
                  </div>

                  <div className="mt-2.5 space-y-2">
                    {spot.famous_places.map((fp) => {
                      const inRoute = isStopInRoute(fp.id);
                      return (
                        <div
                          key={fp.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-white bg-white px-2.5 py-2 shadow-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {fp.is_primary_famous && (
                                <span className="inline-flex items-center rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                                  ★ Famous
                                </span>
                              )}
                              <span className="truncate text-xs font-bold text-[#101B35]">{fp.name}</span>
                            </div>
                            {fp.subtitle && <div className="truncate text-[11px] text-slate-500">{fp.subtitle}</div>}
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {fp.latitude != null && fp.longitude != null && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFocusHighlighted(true);
                                    setFocusedMarkerId(`hl-${fp.id}`);
                                  }}
                                  className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-amber-400 hover:text-amber-800"
                                  title="Zoom and highlight on map"
                                >
                                  <MapPin className="inline h-3 w-3" /> Pin
                                </button>
                                <button
                                  type="button"
                                  onClick={() => addHighlightToRoute(fp)}
                                  disabled={inRoute}
                                  className={`rounded-lg px-2 py-1 text-[11px] font-bold transition-colors ${
                                    inRoute
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-[#101B35] text-white hover:bg-[#246BCE]'
                                  }`}
                                >
                                  {inRoute ? '✓ Added' : '+ Route'}
                                </button>
                              </>
                            )}
                            {fp.destination_slug && (
                              <Link
                                to={`/destinations/${fp.destination_slug}`}
                                className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-[#246BCE] hover:bg-[#246BCE]/5"
                              >
                                Guide
                              </Link>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="min-w-0 space-y-4 overflow-hidden p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-[#101B35]">Multi-Destination Route Builder</h2>
            {waypoints.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setWaypoints([]);
                  setRouteResult(null);
                }}
                className="text-xs font-semibold text-slate-500 hover:text-rose-600"
              >
                Clear ({waypoints.length})
              </button>
            )}
          </div>

          {/* Dropdown quick add (properly constrained with min-w-0 so Add button never overflows) */}
          <div className="flex min-w-0 items-center gap-2">
            <select
              value={pickSlug}
              onChange={(e) => setPickSlug(e.target.value)}
              aria-label="Choose destination to add"
              className="min-w-0 flex-1 truncate rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#101B35]"
            >
              <option value="">Choose destination to add...</option>
              {destinations.map((d) => (
                <option key={d.id} value={d.slug}>
                  {d.name} ({d.state_code})
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="secondary"
              onClick={handleAddFromDropdown}
              disabled={!pickSlug}
              className="shrink-0"
              aria-label="Add selected destination"
            >
              <Plus className="h-4 w-4" /> Add
            </Button>
          </div>

          {/* Clickable multi-select destination checklist */}
          <div className="rounded-xl border border-slate-200 bg-[#FAF8F2]/60 p-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={placeFilter}
                onChange={(e) => setPlaceFilter(e.target.value)}
                placeholder="Filter destinations or districts to multi-select..."
                aria-label="Filter destinations to multi-select"
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2 text-xs text-[#101B35]"
              />
            </div>
            <div className="mt-2 max-h-44 space-y-1 overflow-y-auto pr-1">
              {filteredDestinations.map((d) => {
                const selected = isStopInRoute(d.id);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => toggleDestination(d)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                      selected
                        ? 'bg-[#246BCE]/10 font-semibold text-[#101B35] ring-1 ring-[#246BCE]/30'
                        : 'bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="min-w-0 flex-1 truncate">
                      {d.name}
                      <span className="ml-1 text-[11px] font-normal text-slate-500">
                        ({d.district_name || d.state_code})
                      </span>
                    </span>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-bold ${
                        selected ? 'bg-[#246BCE] text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {selected ? (
                        <>
                          <Check className="h-3 w-3" /> Added
                        </>
                      ) : (
                        <>
                          <Plus className="h-3 w-3" /> Add
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
              {filteredDestinations.length === 0 && (
                <div className="py-3 text-center text-xs text-slate-500">No destinations match &ldquo;{placeFilter}&rdquo;.</div>
              )}
            </div>
          </div>

          {/* Active Route Stops */}
          <div className="space-y-1.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Selected Route Stops ({waypoints.length})
            </div>
            {waypoints.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-500">
                Select 2 or more places above (or click &ldquo;+ Route&rdquo; on any district highlight) to build a route.
              </div>
            ) : (
              waypoints.map((d, idx) => (
                <div key={d.id} className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF8F2] px-3 py-2 text-sm">
                  <div className="min-w-0 flex-1 truncate">
                    <span className="mr-2 font-bold text-[#246BCE]">#{idx + 1}</span>
                    <span className="font-semibold text-[#101B35]">{d.name}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveWaypoint(idx, -1)}
                      disabled={idx === 0}
                      className="rounded p-1 text-slate-400 hover:bg-white hover:text-[#101B35] disabled:opacity-30"
                      aria-label={`Move ${d.name} up`}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveWaypoint(idx, 1)}
                      disabled={idx === waypoints.length - 1}
                      className="rounded p-1 text-slate-400 hover:bg-white hover:text-[#101B35] disabled:opacity-30"
                      aria-label={`Move ${d.name} down`}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setWaypoints((prev) => prev.filter((s) => s.id !== d.id));
                        setRouteResult(null);
                      }}
                      className="rounded p-1 text-slate-400 hover:bg-white hover:text-rose-600"
                      aria-label={`Remove ${d.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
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
            <Button onClick={handleComputeRoute} disabled={computing || waypoints.length < 2} className="flex-1">
              <Route className="h-4 w-4" /> {computing ? 'Computing...' : 'Compute Route'}
            </Button>
            {waypoints.length >= 2 && (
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
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-bold text-[#101B35]">Provider: {routeResult.route_provider}</span>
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
                  <div key={i} className="flex justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5">
                    <span className="truncate">{seg.origin_name} → {seg.target_name}</span>
                    <strong className="shrink-0">{seg.distance_km} km</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card className="min-w-0 space-y-3 p-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <span className="inline-block h-3 w-3 rounded-full bg-[#246BCE]" /> Route Stops ({orderedWaypoints.length})
              </span>
              {highlightedPlaces.length > 0 && (
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700">
                  <span className="inline-block h-3 w-3 rounded-full bg-amber-600" /> District Famous Places ({highlightedPlaces.length})
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-500">Click any pin on the map to view details or add to route</span>
          </div>
          <IndiaLeafletMap
            markers={markers}
            connectRoute={orderedWaypoints.length > 1}
            heightClass="h-[580px]"
            focusedId={focusedMarkerId}
            focusHighlighted={focusHighlighted}
            onAddWaypoint={(pt) => {
              addStop({
                id: pt.id.replace(/^hl-/, ''),
                name: pt.title,
                subtitle: pt.subtitle || '',
                latitude: pt.latitude,
                longitude: pt.longitude,
              });
              notify(`Added "${pt.title}" to route stops.`, 'success');
            }}
          />
        </Card>
      </div>
    </div>
  );
}
