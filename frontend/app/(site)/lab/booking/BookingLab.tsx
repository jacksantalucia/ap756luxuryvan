'use client';

import { useState } from 'react';
import BookingView from '@/components/BookingView';
import { fallbackFleet } from '@/lib/fleet';
import type { Booking } from '@/lib/types';

const driver = { name: 'สมชาย (ชาย)', plate: 'ฮข 7560', phone: '0800000000' };

/** A made-up booking: the QR code and the links here open no real one. */
const base: Booking = {
  code: 'APWB8S55LE', key: 'SampleKeySampleKeySampleKey12345', status: 'deposit_paid', trip_status: null, driver: null,
  customer_name: 'สมศรี ใจดี', phone: '080•••••88', service_type: 'airport', rental_type: 'transfer',
  pickup_address: 'สนามบินสุวรรณภูมิ (BKK)', pickup_map_url: null, dropoff_address: 'โรงแรมฮิลตัน พัทยา', dropoff_map_url: null,
  pickup_at: '2027-01-08T09:00:00+07:00', return_at: null, passengers: 4, distance_km: 126,
  estimated_price: 5130, price_confirmed: false, price_breakdown: [{ label: 'ค่าบริการเริ่มต้น', amount: 3900 }, { label: 'ค่าระยะทาง', amount: 1030 }, { label: 'ค่าธรรมเนียมสนามบิน/ที่จอดรถ', amount: 200 }],
  paid_amount: 1539, outstanding: 3591, deposit: 1539, pay_by: null, vehicle: fallbackFleet[0], payments: [],
};

const STATES: [string, Partial<Booking>][] = [
  ['รอชำระเงิน', { status: 'pending_payment', paid_amount: 0, outstanding: 5130, pay_by: '2027-01-02T09:00:00+07:00' }],
  ['จ่ายมัดจำแล้ว', {}],
  ['ยืนยันแล้ว', { status: 'confirmed', price_confirmed: true }],
  ['ได้คนขับ', { status: 'confirmed', price_confirmed: true, driver: { ...driver, phone: null } }],
  ['กำลังมารับ', { status: 'confirmed', price_confirmed: true, driver, trip_status: 'started' }],
  ['ถึงจุดรับ', { status: 'confirmed', price_confirmed: true, driver, trip_status: 'arrived' }],
  ['รับแล้ว', { status: 'confirmed', price_confirmed: true, driver, trip_status: 'picked_up' }],
  ['ส่งถึงแล้ว', { status: 'completed', price_confirmed: true, trip_status: 'closed', paid_amount: 5130, outstanding: 0 }],
  ['ยกเลิก', { status: 'cancelled' }],
];

export default function BookingLab() {
  const [state, setState] = useState(4);
  const [car, setCar] = useState('toyota-alphard-40');
  const vehicle = fallbackFleet.find((v) => v.slug === car) ?? fallbackFleet[0];

  return (
    <>
      <div className="container bk-lab">
        <p className="mut small">ตัวอย่างหน้าการจอง (ข้อมูลสมมติ) กดเพื่อดูแต่ละสถานะ</p>
        <div className="chips">
          {STATES.map(([label], i) => <button key={label} type="button" className={`chip sm${i === state ? ' on' : ''}`} aria-pressed={i === state} onClick={() => setState(i)}>{label}</button>)}
        </div>
        <div className="chips">
          {fallbackFleet.map((v) => <button key={v.slug} type="button" className={`chip sm${v.slug === car ? ' on' : ''}`} aria-pressed={v.slug === car} onClick={() => setCar(v.slug)}>{v.model}</button>)}
        </div>
      </div>
      <BookingView b={{ ...base, vehicle, ...STATES[state][1] }} />
    </>
  );
}
