import type { Booking, LatLng, Quote, RentalType, ServiceType, Vehicle } from './types';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api';

export class ApiError extends Error {
  constructor(message: string, public status: number, public errors: Record<string, string[]> = {}) {
    super(message);
  }
}

/** Browser calls to the API. Server pages read through lib/serverData.ts instead. */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(body.message ?? 'เกิดข้อผิดพลาด กรุณาลองใหม่', res.status, body.errors ?? {});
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
