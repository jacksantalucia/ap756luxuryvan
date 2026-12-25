'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import BookingTicket from '@/components/BookingTicket';
import BookingUnlock from '@/components/BookingUnlock';
import { ContactGrid } from '@/components/ContactLinks';
import { IconClose, IconNext, IconTicket } from '@/components/Icons';
import TripRoad from '@/components/TripRoad';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n/client';
import { fill } from '@/lib/i18n/text';
import { forgetTrip, readTrips, saveTrip, tripHref, type SavedTrip } from '@/lib/myTrips';
import { hasTicket, isNear, tripStage } from '@/lib/tripStage';
import type { Booking } from '@/lib/types';
import { useRefresh } from '@/lib/useRefresh';

/** The ticket over the page, to show at the pickup or save again without leaving the list. */
function TicketDialog({ b, onClose }: { b: Booking; onClose: () => void }) {
  const { t: { mine: t } } = useI18n();
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!box.current?.open) box.current?.showModal();
  }, []);
  // The browser reports a closed dialog a moment later (that covers the Esc key); a tap must not wait for it, or the next ticket opened gets closed.
  const close = () => {
    box.current?.close();
    onClose();
  };

  return (
    <dialog ref={box} className="ticket-box" aria-label={fill(t.ticketOf, { code: b.code })} onClose={onClose} onClick={(e) => e.target === e.currentTarget && close()}>
      <button type="button" className="ticket-close" aria-label={t.closeTicket} onClick={close}><IconClose size={20} /></button>
      <BookingTicket b={b} ifFailed={<p className="center small">{t.ticketFailed} <Link href={tripHref(b)} className="rd">{t.seeBooking}</Link></p>} />
    </dialog>
  );
}

export default function MyBookings() {
  const router = useRouter();
  const i18n = useI18n();
  const { t: { mine: words, stage: s }, date } = i18n;
  /** Shown until the booking itself has loaded. */
  const saved: Partial<Record<Booking['status'], string>> = { pending_payment: s.unpaid, deposit_paid: s.awaitingStaff, paid: s.awaitingStaff, confirmed: s.confirmed, completed: s.finished };
  const [trips, setTrips] = useState<SavedTrip[]>([]);
  const [latest, setLatest] = useState<Record<string, Booking>>({});
  const [ticket, setTicket] = useState<Booking | null>(null);

  // What this device remembers can be old: staff may have recorded a payment since, or the driver has set off.
  const load = () => {
    const mine = readTrips();
    setTrips(mine);
    mine.forEach((t) =>
      api.booking(t.code, t.key).then((b) => {
        setLatest((all) => ({ ...all, [b.code]: b }));
        // Not if the customer removed it meanwhile. A cancelled one stays, so that opening it tells what happened.
        if (!['cancelled', 'expired'].includes(b.status) && readTrips().some((x) => x.code === b.code)) saveTrip(b);
      }).catch(() => {}), // offline or a replaced link: the booking page explains
    );
  };
  useEffect(load, []);
  useRefresh(load, trips.some((t) => latest[t.code] && isNear(latest[t.code])));

  const stageOf = (t: SavedTrip) => (latest[t.code] ? tripStage(latest[t.code], i18n) : { short: saved[t.status], tone: t.status === 'pending_payment' ? 'warn' : 'ok' });
  const ticketOf = (t: SavedTrip) => (latest[t.code] ? hasTicket(latest[t.code]) : ['deposit_paid', 'paid', 'confirmed'].includes(t.status));

  return (
    <div className="container page-pad col gap-14 status-page">
      <div>
        <h1 className="my-title">{words.title}</h1>
        <p className="mut small">{words.text}</p>
      </div>

      {trips.length > 0 && (
        <section className="card pad">
          <b>{words.here}</b>
          <ul className="my-trips">
            {trips.map((t) => {
              const stage = stageOf(t);
              return (
                <li key={t.code}>
                  <Link href={tripHref(t)}>
                    <span className="grow">
                      {stage.short && <span className={`my-stage tone-${stage.tone}`}><i aria-hidden="true" />{stage.short}</span>}
                      <b>{date(t.pickup_at, { dateStyle: 'medium', timeStyle: 'short' })}</b>
                      <small>{t.route}</small>
                      <small className="mut">{t.code} · {t.vehicle}</small>
                    </span>
                    <IconNext size={18} />
                  </Link>
                  <button type="button" className="my-forget" aria-label={fill(words.forgetOf, { code: t.code })} title={words.forget} onClick={() => { forgetTrip(t.code); setTrips(readTrips()); }}><IconClose size={16} /></button>
                  {latest[t.code] && stage.tone === 'live' && <div className="my-run"><TripRoad slug={latest[t.code].vehicle.slug} stage={tripStage(latest[t.code], i18n)} from={1} /></div>}
                  {ticketOf(t) && (
                    <button type="button" className="btn g btn-sm my-ticket" aria-label={fill(words.seeTicketOf, { code: t.code })} onClick={() => (latest[t.code] ? setTicket(latest[t.code]) : router.push(tripHref(t)))}>
                      <IconTicket size={18} /> {words.seeTicket}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mut xs">{words.shared}</p>
        </section>
      )}

      <BookingUnlock onOpen={(b) => router.push(tripHref(b))} />

      <div className="card pad">
        <b>{words.lost}</b>
        <p className="mut xs">{words.lostText}</p>
        <ContactGrid />
      </div>

      {ticket && <TicketDialog b={ticket} onClose={() => setTicket(null)} />}
    </div>
  );
}
