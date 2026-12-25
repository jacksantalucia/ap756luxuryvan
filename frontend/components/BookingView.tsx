'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { useI18n } from '@/lib/i18n/client';
import { fill } from '@/lib/i18n/text';
import { tripHref } from '@/lib/myTrips';
import { baht, priceLabel } from '@/lib/pricing';
import { hasTicket, isPaid, tripStage } from '@/lib/tripStage';
import type { Booking } from '@/lib/types';
import BookingTicket from './BookingTicket';
import './booking-view.css';
import { ContactPanel } from './ContactLinks';
import { IconPhone } from './Icons';
import TripRoad from './TripRoad';
import Van3D from './Van3D';

/**
 * A booking as its customer sees it: status first, then the ticket, then the details.
 * Phones read it top to bottom; on wide screens the ticket stands beside the rest.
 */
export default function BookingView({ b, checking = false, note }: {
  b: Booking;
  /** Back from the payment page, the payment is not confirmed yet. */
  checking?: boolean;
  /** About the payment the customer just came back from. */
  note?: ReactNode;
}) {
  const i18n = useI18n();
  const { t: { status: t, common, price: words }, date } = i18n;
  const full = (s: string) => fill(common.time, { t: date(s, { dateStyle: 'full', timeStyle: 'short' }) });
  const stage = tripStage(b, i18n);
  const ticket = hasTicket(b);
  const off = b.status === 'cancelled' || b.status === 'expired';

  const price = (
    <section className="card bk-price">
      <h2>{b.outstanding > 0 && !off ? t.priceAndPayment : t.price}</h2>
      <ul className="lines">
        {b.price_breakdown.map((l, i) => <li key={i}><span>{priceLabel(l.label, words)}</span><span>{baht(l.amount)}</span></li>)}
      </ul>
      <div className="row total"><b>{b.price_confirmed ? t.netPrice : t.estimate}</b><b className="big">{baht(b.estimated_price)}</b></div>
      <div className="row"><span className="mut small">{t.paid}</span><span className="ok">{baht(b.paid_amount)}</span></div>
      {b.payments?.filter((p) => p.by_driver && p.status === 'paid' && p.paid_at).map((p) => (
        <div className="mut xs" key={p.id}>{fill(t.cash, { amount: baht(p.amount), time: date(p.paid_at!, { dateStyle: 'medium', timeStyle: 'short' }) })}</div>
      ))}
      {!off && <div className="row"><span className="mut small">{t.outstanding}</span><span>{baht(b.outstanding)}</span></div>}
      {b.outstanding > 0 && isPaid(b) && <p className="mut xs">{t.payLater}</p>}
      {b.outstanding > 0 && !off && !checking && (
        <Link href={tripHref(b, 'payment')} className="btn">{b.paid_amount > 0 ? t.payRest : t.pay}</Link>
      )}
    </section>
  );

  return (
    <div className="container page-pad bk">
      <section className={`bk-status tone-${checking ? 'warn' : stage.tone}`} aria-live="polite">
        <p className="bk-code">{t.code} <b>{b.code}</b></p>
        <h1>{checking ? t.checking : stage.title}</h1>
        <p className="bk-sub">{checking ? <>{t.checkingText} <Link href={tripHref(b, 'payment')} className="rd">{t.backToPay}</Link></> : stage.sub}</p>
        {note}
        {!checking && <TripRoad slug={b.vehicle.slug} stage={stage} />}
        {b.driver && (
          <div className="bk-driver">
            <div className="grow">
              <small>{t.yourDriver}</small>
              <b>{b.driver.name}</b>
              {!b.driver.phone && <small>{t.phoneLater}</small>}
            </div>
            {b.driver.plate ? <span className="bk-plate" aria-label={fill(t.plate, { plate: b.driver.plate })}>{b.driver.plate}</span> : <small>{t.plateLater}</small>}
            {b.driver.phone && <a className="btn bk-call" href={`tel:${b.driver.phone}`} aria-label={t.callDriver}><IconPhone size={20} /><span>{t.call}</span></a>}
          </div>
        )}
      </section>

      <div className="bk-side">{ticket ? <BookingTicket b={b} /> : price}</div>

      <div className="bk-rest">
        <section className="card bk-trip">
          <h2>{t.details}</h2>
          {/* The ticket already shows the car. */}
          {!ticket && <Van3D slug={b.vehicle.slug} body={b.vehicle.body_style} color={b.vehicle.color} height={160} hint={false} />}
          <ol className="bk-route">
            <li>
              <small>{t.pickup}</small>
              <b>{b.pickup_address}</b>
              {b.pickup_map_url && <a className="rd xs" href={b.pickup_map_url} target="_blank" rel="noopener noreferrer">{t.pin}</a>}
            </li>
            <li>
              <small>{t.dropoff}</small>
              <b>{b.dropoff_address}</b>
              {b.dropoff_map_url && <a className="rd xs" href={b.dropoff_map_url} target="_blank" rel="noopener noreferrer">{t.pin}</a>}
            </li>
          </ol>
          <dl className="bk-facts">
            <div className="wide"><dt>{t.pickupAt}</dt><dd>{full(b.pickup_at)}</dd></div>
            {b.return_at && <div className="wide"><dt>{t.ends}</dt><dd>{full(b.return_at)}</dd></div>}
            <div><dt>{t.vehicle}</dt><dd>{b.vehicle.name}</dd></div>
            <div><dt>{t.passengers}</dt><dd>{fill(common.guests, { n: b.passengers })}</dd></div>
            <div><dt>{t.bookedBy}</dt><dd>{b.customer_name}<br />{b.phone}</dd></div>
            {b.distance_km ? <div><dt>{t.distance}</dt><dd>{fill(common.km, { n: b.distance_km })}</dd></div> : null}
          </dl>
        </section>
        {ticket && price}
      </div>

      <div className="bk-help"><ContactPanel code={b.code} /></div>
    </div>
  );
}
