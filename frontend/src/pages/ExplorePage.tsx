import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Compass, Filter, List, Map as MapIcon, LocateFixed, Search, X } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { Category, DestinationSummary, District, StateSummary } from '../types';
import { DestinationCard } from '../components/DestinationCard';
import { IndiaLeafletMap, type MapMarkerPoint } from '../components/map/IndiaLeafletMap';
import { Badge, Button, Card, CardGridSkeleton, EmptyState, ErrorBanner } from '../components/ui';
import { haversineKm } from '../utils/geo';

export function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { notify } = useToast();

  const [states, setStates] = useState<StateSummary[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [destinations, setDestinations] = useState<DestinationSummary[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'map'>('grid');

  const [stateFilter, setStateFilter] = useState(searchParams.get('state') || '');
  const [districtFilter, setDistrictFilter] = useState(searchParams.get('district') || '');
  const [categoryFilter, setCategoryFilter] = useState(searchParams.get('category') || '');
  const [budgetFilter, setBudgetFilter] = useState(searchParams.get('budget') || '');
  const [seasonFilter, setSeasonFilter] = useState(searchParams.get('season') || '');
  const [queryText, setQueryText] = useState(searchParams.get('q') || '');
  const [sortBy, setSortBy] = useState(searchParams.get('sort_by') || 'popularity');

  useEffect(() => {
    Promise.all([api.getStates(), api.getCategories()])
      .then(([st, cats]) => {
        setStates(st);
        setCategories(cats);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) {
      setSavedIds(new Set());
      return;
    }
    api.getSavedDestinations()
      .then((rows) => setSavedIds(new Set(rows.map((r) => r.destination_id))))
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!stateFilter) {
      setDistricts([]);
      setDistrictFilter('');
      return;
    }
    api.getDistricts(stateFilter)
      .then(setDistricts)
      .catch(() => setDistricts([]));
  }, [stateFilter]);

  const fetchResults = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getDestinations({
        state: stateFilter || undefined,
        district: districtFilter || undefined,
        category: categoryFilter || undefined,
        budget_tier: budgetFilter || undefined,
        season: seasonFilter || undefined,
        q: queryText || undefined,
        sort_by: sortBy,
        limit: 60,
      });
      setDestinations(res.items);
      setTotal(res.total);
    } catch (err: any) {
      setError(err.message || 'Failed to load destinations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const nextParams = new URLSearchParams();
    if (stateFilter) nextParams.set('state', stateFilter);
    if (districtFilter) nextParams.set('district', districtFilter);
    if (categoryFilter) nextParams.set('category', categoryFilter);
    if (budgetFilter) nextParams.set('budget', budgetFilter);
    if (seasonFilter) nextParams.set('season', seasonFilter);
    if (queryText) nextParams.set('q', queryText);
    if (sortBy !== 'popularity') nextParams.set('sort_by', sortBy);
    setSearchParams(nextParams, { replace: true });
    void fetchResults();
  }, [stateFilter, districtFilter, categoryFilter, budgetFilter, seasonFilter, queryText, sortBy]);

  const handleToggleSave = async (destId: string) => {
    if (!user) {
      notify('Please sign in to save favourite destinations.', 'warning');
      return;
    }
    try {
      if (savedIds.has(destId)) {
        await api.removeSavedDestination(destId);
        setSavedIds((prev) => {
          const next = new Set(prev);
          next.delete(destId);
          return next;
        });
        notify('Removed from saved destinations.', 'info');
      } else {
        await api.saveDestination(destId, true);
        setSavedIds((prev) => new Set(prev).add(destId));
        notify('Saved to your travel dashboard!', 'success');
      }
    } catch (err: any) {
      notify(err.message || 'Could not update bookmark.', 'error');
    }
  };

  const handleNearMe = () => {
    if (!navigator.geolocation) {
      notify('Geolocation is not supported by your browser.', 'warning');
      return;
    }
    notify('Locating nearest Indian state & destinations...', 'info');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        let nearestState: StateSummary | null = null;
        let minDist = Infinity;
        for (const st of states) {
          if (st.latitude != null && st.longitude != null) {
            const d = haversineKm(latitude, longitude, st.latitude, st.longitude);
            if (d < minDist) {
              minDist = d;
              nearestState = st;
            }
          }
        }
        if (nearestState) {
          setStateFilter(nearestState.slug);
          notify(`Filtered near ${nearestState.name} (~${Math.round(minDist)} km).`, 'success');
        }
      },
      () => notify('Location permission denied. Please choose a state manually.', 'warning'),
      { timeout: 10000 }
    );
  };

  const mapMarkers = useMemo<MapMarkerPoint[]>(() => {
    return destinations
      .filter((d) => d.latitude != null && d.longitude != null)
      .map((d, idx) => ({
        id: d.id,
        title: d.name,
        subtitle: `${d.state_name || ''} · ${d.category_name || ''}`,
        latitude: d.latitude!,
        longitude: d.longitude!,
        order: idx + 1,
      }));
  }, [destinations]);

  const unmappedCount = destinations.filter((d) => d.latitude == null || d.longitude == null).length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge tone="ocean">India → State/UT → District/City → Destination → Attraction</Badge>
          <h1 className="mt-2 text-3xl font-extrabold text-[#101B35]">Explore India</h1>
          <p className="mt-1 text-sm text-slate-600">
            Filter verified destinations across all 28 States and 8 Union Territories.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleNearMe}>
            <LocateFixed className="h-4 w-4 text-[#18A999]" />
            What&apos;s Near Me?
          </Button>
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'grid' ? 'bg-[#101B35] text-white' : 'text-slate-600'
              }`}
            >
              <List className="h-3.5 w-3.5" /> Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'map' ? 'bg-[#101B35] text-white' : 'text-slate-600'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" /> Map View
            </button>
          </div>
        </div>
      </div>

      {/* Filters Panel */}
      <Card className="mt-6 p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search destination, city, district, alias..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-8 text-sm focus:border-[#246BCE] focus:outline-none"
            />
            {queryText && (
              <button
                type="button"
                onClick={() => setQueryText('')}
                className="absolute right-2.5 top-3 text-slate-400 hover:text-slate-700"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            aria-label="Filter by State or Union Territory"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-[#246BCE] focus:outline-none"
          >
            <option value="">All 36 States &amp; UTs</option>
            {states.map((s) => (
              <option key={s.id} value={s.slug}>
                {s.name} ({s.territory_type === 'union_territory' ? 'UT' : s.code})
              </option>
            ))}
          </select>

          <select
            value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
            disabled={!stateFilter || districts.length === 0}
            aria-label="Filter by District"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm disabled:bg-slate-50 disabled:text-slate-400"
          >
            <option value="">{stateFilter ? `All Districts (${districts.length})` : 'Select a State first'}</option>
            {districts.map((d) => (
              <option key={d.id} value={d.slug}>
                {d.name} {d.local_name ? `(${d.local_name})` : ''}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by Category"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>{c.name}</option>
            ))}
          </select>

          <select
            value={budgetFilter}
            onChange={(e) => setBudgetFilter(e.target.value)}
            aria-label="Filter by Budget Tier"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
          >
            <option value="">Any Budget</option>
            <option value="budget">Budget Friendly</option>
            <option value="moderate">Moderate</option>
            <option value="luxury">Luxury / Premium</option>
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-500">
              <Filter className="h-3.5 w-3.5" /> Season:
            </span>
            {['', 'October', 'December', 'March', 'May'].map((m) => (
              <button
                key={m || 'any'}
                type="button"
                onClick={() => setSeasonFilter(m)}
                className={`rounded-full px-2.5 py-1 font-semibold ${
                  seasonFilter === m ? 'bg-[#18A999] text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {m || 'Any Season'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="font-semibold text-slate-500">{total} verified destination(s)</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort results"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-[#101B35]"
            >
              <option value="popularity">Sort: Popularity</option>
              <option value="name">Sort: Name (A–Z)</option>
              <option value="duration">Sort: Short Visits First</option>
            </select>
            {stateFilter && (
              <Link to={`/states/${stateFilter}`} className="font-semibold text-[#246BCE] hover:underline">
                Open State Guide →
              </Link>
            )}
          </div>
        </div>
      </Card>

      {/* Results Area */}
      <div className="mt-8">
        {error && <ErrorBanner message={error} onRetry={fetchResults} />}
        {loading ? (
          <CardGridSkeleton count={6} />
        ) : destinations.length === 0 ? (
          <EmptyState
            icon={<Compass className="h-6 w-6" />}
            title="No matching verified destinations found"
            description="Try clearing a filter or searching another state, district, or travel category."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setStateFilter('');
                  setDistrictFilter('');
                  setCategoryFilter('');
                  setBudgetFilter('');
                  setSeasonFilter('');
                  setQueryText('');
                }}
              >
                Reset All Filters
              </Button>
            }
          />
        ) : viewMode === 'map' ? (
          <div className="space-y-4">
            <IndiaLeafletMap markers={mapMarkers} heightClass="h-[540px]" />
            {unmappedCount > 0 && (
              <p className="text-xs text-slate-500">
                Note: {unmappedCount} destination(s) without verified GIS coordinates are excluded from map pins.
              </p>
            )}
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {destinations.map((d) => (
              <DestinationCard
                key={d.id}
                destination={d}
                isSaved={savedIds.has(d.id)}
                onToggleSave={handleToggleSave}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

