'use client';

/** Driver Portal API client: same-origin /driver/api (proxied to Laravel /api/driver). */

export class DriverApiError extends Error {
  constructor(message: string, public status: number, public errors: Record<string, string[]> = {}, public code?: string) {
    super(message);
  }
}

export const DRIVER_API = '/driver/api';

export async function dfetch<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const isForm = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const res = await fetch(DRIVER_API + path, {
    method: init.method ?? 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    signal: init.signal,
    headers: {
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...(init.body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init.body === undefined ? undefined : isForm ? (init.body as FormData) : JSON.stringify(init.body),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (typeof window !== 'undefined') {
      if (res.status === 401 && !path.startsWith('/auth/login')) {
        window.location.replace(`/driver/login?next=${encodeURIComponent(window.location.pathname)}`);
      } else if (res.status === 403 && body.code === 'password_change_required' && !window.location.pathname.startsWith('/driver/account')) {
        window.location.replace('/driver/account?force=1');
      }
    }
    throw new DriverApiError(body.message ?? 'เกิดข้อผิดพลาด กรุณาลองใหม่', res.status, body.errors ?? {}, body.code);
  }
  return body as T;
}

export const dapi = {
  get: <T>(p: string, signal?: AbortSignal) => dfetch<T>(p, { signal }),
  post: <T>(p: string, body?: unknown) => dfetch<T>(p, { method: 'POST', body: body ?? {} }),
  del: <T>(p: string) => dfetch<T>(p, { method: 'DELETE' }),
};

export interface JobCard {
  code: string;
  status: string;
  driver_response: 'pending' | 'accepted' | 'declined' | 'expired' | null;
  offer_expires_at: string | null;
  trip_status: TripStatus | null;
  service_type: string;
  rental_type: string;
  pickup_address: string;
  dropoff_address: string;
  pickup_at: string;
  pickup_time: string;
  ends_at: string;
  distance_km: number | null;
  duration_min: number;
  passengers: number;
  customer_name: string;
  vehicle: string | null;
  /** Balance to collect unless the customer pays online. */
  outstanding: number;
  price_confirmed: boolean;
  uncollected_reason: string | null;
  is_cancelled: boolean;
}

export type TripStatus = 'started' | 'arrived' | 'picked_up' | 'dropped_off' | 'closed';

export interface JobDetail extends JobCard {
  /** The customer's payment page, opened on the driver's phone. */
  pay_path: string;
  cash_collected: { amount: number; at: string } | null;
  phone: string | null;
  note: string | null;
  pickup_lat: number | null;
  pickup_lng: number | null;
  pickup_map_url: string | null;
  dropoff_lat: number | null;
  dropoff_lng: number | null;
  dropoff_map_url: string | null;
  odometer_start: number | null;
  odometer_end: number | null;
  events: { status: TripStatus; at: string; odometer: number | null }[];
  media: { id: number; kind: string; label: string; url: string; lat: number | null; lng: number | null; taken_at: string }[];
}

export const STEP_ORDER: TripStatus[] = ['started', 'arrived', 'picked_up', 'dropped_off', 'closed'];

/** Best-effort current position (resolves null if denied/unavailable). */
export function getPosition(timeout = 5000): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout, maximumAge: 60000 },
    );
  });
}

const TZ = 'Asia/Bangkok';
export const tTime = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString('th-TH', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }) : '');
export const tDate = (iso: string | null | undefined, o: Intl.DateTimeFormatOptions = {}) =>
  iso ? new Date(iso).toLocaleDateString('th-TH', { timeZone: TZ, day: 'numeric', month: 'short', ...o }) : '';
export const baht = (n: number) => '฿' + Number(n).toLocaleString('th-TH');
export const hm = (min: number) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`;
export const durationText = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} ชม.${min % 60 ? ` ${String(min % 60).padStart(2, '0')} น.` : ''}` : `${min} นาที`);
