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
import { forgetTrip, readTrips, saveTrip, tripHref, type SavedTrip } from '@/lib/myTrips';
import { hasTicket, isNear, tripStage } from '@/lib/tripStage';
import type { Booking } from '@/lib/types';
import { useRefresh } from '@/lib/useRefresh';

/** Shown until the booking itself has loaded. */
const SAVED: Partial<Record<Booking['status'], string>> = { pending_payment: 'รอชำระเงิน', deposit_paid: 'รอทีมงานยืนยัน', paid: 'รอทีมงานยืนยัน', confirmed: 'ยืนยันแล้ว', completed: 'เดินทางเสร็จสิ้น' };

/** The ticket over the page, to show at the pickup or save again without leaving the list. */
function TicketDialog({ b, onClose }: { b: Booking; onClose: () => void }) {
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
    <dialog ref={box} className="ticket-box" aria-label={`ตั๋ว ${b.code}`} onClose={onClose} onClick={(e) => e.target === e.currentTarget && close()}>
      <button type="button" className="ticket-close" aria-label="ปิดตั๋ว" onClick={close}><IconClose size={20} /></button>
      <BookingTicket b={b} ifFailed={<p className="center small">เปิดตั๋วไม่สำเร็จ <Link href={tripHref(b)} className="rd">ดูรายละเอียดการจอง</Link></p>} />
    </dialog>
  );
}

export default function MyBookings() {
  const router = useRouter();
  const [trips, setTrips] = useState<SavedTrip[]>([]);
  const [latest, setLatest] = useState<Record<string, Booking>>({});
  const [ticket, setTicket] = useState<Booking | null>(null);

  // What this device remembers can be old: staff may have recorded a payment since, or the driver has set off.
  const load = () => {
    const saved = readTrips();
    setTrips(saved);
    saved.forEach((t) =>
      api.booking(t.code, t.key).then((b) => {
        setLatest((all) => ({ ...all, [b.code]: b }));
        // Not if the customer removed it meanwhile. A cancelled one stays, so that opening it tells what happened.
        if (!['cancelled', 'expired'].includes(b.status) && readTrips().some((x) => x.code === b.code)) saveTrip(b);
      }).catch(() => {}), // offline or a replaced link: the booking page explains
    );
  };
  useEffect(load, []);
  useRefresh(load, trips.some((t) => latest[t.code] && isNear(latest[t.code])));

  const stageOf = (t: SavedTrip) => (latest[t.code] ? tripStage(latest[t.code]) : { short: SAVED[t.status], tone: t.status === 'pending_payment' ? 'warn' : 'ok' });
  const ticketOf = (t: SavedTrip) => (latest[t.code] ? hasTicket(latest[t.code]) : ['deposit_paid', 'paid', 'confirmed'].includes(t.status));

  return (
    <div className="container page-pad col gap-14 status-page">
      <div>
        <h1 className="my-title">การจองของฉัน</h1>
        <p className="mut small">ไม่ต้องสมัครสมาชิก เปิดดูได้ด้วยรหัสการจองและเบอร์โทร</p>
      </div>

      {trips.length > 0 && (
        <section className="card pad">
          <b>การจองที่เคยเปิดในเครื่องนี้</b>
          <ul className="my-trips">
            {trips.map((t) => {
              const stage = stageOf(t);
              return (
                <li key={t.code}>
                  <Link href={tripHref(t)}>
                    <span className="grow">
                      {stage.short && <span className={`my-stage tone-${stage.tone}`}><i aria-hidden="true" />{stage.short}</span>}
                      <b>{new Date(t.pickup_at).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })}</b>
                      <small>{t.route}</small>
                      <small className="mut">{t.code} · {t.vehicle}</small>
                    </span>
                    <IconNext size={18} />
                  </Link>
                  <button type="button" className="my-forget" aria-label={`ลบการจอง ${t.code} ออกจากเครื่องนี้`} title="ลบออกจากเครื่องนี้" onClick={() => { forgetTrip(t.code); setTrips(readTrips()); }}><IconClose size={16} /></button>
                  {latest[t.code] && stage.tone === 'live' && <div className="my-run"><TripRoad slug={latest[t.code].vehicle.slug} stage={tripStage(latest[t.code])} from={1} /></div>}
                  {ticketOf(t) && (
                    <button type="button" className="btn g btn-sm my-ticket" aria-label={`ดูตั๋ว ${t.code}`} onClick={() => (latest[t.code] ? setTicket(latest[t.code]) : router.push(tripHref(t)))}>
                      <IconTicket size={18} /> ดูตั๋ว
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mut xs">ถ้าใช้เครื่องร่วมกับคนอื่น กดกากบาทเพื่อลบออกจากเครื่องนี้ การจองจะไม่ถูกยกเลิก</p>
        </section>
      )}

      <BookingUnlock onOpen={(b) => router.push(tripHref(b))} />

      <div className="card pad">
        <b>จำรหัสการจองไม่ได้?</b>
        <p className="mut xs">แจ้งชื่อและเบอร์โทรที่ใช้จองกับทีมงานได้ทุกช่องทาง</p>
        <ContactGrid />
      </div>

      {ticket && <TicketDialog b={ticket} onClose={() => setTicket(null)} />}
    </div>
  );
}
