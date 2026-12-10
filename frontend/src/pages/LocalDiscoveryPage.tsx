import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MapPin, LocateFixed, Star, ExternalLink, Info } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import type { DestinationSummary, LocalDiscoveryItem } from '../types';
import { IndiaLeafletMap, type MapMarkerPoint } from '../components/map/IndiaLeafletMap';
import { Badge, Button, Card, EmptyState, Skeleton } from '../components/ui';
import { formatINR } from '../utils/geo';

const SERVICE_TYPES = [
  { id: 'hotels', label: 'Hotels' },
  { id: 'homestays', label: 'Homestays' },
  { id: 'restaurants', label: 'Restaurants' },
  { id: 'petrol_bunks', label: 'Petrol Bunks' },
  { id: 'ev_charging', label: 'EV Charging' },
  { id: 'hospitals', label: 'Hospitals' },
  { id: 'pharmacies', label: 'Pharmacies' },
  { id: 'atms', label: 'ATMs' },
];

export function LocalDiscoveryPage() {
  const [searchParams] = useSearchParams();
  const { notify } = useToast();

  const [destinations, setDestinations] = useState<DestinationSummary[]>([]);
  const [lat, setLat] = useState<number>(Number(searchParams.get('lat')) || 9.9195);
  const [lng, setLng] = useState<number>(Number(searchParams.get('lng')) || 78.1193);
  const [centerLabel, setCenterLabel] = useState(searchParams.get('label') || 'Madurai Heritage Core');
  const [serviceType, setServiceType] = useState('hotels');
  const [radiusMeters, setRadiusMeters] = useState(5000);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<LocalDiscoveryItem[]>([]);
  const [provider, setProvider] = useState('');
  const [disclaimer, setDisclaimer] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    api.getDestinations({ limit: 100 }).then((r) => {
      setDestinations(r.items.filter((d) => d.latitude != null && d.longitude != null));
    });
  }, []);

  const searchNearby = async () => {
    setLoading(true);
    setNotice(null);
    try {
      const res = await api.getLocalDiscovery({
        latitude: lat,
        longitude: lng,
        service_type: serviceType,
        radius_meters: radiusMeters,
      });
      setItems(res.items);
      setProvider(res.provider);
      setDisclaimer(res.price_disclaimer);
      setNotice(res.notice || null);
    } catch (err: any) {
      notify(err.message || 'Nearby services lookup failed.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void searchNearby();
  }, [lat, lng, serviceType, radiusMeters]);

  const useCurrentGps = () => {
    if (!navigator.geolocation) {
      notify('Geolocation unavailable.', 'warning');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(5)));
        setLng(Number(pos.coords.longitude.toFixed(5)));
        setCenterLabel('Your Current Location');
        notify('Updated search center to your GPS location.', 'success');
      },
      () => notify('Location access denied.', 'warning')
    );
  };

  const markers = useMemo<MapMarkerPoint[]>(() => {
    return items
      .filter((i) => i.latitude != null && i.longitude != null)
      .map((i, idx) => ({
        id: `${i.name}-${idx}`,
        title: i.name,
        subtitle: i.address || i.source,
        latitude: i.latitude!,
        longitude: i.longitude!,
        order: idx + 1,
        color: '#18A999',
      }));
  }, [items]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge tone="teal">Google Places API &amp; OpenStreetMap Overpass</Badge>
          <h1 className="mt-2 text-3xl font-extrabold text-[#101B35]">Local Discovery &amp; Essential Services</h1>
          <p className="mt-1 text-sm text-slate-600">
            Find hotels, homestays, restaurants, fuel pumps, EV chargers, hospitals, pharmacies, and ATMs near {centerLabel}.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={useCurrentGps}>
          <LocateFixed className="h-4 w-4 text-[#18A999]" /> Use My GPS
        </Button>
      </div>

      <Card className="space-y-4 p-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="text-xs font-bold text-slate-600">Select Destination Center</label>
            <select
              onChange={(e) => {
                const chosen = destinations.find((d) => d.slug === e.target.value);
                if (chosen && chosen.latitude && chosen.longitude) {
                  setLat(chosen.latitude);
                  setLng(chosen.longitude);
                  setCenterLabel(chosen.name);
                }
              }}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              defaultValue=""
            >
              <option value="">Pick a verified destination...</option>
              {destinations.map((d) => (
                <option key={d.id} value={d.slug}>{d.name} ({d.state_code})</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-600">Search Radius</label>
            <select
              value={radiusMeters}
              onChange={(e) => setRadiusMeters(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value={2000}>Within 2 km</option>
              <option value={5000}>Within 5 km</option>
              <option value={10000}>Within 10 km</option>
              <option value={25000}>Within 25 km</option>
            </select>
          </div>

          <div className="flex items-end text-xs text-slate-500">
            Center: {lat.toFixed(4)}, {lng.toFixed(4)} · Provider: <strong className="ml-1 text-[#101B35]">{provider || 'querying...'}</strong>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {SERVICE_TYPES.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setServiceType(st.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                serviceType === st.id
                  ? 'bg-[#101B35] text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-[#246BCE]'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </Card>

      {disclaimer && (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
          <Info className="h-4 w-4 text-[#246BCE]" />
          <span>{disclaimer}</span>
          {notice && <span className="ml-auto text-amber-700">{notice}</span>}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-6">
          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={<MapPin className="h-6 w-6" />}
              title={`No ${serviceType.replace('_', ' ')} found nearby`}
              description="No verified live records returned within this radius (strictly no fabricated listings). Try widening the radius or configuring GOOGLE_MAPS_API_KEY."
            />
          ) : (
            items.map((item, idx) => (
              <Card key={`${item.name}-${idx}`} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-[#101B35]">{item.name}</h3>
                    <p className="text-xs text-slate-500">{item.address || 'Address not provided'}</p>
                  </div>
                  {item.distance_km != null && <Badge tone="ocean">{item.distance_km} km</Badge>}
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  {item.rating != null && (
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                      <Star className="h-3.5 w-3.5 fill-current" /> {item.rating}
                    </span>
                  )}
                  {item.estimated_price_inr != null && (
                    <span>
                      Est. {formatINR(item.estimated_price_inr)} {item.price_is_estimate ? '(Estimate)' : ''}
                    </span>
                  )}
                  <span className="text-slate-400">Source: {item.source}</span>
                  {item.last_updated_at && (
                    <span className="text-slate-400">Updated: {new Date(item.last_updated_at).toLocaleDateString()}</span>
                  )}
                  {item.latitude != null && item.longitude != null && (
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${item.latitude},${item.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-auto inline-flex items-center gap-1 font-semibold text-[#246BCE] hover:underline"
                    >
                      Map <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </Card>
            ))
          )}
        </div>

        <Card className="p-4 lg:col-span-6">
          <IndiaLeafletMap markers={markers} center={[lat, lng]} zoom={13} heightClass="h-[520px]" />
        </Card>
      </div>
    </div>
  );
}

