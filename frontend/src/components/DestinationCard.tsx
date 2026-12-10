import React from 'react';
import { Link } from 'react-router-dom';
import { Clock, MapPin, Heart, ShieldCheck, ArrowUpRight } from 'lucide-react';
import type { DestinationSummary } from '../types';
import { Badge } from './ui';
import { FALLBACK_CARD_IMAGE } from '../utils/geo';

interface DestinationCardProps {
  destination: DestinationSummary;
  isSaved?: boolean;
  onToggleSave?: (destId: string) => void;
}

export function DestinationCard({ destination, isSaved = false, onToggleSave }: DestinationCardProps) {
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-[#E8E6DF] bg-white shadow-[0_4px_20px_rgba(16,44,37,0.04)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_14px_32px_rgba(16,44,37,0.10)]">
      <div className="relative h-52 overflow-hidden bg-[#F7F5EF]">
        <Link to={`/destinations/${destination.slug}`} aria-label={`Explore ${destination.name}`}>
          <img
            src={destination.hero_image_url || FALLBACK_CARD_IMAGE}
            alt={destination.name}
            loading="lazy"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = FALLBACK_CARD_IMAGE;
            }}
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
        </Link>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#102C25]/70 to-transparent" />
        <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          <Badge tone="forest" className="bg-[#102C25]/85 text-white backdrop-blur-sm">
            {destination.state_name || destination.state_code}
          </Badge>
          {onToggleSave && (
            <button
              type="button"
              onClick={() => onToggleSave(destination.id)}
              aria-label={isSaved ? 'Remove from saved destinations' : 'Save destination'}
              className={`rounded-full p-2 backdrop-blur-sm transition ${
                isSaved ? 'bg-rose-500 text-white' : 'bg-white/90 text-[#222B29] hover:text-rose-600'
              }`}
            >
              <Heart className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
            </button>
          )}
        </div>
        {destination.category_name && (
          <div className="absolute bottom-3 left-3">
            <Badge tone="gold" className="bg-white/95 text-[#102C25] shadow-sm">
              {destination.category_name}
            </Badge>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-2">
          <Link to={`/destinations/${destination.slug}`} className="group/title hover:text-[#153D32]">
            <h3 className="font-editorial text-lg font-bold leading-snug text-[#102C25] group-hover/title:text-[#153D32]">
              {destination.name}
            </h3>
          </Link>
          {destination.verification_status === 'verified' && (
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#153D32]" aria-label="Verified record" />
          )}
        </div>
        {destination.local_name && (
          <div className="text-xs font-medium text-[#777F79]">{destination.local_name}</div>
        )}
        <p className="mt-2 line-clamp-2 flex-1 text-sm leading-relaxed text-[#777F79]">{destination.summary}</p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E6DF] pt-3 text-xs text-[#777F79]">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 text-[#153D32]" />
            {destination.district_name || destination.city_name || destination.state_name}
          </span>
          <span className="inline-flex items-center gap-1 capitalize">
            <Clock className="h-3.5 w-3.5 text-[#D5A65B]" />
            {destination.recommended_duration_text || '1–2 Days'} · {destination.budget_tier}
          </span>
        </div>

        <Link
          to={`/destinations/${destination.slug}`}
          className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#153D32] hover:text-[#102C25]"
        >
          <span>Explore destination</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </article>
  );
}
