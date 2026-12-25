'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import BookingUnlock from '@/components/BookingUnlock';
import BookingView from '@/components/BookingView';
import { api, ApiError } from '@/lib/api';
import { useI18n } from '@/lib/i18n/client';
import { fill } from '@/lib/i18n/text';
import { forgetTrip, keyFor, saveTrip } from '@/lib/myTrips';
import { isNear } from '@/lib/tripStage';
import type { Booking } from '@/lib/types';
import { useRefresh } from '@/lib/useRefresh';

function BookingStatus({ code }: { code: string }) {
  const { t: { status: t, common } } = useI18n();
  const params = useSearchParams();
  const returnedFromPayment = params.has('payment');
  const [b, setB] = useState<Booking | null>(null);
  const [error, setError] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const [locked, setLocked] = useState(false);
  const key = useRef('');
  const polls = useRef(0);

  /** The payment the customer just came back from is still unconfirmed (first payment or the balance). */
  const paymentId = params.get('payment');
  const isPending = (d: Booking) => {
    if (!returnedFromPayment || d.outstanding <= 0 || ['cancelled', 'expired'].includes(d.status)) return false;
    const p = d.payments?.find((x) => String(x.id) === paymentId);
    return p ? p.status === 'pending' : d.status === 'pending_payment';
  };

  const fetchBooking = async () => {
    key.current ||= keyFor(code);
    const data = await api.booking(code, key.current);
    setB(data);
    setError(false);
    saveTrip(data);
    return data;
  };
  /** No key, or staff replaced the link: ask for the phone number. */
  const isLocked = (e: unknown) => {
    if (!(e instanceof ApiError && e.status === 403)) return false;
    forgetTrip(code);
    setLocked(true);
    return true;
  };

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        // Beam confirms via webhook; poll briefly after returning from checkout.
        if (isPending(await fetchBooking())) {
          if (polls.current++ < 30) timer = setTimeout(load, 4000);
          else setGaveUp(true);
        }
      } catch (e) {
        if (isLocked(e)) return;
        setError(true);
        if (polls.current++ < 30) timer = setTimeout(load, 4000);
      }
    };
    load();
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, paymentId, locked]);

  const unconfirmed = !!b && isPending(b);
  const checking = unconfirmed && !gaveUp;
  // The driver sets off, arrives, picks up: the page follows. A missed round keeps what is on screen.
  useRefresh(() => { fetchBooking().catch(isLocked); }, !!b && !locked && !checking && isNear(b));

  if (locked) {
    return (
      <div className="container page-pad status-page">
        <BookingUnlock code={code} onOpen={(d) => { key.current = d.key; setB(d); setLocked(false); }} />
      </div>
    );
  }

  if (error && !b) return <div className="container page-pad"><p className="err">{t.loadFailed}</p></div>;
  if (!b) return <div className="container page-pad mut">{common.loading}</div>;

  const failed = b.outstanding > 0 && b.payments?.some((p) => String(p.id) === paymentId && ['failed', 'expired'].includes(p.status));
  const note = unconfirmed && gaveUp ? <div className="alert">{fill(t.noAnswer, { code: b.code })}</div>
    : failed ? <div className="alert">{t.failed}</div>
    : null;

  return <BookingView b={b} checking={checking} note={note} />;
}

export default function BookingStatusPage({ params }: { params: { code: string } }) {
  const { t } = useI18n();
  return (
    <Suspense fallback={<div className="container page-pad mut">{t.common.loading}</div>}>
      <BookingStatus code={params.code} />
    </Suspense>
  );
}
