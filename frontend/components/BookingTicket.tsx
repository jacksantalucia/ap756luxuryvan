'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '@/lib/i18n/client';
import { tripHref } from '@/lib/myTrips';
import { drawTicket, ticketAlt, type TicketBooking } from '@/lib/ticketImage';
import { IconTicket } from './Icons';

/** The booking as a coach ticket whose QR opens the customer's own link again. */
export default function BookingTicket({ b, ifFailed = null }: { b: TicketBooking & { key: string }; ifFailed?: ReactNode }) {
  const i18n = useI18n();
  const { lang, t: { ticket: t } } = i18n;
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);
  const file = useRef<File | null>(null);

  // The page reloads the booking while it waits for a payment: draw again only when something on the ticket changed.
  const shown = JSON.stringify([lang, b.code, b.key, b.customer_name, b.pickup_address, b.dropoff_address, b.pickup_at, b.return_at, b.passengers, b.vehicle.slug, b.vehicle.name]);
  useEffect(() => {
    let live = true;
    drawTicket(b, window.location.origin + tripHref(b), i18n)
      .then((canvas) => {
        if (!live) return;
        // A data URL, because chat apps cannot save a blob picture with a long press.
        setSrc(canvas.toDataURL('image/png'));
        // Ready before the tap: iPhones open the share sheet only straight from it.
        canvas.toBlob((blob) => {
          if (live && blob) file.current = new File([blob], `AP756-${b.code}.png`, { type: 'image/png' });
        });
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  if (failed) return ifFailed; // the link and the calendar entry still keep the booking

  const save = () => {
    // On an iPhone a download lands in Files; the share sheet has "Save Image".
    const apple = /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    if (apple && file.current && navigator.canShare?.({ files: [file.current] })) {
      navigator.share({ files: [file.current] }).catch(() => {}); // closed without choosing
      return;
    }
    const a = document.createElement('a');
    a.href = src;
    a.download = `AP756-${b.code}.png`;
    a.click();
  };

  return (
    <section className="ticket" aria-label={t.label}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt={ticketAlt(b, i18n)} className="fade-in" /> : <div className="ticket-wait" aria-hidden="true" />}
      <button type="button" className="btn g" onClick={save} disabled={!src}><IconTicket size={20} /> {t.save}</button>
      <p className="mut xs center">
        <span className="ticket-hold">{t.hold}</span>{t.share}
      </p>
    </section>
  );
}
