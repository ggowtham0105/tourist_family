import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Search,
  Sparkles,
  Compass,
  MapPin,
  TrendingUp,
  Landmark,
  Waves,
  Mountain,
  Trees,
  Utensils,
  Palette,
  ArrowRight,
  Route,
  Wallet,
} from 'lucide-react';
import { api } from '../services/api';
import type { Category, DestinationSummary, StateSummary } from '../types';
import { DestinationCard } from '../components/DestinationCard';
import { Badge, Button, Card, CardGridSkeleton, ErrorBanner } from '../components/ui';

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  'historical-monuments': <Landmark className="h-5 w-5" />,
  'temples-religious': <Sparkles className="h-5 w-5" />,
  'beaches-islands': <Waves className="h-5 w-5" />,
  'waterfalls-hills': <Mountain className="h-5 w-5" />,
  'wildlife-sanctuaries': <Trees className="h-5 w-5" />,
  adventure: <Compass className="h-5 w-5" />,
  'cultural-heritage': <Palette className="h-5 w-5" />,
  'food-experiences': <Utensils className="h-5 w-5" />,
};

export function HomePage() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState('All');
  const [states, setStates] = useState<StateSummary[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [popular, setPopular] = useState<DestinationSummary[]>([]);
  const [trending, setTrending] = useState<DestinationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [stRes, catRes, popRes, trRes] = await Promise.all([
        api.getStates(),
        api.getCategories(),
        api.getDestinations({ featured: true, limit: 6 }),
        api.getDestinations({ trending: true, limit: 6 }),
      ]);
      setStates(Array.isArray(stRes) ? stRes : []);
      setCategories(Array.isArray(catRes) ? catRes : []);
      setPopular(Array.isArray(popRes?.items) ? popRes.items : []);
      setTrending(Array.isArray(trRes?.items) ? trRes.items : []);
    } catch (err: any) {
      setError(err.message || 'Unable to load destinations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/explore${searchQuery.trim() ? `?q=${encodeURIComponent(searchQuery.trim())}` : ''}`);
  };

  const regions = ['All', 'South', 'North', 'West', 'East', 'Central', 'Northeast', 'Islands'];
  const visibleStates =
    regionFilter === 'All'
      ? states.slice(0, 12)
      : states.filter((s) => s.region === regionFilter);

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-[#101B35] text-white">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-30"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1524492412937-b28074a5d7da?auto=format&fit=crop&w=1800&q=80')",
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#101B35]/95 via-[#101B35]/80 to-[#246BCE]/55" />

        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="max-w-3xl"
          >
            <Badge tone="teal" className="mb-5 bg-[#18A999]/20 text-[#68f0df] ring-1 ring-[#18A999]/40">
              All 28 States & 8 Union Territories · Verified Travel Intelligence
            </Badge>
            <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
              Your Journey Across India Starts Here.
            </h1>
            <p className="mt-4 max-w-2xl text-lg text-slate-200 sm:text-xl">
              Discover extraordinary destinations, create personalized itineraries and explore India with intelligent travel planning.
            </p>

            <form
              onSubmit={handleHeroSearch}
              className="mt-8 flex flex-col gap-3 rounded-2xl bg-white p-2 shadow-2xl sm:flex-row sm:items-center"
            >
              <div className="flex flex-1 items-center gap-2.5 px-3">
                <Search className="h-5 w-5 shrink-0 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search destinations, states, districts (e.g. Madurai, Jaipur, Munnar, Ladakh)..."
                  className="w-full py-2.5 text-sm text-[#101B35] placeholder:text-slate-400 focus:outline-none"
                  aria-label="Search destinations across India"
                />
              </div>
              <Button type="submit" size="lg" className="sm:w-auto">
                Search India
              </Button>
            </form>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/planner">
                <Button size="lg" variant="secondary">
                  <Sparkles className="h-4 w-4" />
                  Plan My Trip
                </Button>
              </Link>
              <Link to="/explore">
                <Button
                  size="lg"
                  variant="outline"
                  className="border-white/30 bg-white/10 text-white hover:border-white hover:bg-white/20 hover:text-white"
                >
                  <Compass className="h-4 w-4" />
                  Explore India
                </Button>
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-16 px-4 py-14 sm:px-6">
        {error && <ErrorBanner message={error} onRetry={loadData} />}

        {/* Travel Categories */}
        <section>
          <div className="mb-6 flex items-end justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#18A999]">Browse by Interest</span>
              <h2 className="mt-1 text-2xl font-extrabold text-[#101B35] sm:text-3xl">Travel Categories</h2>
            </div>
            <Link to="/explore" className="text-sm font-semibold text-[#246BCE] hover:underline">
              View all →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {categories.map((c) => (
              <Link
                key={c.id}
                to={`/explore?category=${encodeURIComponent(c.slug)}`}
                className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm transition hover:-translate-y-0.5 hover:border-[#246BCE] hover:shadow-md"
              >
                <div className="mb-2 rounded-xl bg-[#246BCE]/10 p-2.5 text-[#246BCE]">
                  {CATEGORY_ICONS[c.slug] || <Compass className="h-5 w-5" />}
                </div>
                <span className="text-xs font-bold text-[#101B35]">{c.name}</span>
                <span className="mt-0.5 text-[11px] text-slate-500">{c.destination_count} spots</span>
              </Link>
            ))}
          </div>
        </section>

        {/* Popular Destinations */}
        <section>
          <div className="mb-6 flex items-end justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#246BCE]">Curated Highlights</span>
              <h2 className="mt-1 text-2xl font-extrabold text-[#101B35] sm:text-3xl">Popular Destinations</h2>
            </div>
            <Link to="/explore" className="inline-flex items-center gap-1 text-sm font-semibold text-[#246BCE] hover:underline">
              Explore all <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          {loading ? (
            <CardGridSkeleton count={6} />
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {popular.map((d) => (
                <DestinationCard key={d.id} destination={d} />
              ))}
            </div>
          )}
        </section>

        {/* Explore by State & UT */}
        <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#18A999]">28 States · 8 Union Territories</span>
              <h2 className="mt-1 text-2xl font-extrabold text-[#101B35] sm:text-3xl">Explore by State & UT</h2>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {regions.map((reg) => (
                <button
                  key={reg}
                  type="button"
                  onClick={() => setRegionFilter(reg)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    regionFilter === reg
                      ? 'bg-[#101B35] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {reg}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {visibleStates.map((st) => (
              <Link
                key={st.id}
                to={`/states/${st.slug}`}
                className="group flex items-center justify-between rounded-2xl border border-slate-200/90 bg-[#FAF8F2]/60 p-4 transition hover:border-[#246BCE] hover:bg-white hover:shadow-md"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[#101B35] group-hover:text-[#246BCE]">{st.name}</span>
                    <Badge tone="slate" className="text-[10px]">{st.code}</Badge>
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {st.capital} · {st.destination_count} verified hub{st.destination_count === 1 ? '' : 's'}
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#246BCE]" />
              </Link>
            ))}
          </div>

          <div className="mt-6 text-center">
            <Link to="/explore">
              <Button variant="outline">Browse All {states.length} States & Union Territories</Button>
            </Link>
          </div>
        </section>

        {/* Trending Destinations */}
        <section>
          <div className="mb-6 flex items-end justify-between">
            <div>
              <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[#246BCE]">
                <TrendingUp className="h-3.5 w-3.5" /> Traveler Favorites
              </span>
              <h2 className="mt-1 text-2xl font-extrabold text-[#101B35] sm:text-3xl">Trending Travel Destinations</h2>
            </div>
          </div>
          {loading ? (
            <CardGridSkeleton count={3} />
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {trending.map((d) => (
                <DestinationCard key={d.id} destination={d} />
              ))}
            </div>
          )}
        </section>

        {/* Featured Experiences & How YatraVerse AI Works */}
        <section className="grid gap-8 lg:grid-cols-2">
          <Card className="p-6 sm:p-8">
            <Badge tone="ocean">Featured Experiences</Badge>
            <h2 className="mt-3 text-2xl font-extrabold text-[#101B35]">From Heritage Trails to Coral Lagoons</h2>
            <p className="mt-2 text-sm text-slate-600">
              Jump directly into curated regional discoveries preserved from Namma TN Guide and expanded nationwide.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Link to="/destinations/chettinad-karaikudi-food-heritage" className="rounded-xl border border-slate-200 p-3.5 hover:border-[#18A999]">
                <div className="font-bold text-[#101B35]">Chettinad Culinary & Mansions</div>
                <div className="text-xs text-slate-500">Tamil Nadu · Food & Craft</div>
              </Link>
              <Link to="/destinations/leh-pangong-ladakh" className="rounded-xl border border-slate-200 p-3.5 hover:border-[#18A999]">
                <div className="font-bold text-[#101B35]">Ladakh High-Altitude Passes</div>
                <div className="text-xs text-slate-500">Ladakh · Adventure & Bike</div>
              </Link>
              <Link to="/destinations/munnar-tea-highlands" className="rounded-xl border border-slate-200 p-3.5 hover:border-[#18A999]">
                <div className="font-bold text-[#101B35]">Munnar Tea Highlands</div>
                <div className="text-xs text-slate-500">Kerala · Nature & Wildlife</div>
              </Link>
              <Link to="/destinations/jaipur-pink-city" className="rounded-xl border border-slate-200 p-3.5 hover:border-[#18A999]">
                <div className="font-bold text-[#101B35]">Jaipur Royal Forts</div>
                <div className="text-xs text-slate-500">Rajasthan · UNESCO Heritage</div>
              </Link>
            </div>
          </Card>

          <Card className="bg-gradient-to-br from-[#101B35] to-[#1a2f5c] p-6 text-white sm:p-8">
            <Badge tone="teal" className="bg-[#18A999]/20 text-[#72f5e5]">How YatraVerse AI Works</Badge>
            <h2 className="mt-3 text-2xl font-extrabold">Intelligent, Grounded Travel Planning</h2>
            <div className="mt-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="rounded-xl bg-white/10 p-2.5 text-[#18A999]"><MapPin className="h-5 w-5" /></div>
                <div>
                  <h3 className="font-bold">1. Verified India-Wide Catalog</h3>
                  <p className="text-xs text-slate-300">Every state, district, and monument is validated through our Python ETL pipeline with source attribution.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="rounded-xl bg-white/10 p-2.5 text-[#68b0ff]"><Route className="h-5 w-5" /></div>
                <div>
                  <h3 className="font-bold">2. Multi-Agent CrewAI & Route Optimization</h3>
                  <p className="text-xs text-slate-300">Specialized agents sequence attractions, compute real routes, fetch live weather, and attach safety/permit notices.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="rounded-xl bg-white/10 p-2.5 text-amber-300"><Wallet className="h-5 w-5" /></div>
                <div>
                  <h3 className="font-bold">3. Deterministic Budget & Group Splitting</h3>
                  <p className="text-xs text-slate-300">Exact INR expense tracking across 7 categories with fair-share group splitting and clean PDF itinerary exports.</p>
                </div>
              </div>
            </div>
          </Card>
        </section>
      </div>
    </div>
  );
}

