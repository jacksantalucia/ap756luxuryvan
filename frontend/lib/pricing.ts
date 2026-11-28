import type { LatLng, Quote, RentalType, ServiceType, Vehicle } from './types';

/**
 * Client-side mirror of backend/app/Services/PricingService.php.
 * Used only as an offline fallback; the API result is authoritative.
 */
const ROAD_FACTOR = 1.3;
const AIRPORT_FEE = 200;
const NIGHT_SURCHARGE = 0.15;
const DEPOSIT_PERCENT = 30;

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
    lines.push({ label: `เหมาชั่วโมง ${billed} ชม. × ฿${fmt(p.hourly_rate)}`, amount: billed * p.hourly_rate });
    if (hours < p.min_hours) notes.push(`ขั้นต่ำ ${p.min_hours} ชั่วโมง`);
  } else if (rental === 'daily') {
    const days = Math.max(1, Math.ceil(hoursBetween(pickupAt, returnAt) / 24));
    lines.push({ label: `เหมารายวัน ${days} วัน × ฿${fmt(p.daily_rate)}`, amount: days * p.daily_rate });
    notes.push('รวมคนขับ น้ำมัน วันละไม่เกิน 10 ชม.');
  } else {
    lines.push({ label: `ค่าบริการเริ่มต้น (รวม ${p.included_km} กม.)`, amount: p.base_fare });
    if (distance === null) {
      notes.push('ปักหมุดจุดรับ-ส่งด้วยลิงก์ Google Maps เพื่อคำนวณระยะทางจริง');
    } else if (distance > p.included_km) {
      const extra = Math.ceil(distance - p.included_km);
      lines.push({ label: `ระยะทางเพิ่ม ${extra} กม. × ฿${p.price_per_km}`, amount: extra * p.price_per_km });
    }
  }

  if (service === 'airport') lines.push({ label: 'ค่าธรรมเนียมสนามบิน/ที่จอดรถ', amount: AIRPORT_FEE });

  let subtotal = lines.reduce((s, l) => s + l.amount, 0);
  // Night surcharge is based on Bangkok local time regardless of the browser's zone.
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Bangkok' }).format(pickupAt)) % 24;
  if (hour >= 22 || hour < 6) {
    const night = Math.round(subtotal * NIGHT_SURCHARGE);
    lines.push({ label: 'ค่าบริการกลางคืน (22:00-06:00) 15%', amount: night });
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
