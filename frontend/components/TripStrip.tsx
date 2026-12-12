'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { readTrips, tripHref, type SavedTrip } from '@/lib/myTrips';
import { IconNext } from './Icons';

/** Home page: the next trip booked on this device, one tap away. */
export default function TripStrip() {
  const [t, setT] = useState<SavedTrip | null>(null);
  useEffect(() => setT(readTrips().find((x) => x.status !== 'completed' && new Date(x.pickup_at).getTime() > Date.now() - 12 * 3600000) ?? null), []);
  if (!t) return null;
  const day = new Date(t.pickup_at).toLocaleString('th-TH', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' });
  return (
    <Link href={tripHref(t, t.status === 'pending_payment' ? 'payment' : 'booking')} className="trip-strip">
      <span className="grow">
        <b>{t.status === 'pending_payment' ? 'การจองของคุณรอชำระเงิน' : 'ทริปของคุณ'} · {day}</b>
        <small>{t.route}</small>
      </span>
      <IconNext size={18} />
    </Link>
  );
}
