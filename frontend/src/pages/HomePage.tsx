import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Landmark,
  MapPin,
  Mountain,
  Palette,
  Route,
  Search,
  Sparkles,
  Trees,
  Utensils,
  Wallet,
  Waves,
} from 'lucide-react';
import { api } from '../services/api';
import type { Category, DestinationSummary, StateSummary } from '../types';
import { DestinationCard } from '../components/DestinationCard';
import { Badge, Button, Card, CardGridSkeleton, ErrorBanner, SectionHeading } from '../components/ui';
import { FALLBACK_CARD_IMAGE } from '../utils/geo';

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

const FEATURED_ITINERARY_TEMPLATES = [
  {
    title: 'Tamil Temple Towns & Chettinad Craft',
    duration: '3 Days · Heritage & Cuisine',
    destinations: 'Madurai · Karaikudi · Thanjavur',
    category: 'Culture & Culinary',
    plannerQuery: 'Madurai Heritage Core',
    note: 'Example itinerary template · Live costs computed in planner',
  },
  {
    title: 'Ladakh High Passes & Alpine Lakes',
    duration: '5 Days · Mountain Expedition',
    destinations: 'Leh · Nubra Valley · Pangong Tso',
    category: 'Mountains & Adventure',
    plannerQuery: 'Leh, Pangong Tso & Nubra Valley',
    note: 'Example itinerary template · High-altitude advisories included',
  },
  {
    title: 'Kerala Mist Highlands to Backwaters',
    duration: '4 Days · Nature & Houseboat',
    destinations: 'Munnar · Alappuzha',
    category: 'Nature & Relaxation',
    plannerQuery: 'Munnar Tea Highlands',
    note: 'Example itinerary template · Weather-aware sequencing',
  },
];

