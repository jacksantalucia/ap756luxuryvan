'use client';

import { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';

/**
 * Pickup → drop-off map (OpenStreetMap tiles, no API key). Draws a dashed red
 * line between the two pins; turn-by-turn navigation opens in Google Maps.
 */
export default function TripMap({ from, to }: { from: [number, number] | null; to: [number, number] | null }) {
  const el = useRef<HTMLDivElement>(null);
  // Rebuild only when the coordinates actually change (arrays are new on every render).
  const key = JSON.stringify([from, to]);

  useEffect(() => {
    let map: import('leaflet').Map | null = null;
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !el.current) return;
      map = L.map(el.current, { zoomControl: false, attributionControl: true });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap',
      }).addTo(map);

      const pin = (color: string, square = false) =>
        L.divIcon({
          className: '',
          html: `<div style="width:22px;height:22px;border-radius:${square ? '5px' : '50%'};background:${color};border:4px solid #fff;box-shadow:0 0 0 8px ${square ? 'rgba(23,23,27,.15)' : 'rgba(200,16,46,.2)'}"></div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        });
      const pts: [number, number][] = [];
      if (from) {
        L.marker(from, { icon: pin('#c8102e') }).addTo(map);
        pts.push(from);
      }
      if (to) {
        L.marker(to, { icon: pin('#17171b', true) }).addTo(map);
        pts.push(to);
      }
      if (pts.length === 2) {
        L.polyline(pts, { color: '#c8102e', weight: 5, dashArray: '10 10', lineCap: 'round' }).addTo(map);
        map.fitBounds(L.latLngBounds(pts), { padding: [60, 60] });
      } else if (pts.length === 1) {
        map.setView(pts[0], 14);
      } else {
        map.setView([13.7563, 100.5018], 11); // Bangkok
      }
    })();
    return () => {
      cancelled = true;
      map?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return <div ref={el} className="map" role="img" aria-label="แผนที่จุดรับและจุดส่ง" />;
}
