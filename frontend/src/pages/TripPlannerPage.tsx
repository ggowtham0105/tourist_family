import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Sparkles,
  LocateFixed,
  RefreshCw,
  Trash2,
  Plus,
  Save,
  Share2,
  Copy,
  Download,
  FileText,
  Printer,
  QrCode,
  AlertTriangle,
  MapPin,
  Clock,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import type { DestinationSummary, ItineraryStop, TravelPlan, WeatherResponse } from '../types';
import { IndiaLeafletMap, type MapMarkerPoint } from '../components/map/IndiaLeafletMap';
import { Badge, Button, Card, ErrorBanner, Modal } from '../components/ui';
import { formatINR } from '../utils/geo';

const TRANSPORT_OPTIONS = [
  { id: 'car', label: 'Car / Cab' },
  { id: 'bike', label: 'Bike' },
  { id: 'bus', label: 'Bus' },
  { id: 'train', label: 'Train' },
  { id: 'flight', label: 'Flight' },
  { id: 'public_transport', label: 'Public Transport' },
];

const INTEREST_OPTIONS = [
  'adventure', 'nature', 'history', 'temples', 'beaches', 'food', 'shopping', 'wildlife', 'family',
];

const PROGRESS_STAGES = [
  'Researching verified destinations...',
  'Checking attractions & seasonal notices...',
  'Sequencing morning, afternoon & evening stops...',
  'Calculating route distances & optimization...',
  'Computing deterministic INR budget breakdown...',
  'Attaching safety & permit advisories...',
  'Finalizing validated itinerary!',
];