export function HomePage() {
  const navigate = useNavigate();
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [locationQuickPick, setLocationQuickPick] = useState('');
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
        api.getDestinations({ featured: true, limit: 8 }),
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
    const sp = new URLSearchParams();
    if (searchQuery.trim()) sp.set('q', searchQuery.trim());
    if (locationQuickPick) sp.set('state', locationQuickPick);
    const qs = sp.toString();
    navigate(`/explore${qs ? `?${qs}` : ''}`);
  };

  const scrollCarousel = (dir: -1 | 1) => {
    if (!carouselRef.current) return;
    carouselRef.current.scrollBy({ left: dir * 360, behavior: 'smooth' });
  };

  const regions = ['All', 'South', 'North', 'West', 'East', 'Central', 'Northeast', 'Islands'];
  const visibleStates =
    regionFilter === 'All'
      ? states.slice(0, 8)
      : states.filter((s) => s.region === regionFilter).slice(0, 8);

  return (
    <div>
      {/* SECTION 2: Cinematic Full-Width Hero */}
      <section className="relative flex min-h-[82vh] items-center overflow-hidden bg-[#102C25] pt-20 text-white">
        <div
          className="hero-ken-burns absolute inset-0 bg-cover bg-center opacity-45"
          style={{
            backgroundImage: `url('${FALLBACK_CARD_IMAGE}')`,
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#102C25]/92 via-[#153D32]/75 to-[#102C25]/85" />

        <div className="relative mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="max-w-3xl"
          >
            <Badge tone="gold" className="mb-5 bg-[#D5A65B]/20 text-[#f2d08f] ring-1 ring-[#D5A65B]/45">
              28 States · 8 Union Territories · Verified Travel Intelligence
            </Badge>
            <h1 className="heading-hero font-bold text-white">
              Discover India, One Journey at a Time.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-200 sm:text-lg">
              Explore breathtaking destinations, discover hidden gems and plan unforgettable journeys with intelligent travel assistance.
            </p>

            <form
              onSubmit={handleHeroSearch}
              className="mt-8 flex flex-col gap-2.5 rounded-2xl border border-white/15 bg-white p-2 shadow-2xl sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5 px-3">
                <Search className="h-5 w-5 shrink-0 text-[#777F79]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search destinations, states, or districts (e.g. Madurai, Jaipur, Leh)..."
                  className="w-full py-2 text-sm text-[#222B29] placeholder:text-[#777F79] focus:outline-none"
                  aria-label="Search destinations across India"
                />
              </div>
              <select
                value={locationQuickPick}
                onChange={(e) => setLocationQuickPick(e.target.value)}
                aria-label="Optional state filter"
                className="rounded-xl border border-[#E8E6DF] bg-[#F7F5EF] px-3 py-2.5 text-xs font-semibold text-[#102C25] sm:max-w-[180px]"
              >
                <option value="">All India</option>
                {states.map((s) => (
                  <option key={s.id} value={s.slug}>
                    {s.name}
                  </option>
                ))}
              </select>
              <Button type="submit" size="md" variant="primary" className="shrink-0">
                Search India
              </Button>
            </form>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/explore">
                <Button size="lg" variant="secondary">
                  <Compass className="h-4 w-4" />
                  Explore Destinations
                </Button>
              </Link>
              <Link to="/planner">
                <Button
                  size="lg"
                  variant="outline"
                  className="border-white/35 bg-white/10 text-white hover:border-[#D5A65B] hover:bg-white/20 hover:text-white"
                >
                  <Sparkles className="h-4 w-4 text-[#D5A65B]" />
                  Plan My Trip
                </Button>
              </Link>
            </div>
          </motion.div>

          <a
            href="#popular"
            aria-label="Scroll to popular destinations"
            className="mt-12 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-white/75 hover:text-[#D5A65B]"
          >
            <span>Scroll to Explore</span>
            <ChevronDown className="h-4 w-4 animate-bounce" />
          </a>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-20 px-4 py-16 sm:px-6">
        {error && <ErrorBanner message={error} onRetry={loadData} />}

        {/* SECTION 3: Popular Destinations Carousel */}
        <section id="popular">
          <SectionHeading
            eyebrow="Curated Highlights"
            title="Popular Destinations Across India"
            subtitle="Handpicked heritage capitals, Himalayan passes, coastal sanctuaries, and cultural towns backed by verified records."
            action={
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => scrollCarousel(-1)}
                  aria-label="Previous destinations"
                  className="rounded-full border border-[#E8E6DF] bg-white p-2 text-[#102C25] transition hover:border-[#153D32]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollCarousel(1)}
                  aria-label="Next destinations"
                  className="rounded-full border border-[#E8E6DF] bg-white p-2 text-[#102C25] transition hover:border-[#153D32]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <Link to="/explore" className="ml-1 inline-flex items-center gap-1 text-sm font-semibold text-[#153D32] hover:underline">
                  View all <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            }
          />
          {loading ? (
            <CardGridSkeleton count={3} />
          ) : (
            <div
              ref={carouselRef}
              className="flex snap-x snap-mandatory gap-6 overflow-x-auto pb-4"
            >
              {popular.map((d) => (
                <div key={d.id} className="w-[85%] shrink-0 snap-start sm:w-[48%] lg:w-[32%]">
                  <DestinationCard destination={d} />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* SECTION 4: Explore India by State & Union Territory */}
        <section className="rounded-3xl border border-[#E8E6DF] bg-white p-6 shadow-[0_6px_28px_rgba(16,44,37,0.05)] sm:p-8">
          <SectionHeading
            eyebrow="28 States · 8 Union Territories"
            title="Explore India by State & UT"
            subtitle="Browse every region from the high passes of Ladakh to Tamil Nadu's 38 heritage districts and island lagoons."
            action={
              <div className="flex flex-wrap gap-1.5">
                {regions.map((reg) => (
                  <button
                    key={reg}
                    type="button"
                    onClick={() => setRegionFilter(reg)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      regionFilter === reg
                        ? 'bg-[#153D32] text-white'
                        : 'bg-[#F7F5EF] text-[#777F79] hover:text-[#102C25]'
                    }`}
                  >
                    {reg}
                  </button>
                ))}
              </div>
            }
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {visibleStates.map((st) => (
              <Link
                key={st.id}
                to={`/states/${st.slug}`}
                className="group overflow-hidden rounded-2xl border border-[#E8E6DF] bg-[#F7F5EF]/50 transition hover:-translate-y-0.5 hover:border-[#153D32] hover:bg-white hover:shadow-md"
              >
                <div className="relative h-32 overflow-hidden bg-[#E8E6DF]">
                  <img
                    src={st.hero_image_url || FALLBACK_CARD_IMAGE}
                    alt={st.name}
                    loading="lazy"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = FALLBACK_CARD_IMAGE;
                    }}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#102C25]/80 via-[#102C25]/20 to-transparent" />
                  <span className="absolute bottom-2.5 left-3 font-editorial text-base font-bold text-white">
                    {st.name}
                  </span>
                  <span className="absolute right-2.5 top-2.5 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#102C25]">
                    {st.code}
                  </span>
                </div>
                <div className="p-3.5">
                  <p className="line-clamp-1 text-xs text-[#777F79]">{st.tagline || st.introduction}</p>
                  <div className="mt-2 flex items-center justify-between text-xs font-semibold text-[#153D32]">
                    <span>{st.capital} · {st.destination_count} hubs</span>
                    <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                  </div>
                </div>
              </Link>
            ))}
          </div>

          <div className="mt-7 text-center">
            <Link to="/explore">
              <Button variant="outline">Browse All {states.length || 36} States &amp; Union Territories</Button>
            </Link>
          </div>
        </section>

        {/* SECTION 5: Travel Experiences */}
        <section>
          <SectionHeading
            eyebrow="Browse by Interest"
            title="Curated Travel Experiences"
            subtitle="Filter destinations across mountains, coastlines, temple towns, wildlife reserves, and regional culinary trails."
          />
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:grid-cols-8">
            {categories.map((c) => (
              <Link
                key={c.id}
                to={`/explore?category=${encodeURIComponent(c.slug)}`}
                className="flex flex-col items-center justify-center rounded-2xl border border-[#E8E6DF] bg-white p-4 text-center shadow-xs transition hover:-translate-y-0.5 hover:border-[#153D32] hover:shadow-md"
              >
                <div className="mb-2.5 rounded-xl bg-[#153D32]/10 p-2.5 text-[#153D32]">
                  {CATEGORY_ICONS[c.slug] || <Compass className="h-5 w-5" />}
                </div>
                <span className="text-xs font-bold text-[#102C25]">{c.name}</span>
                <span className="mt-0.5 text-[11px] text-[#777F79]">{c.destination_count} spots</span>
              </Link>
            ))}
          </div>
        </section>

        {/* SECTION 6: AI Trip Planner Promotion */}
        <section className="grid gap-8 lg:grid-cols-12">
          <Card className="flex flex-col justify-between bg-gradient-to-br from-[#102C25] to-[#153D32] p-7 text-white lg:col-span-7 sm:p-9">
            <div>
              <Badge tone="gold" className="bg-[#D5A65B]/20 text-[#f2d08f]">
                CrewAI Travel Intelligence
              </Badge>
              <h2 className="heading-section mt-3 font-bold text-white">Your Next Journey Starts Here.</h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-200">
                Plan smarter journeys with personalized itineraries designed around your interests, budget and travel preferences — grounded strictly in verified attractions and real route calculations.
              </p>

              <div className="mt-7 grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                  <MapPin className="h-5 w-5 text-[#D5A65B]" />
                  <h3 className="mt-2 text-sm font-bold">Verified Attractions</h3>
                  <p className="mt-1 text-xs text-slate-300">No invented hours or fake places; grounded in database records.</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                  <Route className="h-5 w-5 text-[#D5A65B]" />
                  <h3 className="mt-2 text-sm font-bold">Route Optimization</h3>
                  <p className="mt-1 text-xs text-slate-300">Google Routes API distances &amp; OpenStreetMap visualizations.</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                  <Wallet className="h-5 w-5 text-[#D5A65B]" />
                  <h3 className="mt-2 text-sm font-bold">INR Group Budgets</h3>
                  <p className="mt-1 text-xs text-slate-300">Deterministic cost breakdowns, group splits &amp; Markdown/PDF export.</p>
                </div>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/planner">
                <Button size="lg" variant="secondary">
                  <Sparkles className="h-4 w-4" /> Plan My Trip
                </Button>
              </Link>
              <Link to="/assistant">
                <Button
                  size="lg"
                  variant="outline"
                  className="border-white/30 bg-white/10 text-white hover:border-white hover:bg-white/20 hover:text-white"
                >
                  Ask Travel Assistant
                </Button>
              </Link>
            </div>
          </Card>

          <Card className="flex flex-col justify-between p-6 lg:col-span-5">
            <div>
              <Badge tone="forest">Sample Itinerary Structure</Badge>
              <h3 className="font-editorial mt-3 text-xl font-bold text-[#102C25]">
                Madurai Heritage &amp; Culinary Preview
              </h3>
              <p className="mt-1 text-xs text-[#777F79]">
                Illustrative day-wise layout produced by the AI planner (live costs &amp; weather fetched when generated).
              </p>
              <div className="mt-5 space-y-3 text-sm">
                <div className="rounded-xl border border-[#E8E6DF] bg-[#F7F5EF] p-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#153D32]">Morning</div>
                  <div className="font-semibold text-[#102C25]">Meenakshi Amman Temple &amp; Heritage Precinct</div>
                </div>
                <div className="rounded-xl border border-[#E8E6DF] bg-[#F7F5EF] p-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#153D32]">Afternoon</div>
                  <div className="font-semibold text-[#102C25]">Thirumalai Nayakkar Mahal &amp; Gandhi Memorial</div>
                </div>
                <div className="rounded-xl border border-[#E8E6DF] bg-[#F7F5EF] p-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#153D32]">Evening</div>
                  <div className="font-semibold text-[#102C25]">Traditional Kari Dosai &amp; Jigarthanda Walk</div>
                </div>
              </div>
            </div>
            <Link to="/planner?destination=Madurai%20Heritage%20Core" className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-[#153D32] hover:underline">
              Generate live plan for Madurai <ArrowRight className="h-4 w-4" />
            </Link>
          </Card>
        </section>

        {/* SECTION 7: Featured Itineraries */}
        <section>
          <SectionHeading
            eyebrow="Route Concepts"
            title="Featured Journey Ideas"
            subtitle="Start from a curated Indian route blueprint and customize every stop, traveler count, and transport mode."
          />
          <div className="grid gap-6 md:grid-cols-3">
            {FEATURED_ITINERARY_TEMPLATES.map((item) => (
              <Card key={item.title} className="flex flex-col justify-between p-6 transition hover:-translate-y-0.5 hover:shadow-md">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge tone="gold">{item.category}</Badge>
                    <span className="text-xs font-semibold text-[#777F79]">{item.duration}</span>
                  </div>
                  <h3 className="font-editorial mt-3 text-xl font-bold text-[#102C25]">{item.title}</h3>
                  <p className="mt-2 text-sm text-[#222B29]">{item.destinations}</p>
                  <p className="mt-2 text-xs text-[#777F79]">{item.note}</p>
                </div>
                <div className="mt-5 border-t border-[#E8E6DF] pt-4">
                  <Link to={`/planner?destination=${encodeURIComponent(item.plannerQuery)}`}>
                    <Button size="sm" variant="outline" className="w-full">
                      View &amp; Generate Itinerary
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </section>

        {/* SECTION 8: Travel Inspiration Gallery */}
        <section>
          <SectionHeading
            eyebrow="Visual Inspiration"
            title="Trending Across the Subcontinent"
            subtitle="Explore original regional photography from coastal heritage monuments to high-altitude passes."
            action={
              <Link to="/explore" className="inline-flex items-center gap-1 text-sm font-semibold text-[#153D32] hover:underline">
                Discover more <ArrowRight className="h-4 w-4" />
              </Link>
            }
          />
          {loading ? (
            <CardGridSkeleton count={3} />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {trending.map((d) => (
                <Link
                  key={d.id}
                  to={`/destinations/${d.slug}`}
                  className="group relative h-64 overflow-hidden rounded-2xl border border-[#E8E6DF] bg-[#102C25]"
                >
                  <img
                    src={d.hero_image_url || FALLBACK_CARD_IMAGE}
                    alt={d.name}
                    loading="lazy"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = FALLBACK_CARD_IMAGE;
                    }}
                    className="h-full w-full object-cover opacity-90 transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#102C25]/90 via-[#102C25]/25 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 text-white">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#D5A65B]">
                      {d.state_name}
                    </span>
                    <h3 className="font-editorial mt-0.5 text-lg font-bold">{d.name}</h3>
                    <p className="mt-0.5 line-clamp-1 text-xs text-slate-200">{d.summary}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
