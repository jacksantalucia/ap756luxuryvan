import type { Translations } from '../i18n/content';

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  is_active: boolean;
  must_change_password: boolean;
  last_login_at: string | null;
  last_login_ip: string | null;
  role: { id: number; key: string; name: string } | null;
  created_at: string | null;
  active_sessions?: number;
}

export interface Session {
  user: AdminUser;
  permissions: string[];
}

export interface Order {
  id: number;
  code: string;
  status: string;
  status_label: string;
  price_status: 'estimated' | 'confirmed';
  customer_id: number | null;
  customer_name: string;
  phone: string;
  customer_tier: string | null;
  service_type: 'airport' | 'business' | 'private';
  rental_type: 'transfer' | 'hourly' | 'daily';
  pickup_address: string;
  dropoff_address: string;
  pickup_at: string;
  return_at: string | null;
  ends_at: string | null;
  passengers: number;
  vehicle_id: number;
  vehicle: string | null;
  vehicle_slug: string | null;
  driver_id: number | null;
  driver: string | null;
  driver_response: 'pending' | 'accepted' | 'declined' | 'expired' | null;
  offer_expires_at: string | null;
  trip_status: 'started' | 'arrived' | 'picked_up' | 'dropped_off' | 'closed' | null;
  estimated_price: number;
  final_price: number | null;
  total: number;
  paid_amount: number;
  outstanding: number;
  source?: 'web' | 'chat' | 'admin' | 'agent';
  /** Told by the first two letters of the code; null for the old AP numbers. */
  channel_label?: string | null;
  agent_id?: number | null;
  created_at: string;
}

export interface OrderDetail extends Order {
  pickup_map_url: string | null;
  dropoff_map_url: string | null;
  pickup_lat: number | null;
  pickup_lng: number | null;
  dropoff_lat: number | null;
  dropoff_lng: number | null;
  distance_km: number | null;
  note: string | null;
  price_breakdown: { label: string; amount: number }[];
  price_adjustments: { label: string; amount: number }[];
  deposit: number;
  confirmed_by: string | null;
  confirmed_at: string | null;
  admin_note: string | null;
  cancel_reason: string | null;
  uncollected_reason: string | null;
  customer_link: string;
  assigned_at: string | null;
  odometer_start: number | null;
  odometer_end: number | null;
  /** Agent Program: who referred this booking, the rate at booking time and its commission. */
  agent: { id: number; code: string | null; name: string; status: string; rate: number | null; commission: import('./agents').Commission | null } | null;
  trip_events: { status: string; label: string; at: string; lat: number | null; lng: number | null; odometer: number | null; note: string | null }[];
  media: { id: number; kind: string; label: string; lat: number | null; lng: number | null; taken_at: string }[];
  payments: { id: number; provider: string; method: string; plan: string; amount: number; status: string; reference_id: string; paid_at: string | null; created_at: string }[];
}

export interface Paged<T> {
  data: T[];
  meta: { page: number; last_page: number; total: number; sum?: number; pending?: number };
}

export interface Customer {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  line_id: string | null;
  company: string | null;
  tax_id: string | null;
  address: string | null;
  tier: 'regular' | 'vip' | 'corporate';
  tags: string[];
  notes: string | null;
  bookings_count: number;
  total_value: number;
  total_paid: number;
  last_trip_at: string | null;
  created_at: string;
}

export interface Driver {
  id: number;
  name: string;
  nickname: string | null;
  phone: string;
  line_id: string | null;
  license_no: string | null;
  license_expiry: string | null;
  license_expiring: boolean;
  vehicle_id: number | null;
  vehicle: string | null;
  plate_no: string | null;
  status: 'active' | 'off' | 'inactive';
  languages: string[];
  rating: number;
  notes: string | null;
  trips_today?: number;
  trips_upcoming?: number;
  trips_done_30d?: number;
  is_available: boolean;
  has_account: boolean;
  account_active: boolean | null;
  account_must_change: boolean | null;
  last_login_at: string | null;
  clock_in?: string | null;
  clock_out?: string | null;
}

export interface Suggestion {
  driver_id: number;
  name: string;
  nickname: string | null;
  phone: string;
  vehicle: string | null;
  plate_no: string | null;
  available: boolean;
  score: number;
  reasons: string[];
  blockers: string[];
  trips_today: number;
  current: boolean;
}

export interface Expense {
  id: number;
  spent_on: string;
  category: string;
  category_label: string;
  description: string;
  amount: number;
  vat_amount: number;
  withholding_tax: number;
  vendor: string | null;
  receipt_no: string | null;
  booking_code: string | null;
  driver_id: number | null;
  driver: string | null;
  vehicle_id: number | null;
  vehicle: string | null;
  created_by: string | null;
  status: 'pending' | 'approved' | 'rejected';
  liters: number | null;
  odometer: number | null;
  has_receipt: boolean;
  reject_reason: string | null;
  from_driver: boolean;
  created_at: string | null;
}

export interface CmsItem {
  id: number;
  type: 'announcement' | 'promotion' | 'faq';
  title: string;
  body: string | null;
  link_url: string | null;
  image_url: string | null;
  starts_at: string | null;
  ends_at: string | null;
  is_published: boolean;
  sort: number;
  translations?: Translations<{ title: string; body: string }>;
}

export interface VehicleRow {
  id: number;
  slug: string;
  brand: string;
  model: string;
  tagline: string | null;
  description: string | null;
  seats: number;
  luggage: number;
  color: string;
  body_style: 'van' | 'mpv' | 'sedan';
  badge: string | null;
  base_fare: number;
  included_km: number;
  price_per_km: number;
  hourly_rate: number;
  min_hours: number;
  daily_rate: number;
  amenities: string[];
  rating: number;
  is_active: boolean;
  sort: number;
  bookings_count: number;
  translations?: Translations<{ tagline: string; description: string; badge: string; amenities: string[] }>;
}
