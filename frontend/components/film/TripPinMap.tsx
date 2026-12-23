'use client';

import { useEffect, useRef } from 'react';
import type { LatLng } from '@/lib/types';
import 'leaflet/dist/leaflet.css';

export type End = 'pickup' | 'dropoff';

/** Map with two pins to set: tap to place the one being set, or drag either. OpenStreetMap tiles, darkened in CSS. */
export default function TripPinMap({ pickup, dropoff, setting, onPin }: {
  pickup: LatLng | null;
  dropoff: LatLng | null;
  setting: End;
  onPin: (end: End, at: LatLng) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const api = useRef<{ L: typeof import('leaflet'); map: import('leaflet').Map; pins: Partial<Record<End, import('leaflet').Marker>>; line: import('leaflet').Polyline } | null>(null);
  const now = useRef({ pickup, dropoff, setting, onPin });
  now.current = { pickup, dropoff, setting, onPin };
  const own = useRef(''); // the last change made on the map itself: the view must not jump for it

  const draw = () => {
    const a = api.current;
    if (!a) return;
    const { L, map } = a;
    (['pickup', 'dropoff'] as End[]).forEach((end) => {
      const at = now.current[end];
      const pin = a.pins[end];
      if (!at) { pin?.remove(); delete a.pins[end]; return; }
      if (pin) { pin.setLatLng(at); return; }
      const label = end === 'pickup' ? 'รับ' : 'ส่ง';
      const m = L.marker(at, {
        draggable: true,
        autoPan: true,
        keyboard: true,
        title: `จุด${label} ลากเพื่อย้าย`,
        icon: L.divIcon({ className: `fm-pin ${end}`, html: `<b>${label}</b>`, iconSize: [44, 56], iconAnchor: [22, 54] }),
      }).addTo(map);
      m.on('dragend', () => send(end, m.getLatLng()));
      a.pins[end] = m;
    });
    const pts = [now.current.pickup, now.current.dropoff].filter(Boolean) as LatLng[];
    a.line.setLatLngs(pts.length === 2 ? pts : []);
    const key = JSON.stringify(pts);
    if (own.current !== key && pts.length) {
      if (pts.length === 2) map.fitBounds(L.latLngBounds(pts), { padding: [56, 56], maxZoom: 14 });
      else map.setView(pts[0], 12);
    }
    own.current = '';
  };
  const send = (end: End, p: LatLng) => {
    const at = { lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) };
    const both = { pickup: now.current.pickup, dropoff: now.current.dropoff, [end]: at };
    own.current = JSON.stringify([both.pickup, both.dropoff].filter(Boolean));
    now.current.onPin(end, at);
  };

  useEffect(() => {
    let gone = false;
    let size: ResizeObserver | null = null;
    // The map library and its tiles load only when the visitor gets near this section.
    const near = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting || api.current) return;
      near.disconnect();
      const L = (await import('leaflet')).default as unknown as typeof import('leaflet');
      if (gone || !el.current) return;
      const map = L.map(el.current, { zoomControl: false, scrollWheelZoom: false, center: [13.7563, 100.5018], zoom: 10 });
      L.control.zoom({ position: 'bottomright', zoomInTitle: 'ซูมเข้า', zoomOutTitle: 'ซูมออก' }).addTo(map);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
      map.attributionControl.setPrefix(false);
      const line = L.polyline([], { color: '#e0233c', weight: 2, dashArray: '2 8', lineCap: 'round' }).addTo(map);
      map.on('click', (ev) => send(now.current.setting, ev.latlng));
      api.current = { L, map, pins: {}, line };
      size = new ResizeObserver(() => map.invalidateSize());
      size.observe(el.current);
      draw();
    }, { rootMargin: '400px' });
    near.observe(el.current!);
    return () => {
      gone = true;
      near.disconnect();
      size?.disconnect();
      api.current?.map.remove();
      api.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(draw, [pickup, dropoff]);

  return <div ref={el} className="fm-map" role="application" aria-label="แผนที่ปักหมุดจุดรับและจุดส่ง" />;
}
