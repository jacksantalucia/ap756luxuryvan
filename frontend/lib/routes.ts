// Popular routes for the homepage trip bar (and the lab's route map): airports to the provinces of the
// CMS "thai_journey" scenes (lib/journey.ts). A scene is offered there only if its key has a pin here.
import { DEFAULT_STOPS } from './journey';
import type { LatLng } from './types';

export interface Airport extends LatLng {
  key: 'bkk' | 'dmk' | 'utp';
  code: string;
  name: string;
  short: string;
}

export const AIRPORTS: Airport[] = [
  { key: 'bkk', code: 'BKK', name: 'สนามบินสุวรรณภูมิ', short: 'สุวรรณภูมิ', lat: 13.69, lng: 100.7501 },
  { key: 'dmk', code: 'DMK', name: 'สนามบินดอนเมือง', short: 'ดอนเมือง', lat: 13.9126, lng: 100.6068 },
  { key: 'utp', code: 'UTP', name: 'สนามบินอู่ตะเภา', short: 'อู่ตะเภา', lat: 12.6799, lng: 101.005 },
];

/** Drop-off pin per scene key (city centre or the landmark the scene paints). */
export const DESTINATION_PINS: Record<string, LatLng> = {
  bangkok: { lat: 13.7466, lng: 100.5393 },
  pattaya: { lat: 12.9276, lng: 100.8771 },
  khaoyai: { lat: 14.5078, lng: 101.379 }, // the park's northern checkpoint (Pak Chong side)
  huahin: { lat: 12.5684, lng: 99.9577 },
  chiangmai: { lat: 18.7883, lng: 98.9853 },
};

export interface Destination extends LatLng {
  key: string;
  city: string;
  desc: string | null;
}

/** CMS scenes that have a pin, in CMS order. */
export function destinationsFrom(stops: { key: string; city: string; desc: string | null }[]): Destination[] {
  return stops.filter((s) => DESTINATION_PINS[s.key]).map((s) => ({ key: s.key, city: s.city, desc: s.desc, ...DESTINATION_PINS[s.key] }));
}

/** Rough door-to-door time for a road distance: slower in town, faster on highways. */
export function driveTime(km: number, words = { hour: 'ชม.', minute: 'นาที' }): string {
  const hours = km < 40 ? km / 35 : km < 250 ? 0.4 + km / 75 : 0.6 + km / 80;
  const totalMin = Math.max(15, Math.round((hours * 60) / 5) * 5);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h ? `${h} ${words.hour}${m ? ` ${m} ${words.minute}` : ''}` : `${m} ${words.minute}`;
}

/** Booking form with the route picked on the homepage already filled in. */
export function bookingHref(airport: Airport['key'], dest: string | null): string {
  return `/booking?service=airport&from=${airport}${dest ? `&to=${dest}` : ''}`;
}

/** The places behind ?from= and ?to= of bookingHref, named in the page's language; null for anything unknown. */
export function routeFromParams(from: string | null, to: string | null, names: Record<string, { name: string }> = {}) {
  const airport = AIRPORTS.find((a) => a.key === from) ?? null;
  const city = to && Object.hasOwn(DESTINATION_PINS, to) ? DEFAULT_STOPS.find((s) => s.key === to)?.city : undefined;
  return {
    pickup: airport && { name: names[airport.key]?.name ?? airport.name, coords: { lat: airport.lat, lng: airport.lng } },
    dropoff: city && to ? { name: names[to]?.name ?? city, coords: DESTINATION_PINS[to] } : null,
  };
}
