import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

export interface MapMarkerPoint {
  id: string;
  title: string;
  subtitle?: string;
  latitude: number;
  longitude: number;
  order?: number;
  color?: string;
  href?: string;
}

interface IndiaLeafletMapProps {
  markers: MapMarkerPoint[];
  connectRoute?: boolean;
  heightClass?: string;
  center?: [number, number];
  zoom?: number;
  focusedId?: string | null;
}

export function IndiaLeafletMap({
  markers,
  connectRoute = false,
  heightClass = 'h-[420px]',
  center = [21.1458, 79.0882],
  zoom = 5,
  focusedId = null,
}: IndiaLeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const markerMapRef = useRef<Map<string, L.Marker>>(new Map());

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center,
      zoom,
      scrollWheelZoom: false,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© OpenStreetMap contributors',
    }).addTo(map);
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    markerMapRef.current.clear();

    const valid = markers.filter(
      (m) => Number.isFinite(m.latitude) && Number.isFinite(m.longitude)
    );

    if (valid.length === 0) {
      map.setView(center, zoom);
      return;
    }

    const latlngs: [number, number][] = [];
    valid.forEach((m, idx) => {
      const pos: [number, number] = [m.latitude, m.longitude];
      latlngs.push(pos);
      const badgeLabel = m.order ?? idx + 1;
      const pinColor = m.color || '#246BCE';
      const icon = L.divIcon({
        className: 'yv-map-pin',
        html: `<div style="background:${pinColor};color:#fff;width:28px;height:28px;border-radius:9999px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;border:2px solid #fff;box-shadow:0 3px 10px rgba(16,27,53,0.35);">${badgeLabel}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        popupAnchor: [0, -14],
      });

      const safeTitle = m.title.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const safeSub = (m.subtitle || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const gmaps = `https://www.google.com/maps/search/?api=1&query=${m.latitude},${m.longitude}`;
      const marker = L.marker(pos, { icon }).bindPopup(
        `<div style="min-width:160px;font-family:sans-serif;">
          <div style="font-weight:700;color:#101B35;font-size:13px;">${safeTitle}</div>
          ${safeSub ? `<div style="color:#475569;font-size:11px;margin-top:2px;">${safeSub}</div>` : ''}
          <a href="${gmaps}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;color:#246BCE;font-weight:600;font-size:12px;">Directions ↗</a>
        </div>`
      );
      group.addLayer(marker);
      markerMapRef.current.set(m.id, marker);
    });

    if (connectRoute && latlngs.length > 1) {
      L.polyline(latlngs, {
        color: '#18A999',
        weight: 4,
        opacity: 0.85,
        dashArray: '8, 6',
      }).addTo(group);
    }

    if (latlngs.length === 1) {
      map.setView(latlngs[0], 12);
    } else {
      map.fitBounds(latlngs, { padding: [36, 36] });
    }
    setTimeout(() => map.invalidateSize(), 100);
  }, [markers, connectRoute]);

  useEffect(() => {
    if (!focusedId || !mapRef.current) return;
    const target = markerMapRef.current.get(focusedId);
    if (target) {
      mapRef.current.setView(target.getLatLng(), 13, { animate: true });
      target.openPopup();
    }
  }, [focusedId]);

  return (
    <div
      ref={containerRef}
      className={`w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 ${heightClass}`}
      aria-label="Interactive India Travel Map"
    />
  );
}

