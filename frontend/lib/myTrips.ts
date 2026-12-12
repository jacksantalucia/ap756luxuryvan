import type { Booking } from './types';

/**
 * Customers have no account: this device remembers the bookings opened on it, with the key of each link,
 * so the customer finds them again under "การจองของฉัน".
 */
const KEY = 'ap756_trips';
/** Set on a driver's phone, where customers pay the balance: their bookings must not stay there. */
const SHARED = 'ap756_shared_device';
const DAY = 86400000;

export interface SavedTrip {
  code: string;
  key: string;
  route: string;
  vehicle: string;
  pickup_at: string;
  status: Booking['status'];
  pay_by: string | null;
}

export function readTrips(): SavedTrip[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]') as SavedTrip[];
    if (!Array.isArray(list)) return [];
    return list
      .filter((t) => t.code && t.key && new Date(t.pickup_at).getTime() > Date.now() - 30 * DAY)
      .filter((t) => !(t.status === 'pending_payment' && t.pay_by && new Date(t.pay_by).getTime() < Date.now()))
      .sort((a, b) => a.pickup_at.localeCompare(b.pickup_at));
  } catch {
    return [];
  }
}

function write(list: SavedTrip[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(-20)));
  } catch {
    /* storage blocked: the link and the phone number still open the booking */
  }
}

export function saveTrip(b: Booking) {
  try {
    if (localStorage.getItem(SHARED)) return;
  } catch {
    return;
  }
  const rest = readTrips().filter((t) => t.code !== b.code);
  if (['cancelled', 'expired'].includes(b.status)) return write(rest);
  write([...rest, { code: b.code, key: b.key, route: `${b.pickup_address} → ${b.dropoff_address}`, vehicle: b.vehicle.name, pickup_at: b.pickup_at, status: b.status, pay_by: b.pay_by ?? null }]);
}

export const forgetTrip = (code: string) => write(readTrips().filter((t) => t.code !== code));

export function markSharedDevice() {
  try {
    localStorage.setItem(SHARED, '1');
  } catch {
    /* ignore */
  }
}

/** The key for a booking page: from the link itself, else remembered on this device. Browser only. */
export function keyFor(code: string): string {
  return new URLSearchParams(window.location.search).get('k') || readTrips().find((t) => t.code === code)?.key || '';
}

export const tripHref = (t: { code: string; key: string }, page: 'booking' | 'payment' = 'booking') => `/${page}/${t.code}?k=${t.key}`;
