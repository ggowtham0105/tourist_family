import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, Database, Globe, MapPin, ShieldCheck, Sparkles, ArrowRight } from 'lucide-react';
import { Badge, Button, Card } from '../components/ui';

export function AboutPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-12 px-4 py-12 sm:px-6">
      <section className="rounded-3xl border border-[#E8E6DF] bg-gradient-to-br from-[#102C25] to-[#153D32] p-8 text-white sm:p-12">
        <Badge tone="gold" className="bg-[#D5A65B]/20 text-[#f2d08f]">
          YatraVerse AI · Tourist Family
        </Badge>
        <h1 className="heading-section mt-3 font-bold text-white">
          Discover India. Create Memories. Travel Your Way.
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-200 sm:text-base">
          Born from the regional Tamil Nadu travel companion <strong>Namma TN Guide</strong>, YatraVerse AI brings verified travel discovery, multi-agent CrewAI itinerary generation, transparent INR budgets, and real route intelligence across all <strong>28 Indian States and 8 Union Territories</strong>.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link to="/explore">
            <Button variant="secondary">
              <Compass className="h-4 w-4" /> Explore All 36 Territories
            </Button>
          </Link>
          <Link to="/planner">
            <Button
              variant="outline"
              className="border-white/30 bg-white/10 text-white hover:border-[#D5A65B] hover:bg-white/20 hover:text-white"
            >
              <Sparkles className="h-4 w-4 text-[#D5A65B]" /> Launch AI Trip Planner
            </Button>
          </Link>
        </div>
      </section>

      <section className="grid gap-6 md:grid-cols-3">
        <Card className="p-6">
          <div className="mb-3 inline-flex rounded-xl bg-[#153D32]/10 p-2.5 text-[#153D32]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h2 className="font-editorial text-lg font-bold text-[#102C25]">Grounded in Real Records</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#777F79]">
            Every destination, state profile, and coordinate set passes ETL schema and duplicate checks before publishing. When entry fees or opening hours are unverified, the platform explicitly states that instead of inventing numbers.
          </p>
        </Card>
        <Card className="p-6">
          <div className="mb-3 inline-flex rounded-xl bg-[#D5A65B]/20 p-2.5 text-[#865f1d]">
            <MapPin className="h-5 w-5" />
          </div>
          <h2 className="font-editorial text-lg font-bold text-[#102C25]">Tamil Nadu Roots Preserved</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#777F79]">
            All 38 curated Tamil Nadu districts, bilingual English and Tamil script search aliases, heritage highlights, and regional culinary trails remain preserved at full fidelity inside the nationwide catalog.
          </p>
        </Card>
        <Card className="p-6">
          <div className="mb-3 inline-flex rounded-xl bg-[#153D32]/10 p-2.5 text-[#153D32]">
            <Database className="h-5 w-5" />
          </div>
          <h2 className="font-editorial text-lg font-bold text-[#102C25]">Open Route &amp; Weather Feeds</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#777F79]">
            Integrates Google Maps Platform Routes &amp; Places APIs, OpenStreetMap + Leaflet mapping, Open-Meteo 5-day forecasts, and CrewAI Cloud orchestration with explicit fallback notices when external keys are omitted.
          </p>
        </Card>
      </section>

      <section id="privacy" className="scroll-mt-24 rounded-2xl border border-[#E8E6DF] bg-white p-6 sm:p-8">
        <h2 className="font-editorial text-2xl font-bold text-[#102C25]">Privacy Policy</h2>
        <p className="mt-3 text-sm leading-relaxed text-[#222B29]">
          YatraVerse AI stores traveler account profiles, saved destinations, custom itineraries, and trip budget records securely in PostgreSQL/Supabase with per-user Row Level Security and JWT authentication.
        </p>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-[#777F79]">
          <li>Private trips and budget expenses are isolated to the authenticated account owner unless explicitly marked public for link/QR sharing.</li>
          <li>Optional GPS location lookups stay within your active browser request to find nearby services or prefill route starting coordinates.</li>
          <li>Server-side API credentials (`GOOGLE_MAPS_API_KEY`, `OPENAI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) remain strictly on backend infrastructure and are never exposed in client bundles.</li>
        </ul>
      </section>

      <section id="terms" className="scroll-mt-24 rounded-2xl border border-[#E8E6DF] bg-white p-6 sm:p-8">
        <h2 className="font-editorial text-2xl font-bold text-[#102C25]">Terms, Attributions &amp; Contact</h2>
        <p className="mt-3 text-sm leading-relaxed text-[#222B29]">
          Travel budgets, route durations, seasonal windows, and weather outlooks are planning guides based on verified datasets and configured upstream providers. Travelers should confirm local monument timings, road permits, and ticket counters before departure.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
          <a
            href="https://github.com/ggowtham0105/tourist_family"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-[#153D32] hover:underline"
          >
            <Globe className="h-4 w-4" /> Project Repository on GitHub <ArrowRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </section>
    </div>
  );
}
