'use client';

// Selected route (airport → destination) shared by the trip bar and the route map, plus a cached
// "from ฿…" quote per route from the real pricing API (POST /quote).
import { useEffect, useState, useSyncExternalStore } from 'react';
import { api } from '@/lib/api';
import { AIRPORTS, type Airport, type Destination } from '@/lib/routes';

type Route = { airport: Airport['key']; dest: string | null };

let route: Route = { airport: 'bkk', dest: null };
const listeners = new Set<() => void>();

export function setRoute(next: Partial<Route>) {
  route = { ...route, ...next };
  listeners.forEach((l) => l());
}

export function useRoute(): Route {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => route,
    () => route,
  );
}

export interface RouteQuote {
  total: number;
  km: number | null;
  vehicle: string;
}

const cache = new Map<string, Promise<RouteQuote | null>>();

/** Cheapest vehicle that fits 4 passengers, airport transfer tomorrow at 10:00 (no night surcharge). */
function fetchQuote(airport: Airport, dest: Destination): Promise<RouteQuote | null> {
  const key = `${airport.key}-${dest.key}`;
  let p = cache.get(key);
  if (!p) {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    const pad = (n: number) => String(n).padStart(2, '0');
    p = api
      .quote({
        service_type: 'airport',
        rental_type: 'transfer',
        pickup_at: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T10:00:00+07:00`,
        passengers: 4,
        pickup: { lat: airport.lat, lng: airport.lng },
        dropoff: { lat: dest.lat, lng: dest.lng },
      })
      .then(({ quotes }) => {
        const best = quotes.filter((q) => q.fits).sort((a, b) => a.total - b.total)[0];
        return best ? { total: best.total, km: best.distance_km, vehicle: best.vehicle } : null;
      })
      .catch(() => {
        cache.delete(key);
        return null;
      });
    cache.set(key, p);
  }
  return p;
}

export function useRouteQuote(airportKey: Airport['key'], dest: Destination | null) {
  const [state, setState] = useState<{ key: string; quote: RouteQuote | null; loading: boolean }>({ key: '', quote: null, loading: false });
  const airport = AIRPORTS.find((a) => a.key === airportKey)!;
  const key = dest ? `${airportKey}-${dest.key}` : '';
  useEffect(() => {
    if (!dest) return;
    let live = true;
    setState({ key, quote: null, loading: true });
    fetchQuote(airport, dest).then((quote) => live && setState({ key, quote, loading: false }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state.key === key ? state : { key, quote: null, loading: !!dest };
}
