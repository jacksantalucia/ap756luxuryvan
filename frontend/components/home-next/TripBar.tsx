'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { IconNext, IconPin, IconPlane } from '@/components/Icons';
import { baht } from '@/lib/pricing';
import { AIRPORTS, bookingHref, driveTime, type Destination } from '@/lib/routes';
import { setRoute, useRoute, useRouteQuote } from './routeState';

/** Glass "where to?" bar in the hero: airport + destination → live starting price. `id` is where the menu's routes link lands. */
export default function TripBar({ id, destinations, vehicleNames }: { id?: string; destinations: Destination[]; vehicleNames: Record<string, string> }) {
  const { airport, dest } = useRoute();
  const current = destinations.find((d) => d.key === dest) ?? null;
  const { quote, loading } = useRouteQuote(airport, current);

  // Start on the first trip out of town (the CMS list usually begins with Bangkok itself).
  useEffect(() => {
    if (!dest && destinations.length) setRoute({ dest: (destinations.find((d) => d.key !== 'bangkok') ?? destinations[0]).key });
  }, [dest, destinations]);

  if (!destinations.length) return null;
  return (
    <div id={id} className="hn-trip glass">
      <div className="hn-trip-seg">
        <span className="hn-trip-lbl"><IconPlane size={14} /> รับที่สนามบิน</span>
        <div className="hn-pills" role="radiogroup" aria-label="สนามบินต้นทาง">
          {AIRPORTS.map((a) => (
            <button key={a.key} type="button" role="radio" aria-checked={a.key === airport} className={`hn-pill ${a.key === airport ? 'on' : ''}`} onClick={() => setRoute({ airport: a.key })}>
              <b>{a.code}</b>
              <small>{a.short}</small>
            </button>
          ))}
        </div>
      </div>
      <div className="hn-trip-seg">
        <span className="hn-trip-lbl"><IconPin size={14} /> ไปที่</span>
        <div className="hn-pills" role="radiogroup" aria-label="ปลายทาง">
          {destinations.map((d) => (
            <button key={d.key} type="button" role="radio" aria-checked={d.key === dest} className={`hn-pill ${d.key === dest ? 'on' : ''}`} onClick={() => setRoute({ dest: d.key })}>
              {d.city}
            </button>
          ))}
        </div>
      </div>
      <div className="hn-trip-out" aria-live="polite">
        <div className="hn-trip-price">
          {loading ? (
            <span className="hn-shimmer" aria-label="กำลังคำนวณราคา" />
          ) : quote ? (
            <>
              <small>เริ่มต้น</small>
              <b>{baht(quote.total)}</b>
              <span className="mut xs">
                {quote.km ? `≈ ${Math.round(quote.km)} กม. · ${driveTime(quote.km)} · ` : ''}
                {vehicleNames[quote.vehicle] ?? quote.vehicle}
              </span>
            </>
          ) : (
            <span className="mut xs">ดูราคาได้ในหน้าจอง</span>
          )}
        </div>
        <Link href={bookingHref(airport, dest)} className="btn btn-sm hn-trip-go">
          จองเลย <IconNext size={16} />
        </Link>
      </div>
    </div>
  );
}
