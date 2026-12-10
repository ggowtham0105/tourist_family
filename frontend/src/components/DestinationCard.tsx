import React from 'react';
import { Link } from 'react-router-dom';
import { Clock, MapPin, Heart, ShieldCheck } from 'lucide-react';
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
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg">
      <div className="relative h-48 overflow-hidden bg-slate-100">
        <Link to={`/destinations/${destination.slug}`}>
          <img
            src={destination.hero_image_url || FALLBACK_CARD_IMAGE}
            alt={destination.name}
            loading="lazy"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = FALLBACK_CARD_IMAGE;
            }}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        </Link>
        <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          <Badge tone="navy" className="bg-[#101B35]/85 text-white backdrop-blur-sm">
            {destination.state_name || destination.state_code}
          </Badge>
          {onToggleSave && (
            <button
              type="button"
              onClick={() => onToggleSave(destination.id)}
              aria-label={isSaved ? 'Remove from saved destinations' : 'Save destination'}
              className={`rounded-full p-2 backdrop-blur-sm transition ${
                isSaved ? 'bg-rose-500 text-white' : 'bg-white/90 text-slate-700 hover:text-rose-500'
              }`}
            >
              <Heart className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
            </button>
          )}
        </div>
        {destination.category_name && (
          <div className="absolute bottom-3 left-3">
            <Badge tone="teal" className="bg-white/95 text-[#101B35] shadow-sm">
              {destination.category_name}
            </Badge>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <Link to={`/destinations/${destination.slug}`} className="hover:text-[#246BCE]">
            <h3 className="text-lg font-bold leading-snug text-[#101B35]">{destination.name}</h3>
          </Link>
          {destination.verification_status === 'verified' && (
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#18A999]" aria-label="Verified record" />
          )}
        </div>
        {destination.local_name && (
          <div className="text-xs font-medium text-slate-500">{destination.local_name}</div>
        )}
        <p className="mt-2 line-clamp-2 flex-1 text-sm text-slate-600">{destination.summary}</p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 text-[#246BCE]" />
            {destination.district_name || destination.city_name || destination.state_name}
          </span>
          <span className="inline-flex items-center gap-1 capitalize">
            <Clock className="h-3.5 w-3.5 text-[#18A999]" />
            {destination.recommended_duration_text || '1–2 Days'} · {destination.budget_tier}
          </span>
        </div>
      </div>
    </article>
  );
}

