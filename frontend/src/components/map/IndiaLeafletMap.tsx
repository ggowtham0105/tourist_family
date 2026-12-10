import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

export interface MapMarkerPoint {
  id: string;
  title: string;
  subtitle?: string;
  latitude: number;
  longitude: number;
  order?: number;
  badge?: string;
  color?: string;
  href?: string;
  isRouteStop?: boolean;
  isHighlighted?: boolean;
  metaTag?: string;
}

interface IndiaLeafletMapProps {
  markers: MapMarkerPoint[];
  connectRoute?: boolean;
  heightClass?: string;
  center?: [number, number];
  zoom?: number;
  focusedId?: string | null;
  focusHighlighted?: boolean;
  onAddWaypoint?: (point: MapMarkerPoint) => void;
}

function escapeHtml(raw: string): string {
  return raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function IndiaLeafletMap({
  markers,
  connectRoute = false,
  heightClass = 'h-[420px]',
  center = [21.1458, 79.0882],
  zoom = 5,
  focusedId = null,
  focusHighlighted = false,
  onAddWaypoint,
}: IndiaLeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const markerMapRef = useRef<Map<string, L.Marker>>(new Map());
  const onAddRef = useRef(onAddWaypoint);
  onAddRef.current = onAddWaypoint;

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

    const allLatLngs: [number, number][] = [];
    const highlightedLatLngs: [number, number][] = [];
    const routeLatLngs: [number, number][] = [];

    valid.forEach((m, idx) => {
      const pos: [number, number] = [m.latitude, m.longitude];
      allLatLngs.push(pos);
      if (m.isHighlighted) highlightedLatLngs.push(pos);
      if (m.isRouteStop || m.order != null) routeLatLngs.push(pos);

      const badgeLabel = m.badge ?? (m.isHighlighted ? '★' : m.order ?? idx + 1);
      const pinColor = m.color || (m.isHighlighted ? '#D5A65B' : '#153D32');
      const size = m.isHighlighted ? 34 : 28;
      const anchor = size / 2;
      const ring = m.isHighlighted ? 'box-shadow:0 0 0 4px rgba(213,166,91,0.38),0 4px 12px rgba(16,44,37,0.4);' : 'box-shadow:0 3px 10px rgba(16,44,37,0.35);';

      const icon = L.divIcon({
        className: 'yv-map-pin',
        html: `<div style="background:${pinColor};color:#fff;width:${size}px;height:${size}px;border-radius:9999px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:${m.isHighlighted ? 14 : 12}px;border:2px solid #fff;${ring}">${escapeHtml(String(badgeLabel))}</div>`,
        iconSize: [size, size],
        iconAnchor: [anchor, anchor],
        popupAnchor: [0, -anchor],
      });

      const popupEl = document.createElement('div');
      popupEl.style.minWidth = '185px';
      popupEl.style.fontFamily = 'sans-serif';

      if (m.metaTag) {
        const tag = document.createElement('div');
        tag.textContent = m.metaTag;
        tag.style.cssText = m.isHighlighted
          ? 'display:inline-block;margin-bottom:4px;padding:2px 6px;border-radius:6px;background:#FEF3C7;color:#92400E;font-size:10px;font-weight:700;'
          : 'display:inline-block;margin-bottom:4px;padding:2px 6px;border-radius:6px;background:#DBEAFE;color:#1E40AF;font-size:10px;font-weight:700;';
        popupEl.appendChild(tag);
      }

      const titleEl = document.createElement('div');
      titleEl.textContent = m.title;
      titleEl.style.cssText = 'font-weight:700;color:#101B35;font-size:13px;';
      popupEl.appendChild(titleEl);

      if (m.subtitle) {
        const subEl = document.createElement('div');
        subEl.textContent = m.subtitle;
        subEl.style.cssText = 'color:#475569;font-size:11px;margin-top:2px;';
        popupEl.appendChild(subEl);
      }

      const actionsEl = document.createElement('div');
      actionsEl.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:8px;';

      const dirLink = document.createElement('a');
      dirLink.href = `https://www.google.com/maps/search/?api=1&query=${m.latitude},${m.longitude}`;
      dirLink.target = '_blank';
      dirLink.rel = 'noopener noreferrer';
      dirLink.textContent = 'Directions ↗';
      dirLink.style.cssText = 'color:#246BCE;font-weight:600;font-size:12px;';
      actionsEl.appendChild(dirLink);

      if (m.href) {
        const detailLink = document.createElement('a');
        detailLink.href = m.href;
        detailLink.textContent = 'Guide ↗';
        detailLink.style.cssText = 'color:#0F766E;font-weight:600;font-size:12px;';
        actionsEl.appendChild(detailLink);
      }

      if (onAddRef.current && !m.isRouteStop) {
        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.textContent = '+ Add to Route';
        addBtn.style.cssText =
          'background:#101B35;color:#fff;border:none;border-radius:6px;padding:4px 8px;font-size:11px;font-weight:700;cursor:pointer;';
        addBtn.addEventListener('click', () => {
          onAddRef.current?.(m);
        });
        actionsEl.appendChild(addBtn);
      }

      popupEl.appendChild(actionsEl);

      const marker = L.marker(pos, {
        icon,
        zIndexOffset: m.isHighlighted ? 600 : m.isRouteStop ? 200 : 0,
      }).bindPopup(popupEl);
      group.addLayer(marker);
      markerMapRef.current.set(m.id, marker);
    });

    if (connectRoute && routeLatLngs.length > 1) {
      L.polyline(routeLatLngs, {
        color: '#153D32',
        weight: 4,
        opacity: 0.85,
        dashArray: '8, 6',
      }).addTo(group);
    }

    const boundsTarget =
      focusHighlighted && highlightedLatLngs.length > 0
        ? highlightedLatLngs
        : routeLatLngs.length > 0 && !focusHighlighted
          ? routeLatLngs
          : allLatLngs;

    if (boundsTarget.length === 1) {
      map.setView(boundsTarget[0], 12);
    } else if (boundsTarget.length > 1) {
      map.fitBounds(boundsTarget, { padding: [40, 40] });
    }
    setTimeout(() => map.invalidateSize(), 100);
  }, [markers, connectRoute, focusHighlighted]);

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
