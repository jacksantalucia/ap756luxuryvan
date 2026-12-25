import type { Translations } from './i18n/content';

export type SeatType = 'driver' | 'front' | 'captain' | 'bench' | 'gap';

export interface Seat {
  t: SeatType;
  name?: string;
  f?: string[];
}

export interface Vehicle {
  slug: string;
  brand: string;
  model: string;
  name: string;
  tagline: string | null;
  description: string | null;
  seats: number;
  luggage: number;
  color: string;
  /** 3D model shape: high-roof van or MPV. */
  body_style?: 'van' | 'mpv' | 'sedan';
  badge: string | null;
  rating: number;
  pricing: {
    base_fare: number;
    included_km: number;
    price_per_km: number;
    hourly_rate: number;
    min_hours: number;
    daily_rate: number;
  };
  amenities: string[];
  seat_layout: Seat[][];
  /** English and Chinese entered in the back office. lib/serverData.ts puts the right one in place and drops the rest. */
  translations?: Translations<Pick<Vehicle, 'tagline' | 'description' | 'badge' | 'amenities'>>;
}

export type ServiceType = 'airport' | 'business' | 'private';
export type RentalType = 'transfer' | 'hourly' | 'daily';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Quote {
  vehicle: string;
  fits: boolean;
  distance_km: number | null;
  lines: { label: string; amount: number }[];
  notes: string[];
  total: number;
  deposit: number;
  deposit_percent: number;
}

export interface Booking {
  code: string;
  /** Secret part of the customer's link. */
  key: string;
  trip_status: string | null;
  /** Set once the driver accepted, until the trip is over; the phone only from the day before. */
  driver: { name: string; plate: string | null; phone: string | null } | null;
  status: 'pending_payment' | 'deposit_paid' | 'paid' | 'confirmed' | 'completed' | 'cancelled' | 'expired';
  customer_name: string;
  phone: string;
  service_type: ServiceType;
  rental_type: RentalType;
  pickup_address: string;
  pickup_map_url: string | null;
  dropoff_address: string;
  dropoff_map_url: string | null;
  pickup_at: string;
  return_at: string | null;
  passengers: number;
  distance_km: number | null;
  estimated_price: number;
  /** Staff reviewed the price: estimated_price is then the net price. */
  price_confirmed: boolean;
  price_breakdown: { label: string; amount: number }[];
  paid_amount: number;
  outstanding: number;
  deposit: number;
  /** Unpaid bookings are released after this time (null once paid). */
  pay_by?: string | null;
  vehicle: Vehicle;
  payments: { id: number; by_driver?: boolean; method: string; plan: string; amount: number; status: string; paid_at: string | null }[];
}
