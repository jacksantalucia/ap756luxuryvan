'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n/client';
import { readTrips, tripHref, type SavedTrip } from '@/lib/myTrips';
import { IconNext } from './Icons';

/** Home page: the next trip booked on this device, one tap away. */
export default function TripStrip() {
  const { t, date } = useI18n();
  const [trip, setTrip] = useState<SavedTrip | null>(null);
  useEffect(() => setTrip(readTrips().find((x) => x.status !== 'completed' && new Date(x.pickup_at).getTime() > Date.now() - 12 * 3600000) ?? null), []);
  if (!trip) return null;
  const day = date(trip.pickup_at, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const unpaid = trip.status === 'pending_payment';
  return (
    <Link href={tripHref(trip, unpaid ? 'payment' : 'booking')} className="trip-strip">
      <span className="grow">
        <b>{unpaid ? t.trip.unpaid : t.trip.yours} · {day}</b>
        <small>{trip.route}</small>
      </span>
      <IconNext size={18} />
    </Link>
  );
}
