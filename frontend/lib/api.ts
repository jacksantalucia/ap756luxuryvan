import { pageLang } from './i18n/config';
import type { Booking, LatLng, Quote, RentalType, ServiceType, Vehicle } from './types';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api';

export class ApiError extends Error {
  constructor(message: string, public status: number, public errors: Record<string, string[]> = {}) {
    super(message);
  }
}

/** The API writes its messages in the page's language when it is told which one; without it, Thai. */
export function apiUrl(path: string): string {
  const lang = pageLang();
  return lang === 'th' ? `${API_URL}${path}` : `${API_URL}${path}${path.includes('?') ? '&' : '?'}lang=${lang}`;
}

/** Browser calls to the API. Server pages read through lib/serverData.ts instead. */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(apiUrl(path), {
    ...init,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(body.message ?? '', res.status, body.errors ?? {}); // without a message the page uses its own words
  }
  return body as T;
}

export interface TripInput {
  service_type: ServiceType;
  rental_type: RentalType;
  pickup_at: string;
  return_at?: string | null;
  passengers: number;
  pickup?: LatLng | null;
  dropoff?: LatLng | null;
  vehicle?: string;
}

export const api = {
  vehicles: () => request<Vehicle[]>('/vehicles'),
  resolveMap: (url: string) => request<LatLng & { name: string | null; url: string; approximate: boolean }>('/maps/resolve', { method: 'POST', body: JSON.stringify({ url }) }),
  quote: (input: TripInput) => request<{ quotes: Quote[] }>('/quote', { method: 'POST', body: JSON.stringify(input) }),
  createBooking: (input: Record<string, unknown>) => request<Booking>('/bookings', { method: 'POST', body: JSON.stringify(input) }),
  booking: (code: string, key: string) => request<Booking>(`/bookings/${encodeURIComponent(code)}`, { cache: 'no-store', headers: { 'X-Booking-Key': key } }),
  lookup: (code: string, phone: string) => request<Booking>('/bookings/lookup', { method: 'POST', body: JSON.stringify({ code, phone }) }),
  pay: (code: string, key: string, method: 'card' | 'qr_promptpay', plan: 'deposit' | 'full') =>
    request<{ payment_id: number; amount: number; checkout_url: string; mock: boolean }>(`/bookings/${encodeURIComponent(code)}/payments`, {
      method: 'POST',
      headers: { 'X-Booking-Key': key },
      body: JSON.stringify({ method, plan }),
    }),
  mockComplete: (paymentId: string) => request<{ ok: boolean; booking: string }>(`/payments/${encodeURIComponent(paymentId)}/mock-complete`, { method: 'POST' }),
};