export function TripPlannerPage() {
  const { slug, district, id } = useParams<{ slug?: string; district?: string; id?: string }>();
  const [searchParams] = useSearchParams();
  const { notify } = useToast();

  const [destinations, setDestinations] = useState<DestinationSummary[]>([]);
  const [startingLocation, setStartingLocation] = useState('Chennai Central');
  const [destinationInput, setDestinationInput] = useState(searchParams.get('destination') || 'Madurai');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 8);
    return d.toISOString().slice(0, 10);
  });
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [travelGroup, setTravelGroup] = useState<'family' | 'friends' | 'solo' | 'couple'>('family');
  const [hoursPerDay, setHoursPerDay] = useState(8);
  const [totalBudget, setTotalBudget] = useState('');
  const [budgetTier, setBudgetTier] = useState<'budget' | 'moderate' | 'luxury'>('moderate');
  const [transportMode, setTransportMode] = useState('car');
  const [accommodationPref, setAccommodationPref] = useState('midrange_hotel');
  const [interests, setInterests] = useState<string[]>(['history', 'temples', 'food', 'family']);
  const [language, setLanguage] = useState<'en' | 'ta'>('en');

  const [generating, setGenerating] = useState(false);
  const [stageIdx, setStageIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<TravelPlan | null>(null);
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [activeDayIdx, setActiveDayIdx] = useState(0);
  const [focusedStopId, setFocusedStopId] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);

  const [newStopTitle, setNewStopTitle] = useState('');
  const [newStopSlot, setNewStopSlot] = useState<'morning' | 'afternoon' | 'evening'>('afternoon');

  useEffect(() => {
    api.getDestinations({ limit: 100 }).then((r) => setDestinations(r.items)).catch(() => {});
  }, []);

  // Hydrate shared trip if loaded at /guide/:slug or /guide/:district/:id or ?trip=...
  useEffect(() => {
    const targetRef = slug || id || searchParams.get('trip');
    if (!targetRef) return;
    api.getTrip(targetRef)
      .then((loaded) => {
        setPlan(loaded);
        setActiveDayIdx(0);
      })
      .catch(() => {
        if (district) setDestinationInput(district);
      });
  }, [slug, district, id, searchParams]);

  const toggleInterest = (val: string) => {
    setInterests((prev) => (prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]));
  };

  const detectStartGPS = () => {
    if (!navigator.geolocation) {
      notify('Geolocation unavailable in this browser.', 'warning');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setStartingLocation(`${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`);
        notify('Starting GPS coordinates filled.', 'success');
      },
      () => notify('Location permission denied.', 'warning')
    );
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setGenerating(true);
    setStageIdx(0);
    const timer = window.setInterval(() => {
      setStageIdx((prev) => (prev < 5 ? prev + 1 : prev));
    }, 900);

    try {
      const mergedInterests =
        travelGroup === 'family' && !interests.includes('family')
          ? [...interests, 'family']
          : interests;
      const res = await api.generateTrip({
        starting_location: startingLocation,
        destination: destinationInput,
        start_date: startDate,
        end_date: endDate,
        adults: travelGroup === 'solo' ? 1 : adults,
        children: travelGroup === 'solo' ? 0 : children,
        total_budget: totalBudget ? Number(totalBudget) : null,
        budget_tier: budgetTier,
        transport_mode: transportMode,
        accommodation_preference: accommodationPref,
        travel_interests: mergedInterests,
        preferred_language: language,
        available_hours_per_day: hoursPerDay,
      });
      setStageIdx(6);
      setPlan(res.trip);
      setWeather(res.weather_summary || null);
      setActiveDayIdx(0);
      window.history.replaceState({}, '', `/guide/${res.trip.share_slug}`);
      notify('Verified itinerary generated!', 'success');
    } catch (err: any) {
      setError(err.message || 'Itinerary generation failed.');
    } finally {
      window.clearInterval(timer);
      setGenerating(false);
    }
  };

  const activeDay = plan?.days?.[activeDayIdx] || null;

  const dayMarkers = useMemo<MapMarkerPoint[]>(() => {
    if (!activeDay) return [];
    return activeDay.stops
      .filter((s) => s.is_verified_coords && s.latitude != null && s.longitude != null)
      .map((s, idx) => ({
        id: s.id,
        title: `${s.time_slot.toUpperCase()}: ${s.title}`,
        subtitle: `${s.duration_minutes || 60} mins`,
        latitude: s.latitude!,
        longitude: s.longitude!,
        order: idx + 1,
      }));
  }, [activeDay]);

  const unmappedStops = useMemo(
    () => (activeDay ? activeDay.stops.filter((s) => !s.is_verified_coords || s.latitude == null) : []),
    [activeDay]
  );

  const handleRegenerateDay = async (dayNumber: number) => {
    if (!plan) return;
    try {
      const updated = await api.regenerateTripDay(plan.id, dayNumber);
      setPlan(updated);
      notify(`Day ${dayNumber} refreshed from verified attractions.`, 'success');
    } catch (err: any) {
      notify(err.message || 'Could not regenerate day.', 'error');
    }
  };

  const persistEditedDays = async (nextDays: TravelPlan['days']) => {
    if (!plan) return;
    try {
      const updated = await api.updateTrip(plan.id, {
        title: plan.title,
        is_public: plan.is_public,
        days: nextDays.map((d) => ({
          day_number: d.day_number,
          trip_date: d.trip_date,
          theme: d.theme,
          notes: d.notes,
          stops: d.stops.map((s, idx) => ({
            attraction_id: s.attraction_id,
            destination_id: s.destination_id,
            stop_order: idx + 1,
            time_slot: s.time_slot,
            title: s.title,
            category: s.category,
            description: s.description,
            duration_minutes: s.duration_minutes,
            travel_from_prev_km: s.travel_from_prev_km,
            travel_from_prev_minutes: s.travel_from_prev_minutes,
            transport_mode: s.transport_mode,
            latitude: s.latitude,
            longitude: s.longitude,
            is_verified_coords: s.is_verified_coords,
            estimated_cost_inr: s.estimated_cost_inr,
            notes: s.notes,
          })),
        })),
      });
      setPlan(updated);
      notify('Itinerary changes saved.', 'success');
    } catch (err: any) {
      notify(err.message || 'Could not save itinerary changes.', 'error');
    }
  };

  const handleRemoveStop = (stopId: string) => {
    if (!plan || !activeDay) return;
    const nextDays = plan.days.map((d, idx) =>
      idx === activeDayIdx ? { ...d, stops: d.stops.filter((s) => s.id !== stopId) } : d
    );
    void persistEditedDays(nextDays);
  };

  const handleAddStop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!plan || !activeDay || !newStopTitle.trim()) return;
    const fakeStop: ItineraryStop = {
      id: `temp-${Date.now()}`,
      itinerary_day_id: activeDay.id,
      stop_order: activeDay.stops.length + 1,
      time_slot: newStopSlot,
      title: newStopTitle.trim(),
      category: 'Custom Stop',
      description: 'Traveler-added custom destination stop.',
      duration_minutes: 90,
      is_verified_coords: false,
      is_completed: false,
    };
    const nextDays = plan.days.map((d, idx) =>
      idx === activeDayIdx ? { ...d, stops: [...d.stops, fakeStop] } : d
    );
    setNewStopTitle('');
    void persistEditedDays(nextDays);
  };

  const shareUrl = plan ? `${window.location.origin}/guide/${plan.share_slug}` : window.location.href;

  const handleCopyShare = async () => {
    await navigator.clipboard.writeText(shareUrl);
    notify('Shareable trip link copied!', 'success');
  };

  const buildItineraryMarkdown = (trip: TravelPlan): string => {
    const lines: string[] = [
      `# ${trip.title}`,
      '',
      `- **From:** ${trip.starting_location}`,
      `- **Dates:** ${trip.start_date} to ${trip.end_date} (${trip.duration_days} days)`,
      `- **Travelers:** ${trip.adults} Adults${trip.children ? `, ${trip.children} Children` : ''}`,
      `- **Transport:** ${trip.transport_mode.replace('_', ' ')} | **Budget Tier:** ${trip.budget_tier}`,
      `- **Share Link:** ${shareUrl}`,
      '',
    ];
    if (trip.why_this_route) {
      lines.push(`## Route & Pacing Rationale`, '', trip.why_this_route, '');
    }
    if (trip.estimated_budget_json?.categories) {
      lines.push(`## Estimated Budget Breakdown (INR)`);
      Object.entries(trip.estimated_budget_json.categories).forEach(([cat, val]) => {
        lines.push(`- **${cat.replace('_', ' ')}:** ${formatINR(val)}`);
      });
      lines.push(`- **Estimated Total:** ${formatINR(trip.estimated_budget_json.total_inr)}`, '');
    }
    trip.days.forEach((day) => {
      lines.push(`## Day ${day.day_number}${day.theme ? ` — ${day.theme}` : ''}${day.trip_date ? ` (${day.trip_date})` : ''}`);
      day.stops.forEach((stop) => {
        lines.push(
          `- **${stop.time_slot.toUpperCase()} · ${stop.title}** (${stop.duration_minutes || 60} mins)${stop.description ? `: ${stop.description}` : ''}`
        );
      });
      lines.push('');
    });
    if (trip.warnings?.length) {
      lines.push(`## Travel Notices & Advisories`);
      trip.warnings.forEach((w) => lines.push(`- ${w}`));
    }
    return lines.join('\n');
  };

  const handleCopyMarkdown = async () => {
    if (!plan) return;
    await navigator.clipboard.writeText(buildItineraryMarkdown(plan));
    notify('Formatted Markdown itinerary copied to clipboard!', 'success');
  };

  const handleDownloadMarkdown = () => {
    if (!plan) return;
    const md = buildItineraryMarkdown(plan);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(plan.share_slug || 'yatraverse-itinerary').replace(/[^a-z0-9-_]/gi, '_')}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify('Markdown itinerary downloaded (.md)!', 'success');
  };

  const handleShareNative = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: plan?.title || 'YatraVerse AI Trip', url: shareUrl });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await handleCopyShare();
  };

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-10 sm:px-6">
      <div className="no-print">
        <Badge tone="teal">CrewAI Multi-Agent Orchestration</Badge>
        <h1 className="mt-2 text-3xl font-extrabold text-[#101B35]">AI Trip Planner</h1>
        <p className="mt-1 text-sm text-slate-600">
          Plan personalized, verified day-wise itineraries across India with deterministic INR budgets and real route metrics.
        </p>
      </div>

      {/* Form Card */}
      <Card className="no-print p-6">
        <form onSubmit={handleGenerate} className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="text-xs font-bold text-slate-600">Starting Location</label>
              <div className="mt-1 flex gap-1.5">
                <input
                  type="text"
                  required
                  value={startingLocation}
                  onChange={(e) => setStartingLocation(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <Button type="button" variant="outline" size="sm" onClick={detectStartGPS} title="Use GPS">
                  <LocateFixed className="h-4 w-4 text-[#18A999]" />
                </Button>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600">Destination (India-wide)</label>
              <input
                type="text"
                required
                list="yv-dest-options"
                value={destinationInput}
                onChange={(e) => setDestinationInput(e.target.value)}
                placeholder="e.g. Madurai, Jaipur, Munnar, Ladakh..."
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <datalist id="yv-dest-options">
                {destinations.map((d) => (
                  <option key={d.id} value={d.name} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600">Travel Start Date</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600">Travel End Date</label>
              <input
                type="date"
                required
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="text-xs font-bold text-slate-600">Travel Group</label>
              <select
                value={travelGroup}
                onChange={(e) => {
                  const grp = e.target.value as 'family' | 'friends' | 'solo' | 'couple';
                  setTravelGroup(grp);
                  if (grp === 'solo') {
                    setAdults(1);
                    setChildren(0);
                  } else if (grp === 'couple') {
                    setAdults(2);
                    setChildren(0);
                  }
                }}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="family">Family</option>
                <option value="couple">Couple</option>
                <option value="friends">Friends</option>
                <option value="solo">Solo</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600">Adults</label>
              <input
                type="number"
                min={1}
                max={30}
                value={adults}
                onChange={(e) => setAdults(Math.max(1, Number(e.target.value)))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600">Children</label>
              <input
                type="number"
                min={0}
                max={20}
                value={children}
                onChange={(e) => setChildren(Math.max(0, Number(e.target.value)))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600">Daily Hours ({hoursPerDay}h)</label>
              <input
                type="number"
                min={2}
                max={16}
                step={1}
                value={hoursPerDay}
                onChange={(e) => setHoursPerDay(Math.min(16, Math.max(2, Number(e.target.value))))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-bold text-slate-600">Total Target Budget (INR, Optional)</label>
              <input
                type="number"
                min={0}
                placeholder="e.g. 25000"
                value={totalBudget}
                onChange={(e) => setTotalBudget(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600">Accommodation Preference</label>
              <select
                value={accommodationPref}
                onChange={(e) => setAccommodationPref(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="hostel">Backpacker Hostel</option>
                <option value="homestay">Local Homestay</option>
                <option value="midrange_hotel">Mid-Range Hotel</option>
                <option value="heritage_stay">Heritage Stay</option>
                <option value="luxury_resort">Luxury Resort</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600">Preferred Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'en' | 'ta')}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="en">English</option>
                <option value="ta">தமிழ் (Tamil)</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-slate-600">Transport Mode</label>
              <div className="mt-1.5 grid grid-cols-3 gap-2 sm:grid-cols-6">
                {TRANSPORT_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTransportMode(t.id)}
                    className={`rounded-xl border px-2 py-2 text-xs font-semibold transition ${
                      transportMode === t.id
                        ? 'border-[#246BCE] bg-[#246BCE]/10 text-[#246BCE]'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600">Budget Tier</label>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {(['budget', 'moderate', 'luxury'] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setBudgetTier(tier)}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold capitalize ${
                      budgetTier === tier
                        ? 'border-[#101B35] bg-[#101B35] text-white'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {tier}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-600">Travel Interests</label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {INTEREST_OPTIONS.map((tag) => {
                const active = interests.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleInterest(tag)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold capitalize transition ${
                      active
                        ? 'border-[#18A999] bg-[#18A999] text-white'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {tag === 'family' ? 'Family experiences' : tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
            <span className="text-xs text-slate-500">
              Grounded in verified database attractions, real route services, and deterministic INR calculations.
            </span>
            <Button type="submit" size="lg" disabled={generating}>
              <Sparkles className="h-4 w-4" />
              {generating ? 'Generating Multi-Agent Plan...' : 'Generate AI Itinerary'}
            </Button>
          </div>
        </form>
      </Card>

      {error && <ErrorBanner message={error} />}

      {/* 7-Stage Progress Display */}
      {generating && (
        <Card className="p-6">
          <h3 className="text-lg font-bold text-[#101B35]">Orchestrating Your India Itinerary...</h3>
          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full bg-gradient-to-r from-[#246BCE] to-[#18A999] transition-all duration-500"
              style={{ width: `${Math.round(((stageIdx + 1) / PROGRESS_STAGES.length) * 100)}%` }}
            />
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {PROGRESS_STAGES.map((label, i) => (
              <div
                key={label}
                className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
                  i < stageIdx
                    ? 'bg-emerald-50 text-emerald-700'
                    : i === stageIdx
                    ? 'bg-[#246BCE]/10 text-[#246BCE]'
                    : 'bg-slate-50 text-slate-400'
                }`}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Generated Itinerary Display */}
      {plan && !generating && (
        <div className="space-y-8">
          {/* Header & Actions */}
          <Card className="print-card p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="teal">{plan.verification_status}</Badge>
                  <Badge tone="ocean">{plan.duration_days} Days · {plan.adults} Adults{plan.children ? `, ${plan.children} Children` : ''}</Badge>
                  <Badge tone="slate">{plan.transport_mode.replace('_', ' ')}</Badge>
                </div>
                <input
                  type="text"
                  value={plan.title}
                  onChange={(e) => setPlan({ ...plan, title: e.target.value })}
                  aria-label="Itinerary title"
                  className="mt-2 w-full border-b border-transparent bg-transparent text-2xl font-extrabold text-[#101B35] hover:border-slate-300 focus:border-[#246BCE] focus:outline-none sm:text-3xl"
                />
                <p className="mt-1 text-sm text-slate-600">
                  From <strong>{plan.starting_location}</strong> · {plan.start_date} to {plan.end_date}
                </p>
              </div>

              <div className="no-print flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => persistEditedDays(plan.days)}>
                  <Save className="h-4 w-4" /> Save Edits
                </Button>
                <Button size="sm" variant="outline" onClick={handleShareNative}>
                  <Share2 className="h-4 w-4" /> Share
                </Button>
                <Button size="sm" variant="outline" onClick={handleCopyShare}>
                  <Copy className="h-4 w-4" /> Copy Link
                </Button>
                <Button size="sm" variant="outline" onClick={handleCopyMarkdown}>
                  <FileText className="h-4 w-4" /> Copy Itinerary
                </Button>
                <Button size="sm" variant="outline" onClick={handleDownloadMarkdown}>
                  <Download className="h-4 w-4" /> Download .md
                </Button>
                <Button size="sm" variant="outline" onClick={() => setQrOpen(true)}>
                  <QrCode className="h-4 w-4" /> QR
                </Button>
                <Button size="sm" variant="primary" onClick={() => window.print()}>
                  <Printer className="h-4 w-4" /> Export PDF
                </Button>
              </div>
            </div>

            {plan.why_this_route && (
              <div className="mt-4 rounded-xl border-l-4 border-[#18A999] bg-[#FAF8F2] p-4 text-sm text-slate-700">
                <strong className="text-[#101B35]">Route &amp; Pacing Rationale:</strong> {plan.why_this_route}
              </div>
            )}

            {plan.warnings && plan.warnings.length > 0 && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                <div className="flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="h-4 w-4 text-amber-600" /> Travel Notices &amp; Advisories
                </div>
                <ul className="mt-1.5 list-disc space-y-1 pl-5">
                  {plan.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Deterministic Budget Strip */}
            {plan.estimated_budget_json?.categories && (
              <div className="mt-6 border-t border-slate-100 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-[#101B35]">Estimated Budget Breakdown</h3>
                  <Link to={`/budget?trip=${plan.id}`} className="no-print text-xs font-semibold text-[#246BCE] hover:underline">
                    Open Full Expense Tracker &amp; Group Split →
                  </Link>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
                  {Object.entries(plan.estimated_budget_json.categories).map(([cat, val]) => (
                    <div key={cat} className="rounded-xl bg-[#FAF8F2] p-3">
                      <div className="text-[11px] font-bold uppercase text-slate-500">{cat.replace('_', ' ')}</div>
                      <div className="mt-0.5 text-sm font-extrabold text-[#101B35]">{formatINR(val)}</div>
                    </div>
                  ))}
                  <div className="rounded-xl bg-[#101B35] p-3 text-white">
                    <div className="text-[11px] font-bold uppercase text-[#68f0df]">Total Est.</div>
                    <div className="mt-0.5 text-sm font-extrabold">{formatINR(plan.estimated_budget_json.total_inr)}</div>
                  </div>
                </div>
              </div>
            )}
          </Card>

          {/* Day Selector Tabs */}
          <div className="no-print flex items-center gap-2 overflow-x-auto pb-1">
            {plan.days.map((d, idx) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setActiveDayIdx(idx)}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold transition ${
                  idx === activeDayIdx
                    ? 'bg-[#101B35] text-white shadow'
                    : 'border border-slate-200 bg-white text-slate-700 hover:border-[#246BCE]'
                }`}
              >
                Day {d.day_number} · {d.trip_date || ''}
              </button>
            ))}
          </div>

          {/* Day Timeline + Interactive Map */}
          {activeDay && (
            <div className="grid gap-8 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xl font-extrabold text-[#101B35]">
                      Day {activeDay.day_number}: {activeDay.theme}
                    </h3>
                    <span className="text-xs text-slate-500">
                      Est. Day Budget: {formatINR(activeDay.estimated_day_cost_inr)}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="no-print"
                    onClick={() => handleRegenerateDay(activeDay.day_number)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Regenerate Day {activeDay.day_number}
                  </Button>
                </div>

                {activeDay.stops.map((stop, sIdx) => (
                  <Card key={stop.id} className="print-card p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge tone="ocean" className="uppercase">{stop.time_slot}</Badge>
                          <span className="text-xs font-semibold text-slate-500">Stop {sIdx + 1}</span>
                          {stop.travel_from_prev_km != null && sIdx > 0 && (
                            <span className="text-xs text-slate-500">
                              · {stop.travel_from_prev_km} km{stop.travel_from_prev_minutes ? ` (~${stop.travel_from_prev_minutes} mins)` : ' (geodesic ref)'}
                            </span>
                          )}
                        </div>
                        <h4 className="mt-1.5 text-lg font-bold text-[#101B35]">{stop.title}</h4>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone="slate">
                          <Clock className="h-3 w-3" /> {stop.duration_minutes || 90}m
                        </Badge>
                        <button
                          type="button"
                          onClick={() => handleRemoveStop(stop.id)}
                          className="no-print rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Remove stop"
                          aria-label="Remove stop"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {stop.description && <p className="mt-2 text-sm text-slate-600">{stop.description}</p>}
                    {stop.notes && (
                      <div className="mt-2.5 rounded-xl bg-[#FAF8F2] px-3 py-2 text-xs text-slate-600">
                        {stop.notes}
                      </div>
                    )}

                    <div className="no-print mt-3 flex flex-wrap gap-2">
                      {stop.is_verified_coords && stop.latitude != null && stop.longitude != null && (
                        <Button size="sm" variant="outline" onClick={() => setFocusedStopId(stop.id)}>
                          <MapPin className="h-3.5 w-3.5 text-[#246BCE]" /> Locate on Map
                        </Button>
                      )}
                      <a
                        href={
                          stop.latitude != null && stop.longitude != null
                            ? `https://www.google.com/maps/dir/?api=1&destination=${stop.latitude},${stop.longitude}`
                            : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stop.title)}`
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#246BCE]"
                      >
                        Directions <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </Card>
                ))}

                {/* Add Destination Stop */}
                <Card className="no-print p-4">
                  <form onSubmit={handleAddStop} className="flex flex-wrap items-center gap-2">
                    <select
                      value={newStopSlot}
                      onChange={(e) => setNewStopSlot(e.target.value as 'morning' | 'afternoon' | 'evening')}
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                    >
                      <option value="morning">Morning</option>
                      <option value="afternoon">Afternoon</option>
                      <option value="evening">Evening</option>
                    </select>
                    <input
                      type="text"
                      value={newStopTitle}
                      onChange={(e) => setNewStopTitle(e.target.value)}
                      placeholder="Add another destination or meal stop to this day..."
                      className="min-w-[200px] flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                    <Button type="submit" size="sm" variant="secondary">
                      <Plus className="h-4 w-4" /> Add Stop
                    </Button>
                  </form>
                </Card>
              </div>

              {/* Sticky Map */}
              <div className="no-print lg:col-span-5">
                <div className="sticky top-24 space-y-4">
                  <Card className="p-4">
                    <h3 className="mb-3 font-bold text-[#101B35]">Day {activeDay.day_number} Route Map</h3>
                    <IndiaLeafletMap
                      markers={dayMarkers}
                      connectRoute
                      focusedId={focusedStopId}
                      heightClass="h-[420px]"
                    />
                    {unmappedStops.length > 0 && (
                      <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                        <strong>Stops without verified coordinates:</strong>
                        <ul className="mt-1 list-disc pl-4">
                          {unmappedStops.map((u) => (
                            <li key={u.id}>{u.title}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </Card>

                  {weather && weather.weather_available && weather.current && (
                    <Card className="p-4 text-xs">
                      <div className="font-bold text-[#101B35]">Destination Weather ({weather.destination})</div>
                      <div className="mt-1 text-slate-600">
                        Current: {weather.current.temperature_c}°C · Humidity {weather.current.humidity_pct}% · {weather.provider}
                      </div>
                    </Card>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <Modal open={qrOpen} onClose={() => setQrOpen(false)} title="Scan Itinerary QR Code">
        <div className="flex flex-col items-center gap-4 py-2 text-center">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <QRCodeSVG value={shareUrl} size={200} fgColor="#101B35" />
          </div>
          <p className="break-all text-xs text-slate-500">{shareUrl}</p>
        </div>
      </Modal>
    </div>
  );
}

