'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { IconBack, IconCard, IconCheck, IconQr, IconShield } from '@/components/Icons';
import BookingUnlock from '@/components/BookingUnlock';
import { api, ApiError } from '@/lib/api';
import { useI18n } from '@/lib/i18n/client';
import { fill } from '@/lib/i18n/text';
import { keyFor, tripHref } from '@/lib/myTrips';
import { baht } from '@/lib/pricing';
import type { Booking } from '@/lib/types';

export default function PaymentPage({ params }: { params: { code: string } }) {
  const { t: { pay: t, common }, date, time, problem } = useI18n();
  const [booking, setBooking] = useState<Booking | null>(null);
  /** locked = opened without the key of the link */
  const [loadError, setLoadError] = useState<'' | 'locked' | 'failed'>('');
  const [plan, setPlan] = useState<'deposit' | 'full'>('deposit');
  const [method, setMethod] = useState<'card' | 'qr_promptpay'>('qr_promptpay');
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');

  // Back from the bank page: browsers restore this page as it was, with the button still locked.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      setPaying(false);
      api.booking(params.code, keyFor(params.code)).then(setBooking).catch(() => {});
    };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, [params.code]);

  const open = (b: Booking) => {
    setLoadError('');
    setBooking(b);
    if (b.paid_amount > 0) setPlan('full');
  };
  useEffect(() => {
    api
      .booking(params.code, keyFor(params.code))
      .then(open)
      .catch((e) => setLoadError(e instanceof ApiError && e.status === 403 ? 'locked' : 'failed'));
  }, [params.code]);

  if (loadError === 'locked') return <div className="container page-pad status-page"><BookingUnlock code={params.code} onOpen={open} /></div>;

  if (loadError) {
    return (
      <div className="container page-pad center-col">
        <p className="err">{t.loadFailed}</p>
        <button type="button" className="btn" onClick={() => window.location.reload()}>{t.retry}</button>
      </div>
    );
  }
  if (!booking) return <div className="container page-pad mut">{common.loading}</div>;

  // A completed trip may still have a balance; only cancelled/expired bookings are closed for payment.
  const closed = ['cancelled', 'expired'].includes(booking.status);
  const settled = closed || booking.outstanding <= 0;
  const canDeposit = booking.paid_amount === 0;
  const amount = plan === 'deposit' && canDeposit ? Math.min(booking.deposit, booking.outstanding) : booking.outstanding;
  const when = date(booking.pickup_at, { dateStyle: 'medium', timeStyle: 'short' });

  const payBy = booking.pay_by && new Date(booking.pay_by).getTime() > Date.now() ? time(booking.pay_by) : null;

  const pay = async () => {
    setPaying(true);
    setError('');
    try {
      const res = await api.pay(booking.code, booking.key, method, canDeposit ? plan : 'full');
      window.location.href = res.checkout_url;
    } catch (e) {
      setError(problem(e, t.startFailed));
      setPaying(false);
    }
  };

  return (
    <div className="pay">
      <div className="pay-hero">
        <div className="container">
          <Link href={tripHref(booking)} className="ib" aria-label={common.back}><IconBack size={22} /></Link>
          <h1>{t.title}</h1>
          <p>{settled ? fill(t.booking, { code: booking.code }) : booking.paid_amount > 0 ? t.rest : t.last}</p>
        </div>
      </div>

      <div className="container pay-body col gap-12">
        <div className="card pad">
          <div className="row"><span className="mut xs">{t.summary} · {booking.code}</span><b>{baht(booking.estimated_price)}</b></div>
          <div className="summary-route">{booking.pickup_address} → {booking.dropoff_address}</div>
          <div className="mut xs">{when} · {booking.vehicle.name} · {fill(t.people, { n: booking.passengers })}</div>
          {!settled && payBy && <div className="mut xs" style={{ marginTop: 6 }}>{fill(t.payBy, { time: payBy })}</div>}
          {booking.paid_amount > 0 && <div className="ok xs">{fill(t.paid, { paid: baht(booking.paid_amount), rest: baht(booking.outstanding) })}</div>}
        </div>

        {settled ? (
          <div className="card pad center-col">
            {!closed && <span className="okbadge"><IconCheck size={28} /></span>}
            <b>{closed ? (booking.status === 'expired' ? t.expired : t.cancelled) : t.settled}</b>
            <Link href={tripHref(booking)} className="btn">{t.seeStatus}</Link>
          </div>
        ) : (
          <>
            {canDeposit && (
              <div className="seg2">
                <button type="button" className={`chip ${plan === 'deposit' ? 'on' : ''}`} onClick={() => setPlan('deposit')}>{fill(t.deposit, { amount: baht(booking.deposit) })}</button>
                <button type="button" className={`chip ${plan === 'full' ? 'on' : ''}`} onClick={() => setPlan('full')}>{fill(t.full, { amount: baht(booking.outstanding) })}</button>
              </div>
            )}

            <button type="button" className={`card paym ${method === 'qr_promptpay' ? 'is-on' : ''}`} onClick={() => setMethod('qr_promptpay')} aria-pressed={method === 'qr_promptpay'}>
              <span className="radio" aria-hidden="true" />
              <span className="paym-ico qr"><IconQr size={22} /></span>
              <span className="paym-text">
                <b>{t.qr}</b>
                <small className="mut">{t.qrText}</small>
              </span>
            </button>

            <button type="button" className={`card paym ${method === 'card' ? 'is-on' : ''}`} onClick={() => setMethod('card')} aria-pressed={method === 'card'}>
              <span className="radio" aria-hidden="true" />
              <span className="paym-ico"><IconCard size={22} /></span>
              <span className="paym-text">
                <b>{t.card}</b>
                <small className="mut">Visa · Mastercard · JCB</small>
              </span>
              <span className="cardnums" aria-hidden="true">•••• ••••</span>
            </button>

            {error && <div className="alert">{error}</div>}
          </>
        )}
      </div>

      {!settled && (
        <div className="pay-foot container">
          <div className="row">
            <span className="mut small">{plan === 'deposit' && canDeposit ? fill(t.nowDeposit, { n: Math.round((booking.deposit / booking.estimated_price) * 100) }) : t.now}</span>
            <b className="big">{baht(amount)}</b>
          </div>
          <button type="button" className="btn" onClick={pay} disabled={paying}>
            <IconShield size={18} /> {paying ? t.going : t.go}
          </button>
          <p className="mut xs center">{t.safe}</p>
        </div>
      )}
    </div>
  );
}
