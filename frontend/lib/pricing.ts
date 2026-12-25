import { fill } from './i18n/text';
import type { LatLng, Quote, RentalType, ServiceType, Vehicle } from './types';

/**
 * Client-side mirror of backend/app/Services/PricingService.php.
 * Used only as an offline fallback; the API result is authoritative.
 */
const ROAD_FACTOR = 1.3;
const AIRPORT_FEE = 200;
const NIGHT_SURCHARGE = 0.15;
const DEPOSIT_PERCENT = 30;

/**
 * The price lines and notes as PricingService.php (and staff, for the usual changes to a price) writes them. They are kept
 * in Thai with the booking, for the back office; the customer site recognises them by these patterns and shows them in the
 * visitor's language (priceLabel). Anything else staff typed is shown as typed.
 */
export const PRICE_TH = {
  base: 'ค่าบริการเริ่มต้น (รวม {n} กม.)',
  distance: 'ระยะทางเพิ่ม {n} กม. × ฿{rate}',
  airport: 'ค่าธรรมเนียมสนามบิน/ที่จอดรถ',
  hourly: 'เหมาชั่วโมง {n} ชม. × ฿{rate}',
  daily: 'เหมารายวัน {n} วัน × ฿{rate}',
  night: 'ค่าบริการกลางคืน (22:00-06:00) 15%',
  tolls: 'ค่าทางด่วน',
  tollsParking: 'ค่าทางด่วน/ที่จอด',
  extraStop: 'แวะจุดรับเพิ่ม',
  regular: 'ส่วนลดลูกค้าประจำ',
  waiting: 'ค่ารอเพิ่ม {n} ชม.',
  adjusted: 'ปรับราคาตามที่ทีมงานยืนยัน',
  minHours: 'ขั้นต่ำ {n} ชั่วโมง',
  dailyNote: 'รวมคนขับ น้ำมัน วันละไม่เกิน 10 ชม.',
  pinNote: 'ปักหมุดจุดรับ-ส่งด้วยลิงก์ Google Maps เพื่อคำนวณระยะทางจริง',
};
export type PriceWords = typeof PRICE_TH;

const patterns = (Object.keys(PRICE_TH) as (keyof PriceWords)[]).map((key) => ({
  key,
  re: new RegExp(`^${PRICE_TH[key].replace(/[().*+/]/g, '\\$&').replace(/\{(\w+)\}/g, '(?<$1>[\\d,.]+)')}$`),
}));

/** A price line or note in the visitor's language. */
export function priceLabel(label: string, words: PriceWords): string {
  for (const { key, re } of patterns) {
    const m = label.trim().match(re);
    if (m) return fill(words[key], m.groups);
  }
  return label;
}

export function roadDistanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))) * ROAD_FACTOR * 10) / 10;
}

function hoursBetween(start: Date, end: Date | null): number {
  if (!end || end <= start) return 0;
  return Math.ceil((end.getTime() - start.getTime()) / 3_600_000);
}

const fmt = (n: number) => n.toLocaleString('th-TH');

export function estimate(
  v: Vehicle,
  rental: RentalType,
  service: ServiceType,
  pickupAt: Date,
  returnAt: Date | null,
  from: LatLng | null,
  to: LatLng | null,
  passengers: number,
): Quote {
  const p = v.pricing;
  const lines: Quote['lines'] = [];
  const notes: string[] = [];
  const distance = from && to ? roadDistanceKm(from, to) : null;

  if (rental === 'hourly') {
    const hours = hoursBetween(pickupAt, returnAt);
    const billed = Math.max(hours, p.min_hours);
    lines.push({ label: fill(PRICE_TH.hourly, { n: billed, rate: fmt(p.hourly_rate) }), amount: billed * p.hourly_rate });
    if (hours < p.min_hours) notes.push(fill(PRICE_TH.minHours, { n: p.min_hours }));
  } else if (rental === 'daily') {
    const days = Math.max(1, Math.ceil(hoursBetween(pickupAt, returnAt) / 24));
    lines.push({ label: fill(PRICE_TH.daily, { n: days, rate: fmt(p.daily_rate) }), amount: days * p.daily_rate });
    notes.push(PRICE_TH.dailyNote);
  } else {
    lines.push({ label: fill(PRICE_TH.base, { n: p.included_km }), amount: p.base_fare });
    if (distance === null) {
      notes.push(PRICE_TH.pinNote);
    } else if (distance > p.included_km) {
      const extra = Math.ceil(distance - p.included_km);
      lines.push({ label: fill(PRICE_TH.distance, { n: extra, rate: p.price_per_km }), amount: extra * p.price_per_km });
    }
  }

  if (service === 'airport') lines.push({ label: PRICE_TH.airport, amount: AIRPORT_FEE });

  let subtotal = lines.reduce((s, l) => s + l.amount, 0);
  // Night surcharge is based on Bangkok local time regardless of the browser's zone.
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Bangkok' }).format(pickupAt)) % 24;
  if (hour >= 22 || hour < 6) {
    const night = Math.round(subtotal * NIGHT_SURCHARGE);
    lines.push({ label: PRICE_TH.night, amount: night });
    subtotal += night;
  }

  const total = Math.ceil(subtotal / 10) * 10;
  return {
    vehicle: v.slug,
    fits: v.seats >= passengers,
    distance_km: distance,
    lines,
    notes,
    total,
    deposit: Math.ceil((total * DEPOSIT_PERCENT) / 100 / 10) * 10,
    deposit_percent: DEPOSIT_PERCENT,
  };
}

export const baht = (n: number) => `฿${Math.round(n).toLocaleString('th-TH')}`;
