'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { DriverCard, NextSteps, TripProgress } from '@/components/AfterBooking';
import BookingTicket from '@/components/BookingTicket';
import BookingUnlock from '@/components/BookingUnlock';
import { ContactGrid } from '@/components/ContactLinks';
import { IconCheck, IconClock, IconPin } from '@/components/Icons';
import Van3D from '@/components/Van3D';
import { api, ApiError } from '@/lib/api';
import { forgetTrip, keyFor, saveTrip, tripHref } from '@/lib/myTrips';
import { baht } from '@/lib/pricing';
import type { Booking } from '@/lib/types';

const STATUS: Record<Booking['status'], { label: string; tone: 'ok' | 'warn' | 'bad' }> = {
  pending_payment: { label: 'รอชำระเงิน', tone: 'warn' },
  deposit_paid: { label: 'ชำระมัดจำแล้ว', tone: 'ok' },
  paid: { label: 'ชำระเงินครบแล้ว', tone: 'ok' },
  confirmed: { label: 'ยืนยันการจองแล้ว', tone: 'ok' },
  completed: { label: 'เดินทางเสร็จสิ้น', tone: 'ok' },
  cancelled: { label: 'ยกเลิกแล้ว', tone: 'bad' },
  expired: { label: 'หมดเวลาชำระเงิน', tone: 'bad' },
};

function BookingStatus({ code }: { code: string }) {
  const params = useSearchParams();
  const returnedFromPayment = params.has('payment');
  const [b, setB] = useState<Booking | null>(null);
  const [error, setError] = useState('');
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

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        key.current ||= keyFor(code);
        const data = await api.booking(code, key.current);
        setB(data);
        setError('');
        saveTrip(data);
        // Beam confirms via webhook; poll briefly after returning from checkout.
        if (isPending(data)) {
          if (polls.current++ < 30) timer = setTimeout(load, 4000);
          else setGaveUp(true);
        }
      } catch (e) {
        // No key, or staff replaced the link: ask for the phone number.
        if (e instanceof ApiError && e.status === 403) {
          forgetTrip(code);
          return setLocked(true);
        }
        setError('โหลดข้อมูลไม่สำเร็จ กำลังลองใหม่…');
        if (polls.current++ < 30) timer = setTimeout(load, 4000);
      }
    };
    load();
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, paymentId, locked]);

  if (locked) {
    return (
      <div className="container page-pad status-page">
        <BookingUnlock code={code} onOpen={(d) => { key.current = d.key; setB(d); setLocked(false); }} />
      </div>
    );
  }

  if (error && !b) return <div className="container page-pad"><p className="err">{error}</p></div>;
  if (!b) return <div className="container page-pad mut">กำลังโหลด…</div>;

  const st = STATUS[b.status];
  const paid = b.paid_amount > 0 && ['deposit_paid', 'paid', 'confirmed', 'completed'].includes(b.status);
  const ahead = paid && b.status !== 'completed' && !b.trip_status;
  const arrived = b.status === 'completed' || b.trip_status === 'dropped_off' || b.trip_status === 'closed';
  const ticket = paid && !arrived && <BookingTicket b={b} />;
  const unconfirmed = isPending(b);
  const waiting = unconfirmed && !gaveUp;
  const failed = b.outstanding > 0 && b.payments?.some((p) => String(p.id) === paymentId && ['failed', 'expired'].includes(p.status));
  const fmt = (s: string) => new Date(s).toLocaleString('th-TH', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Asia/Bangkok' });

  return (
    <div className="container page-pad col gap-14 status-page">
      <div className={`status-hero card tone-${st.tone}`}>
        <span className="okbadge">{st.tone === 'ok' ? <IconCheck size={28} /> : <IconClock size={28} />}</span>
        <div>
          <div className="mut xs">หมายเลขการจอง</div>
          <div className="code">{b.code}</div>
          <b>{waiting ? 'กำลังตรวจสอบการชำระเงิน…' : st.label}</b>
        </div>
      </div>

      {waiting && (
        <p className="mut small center">
          หน้านี้จะอัปเดตเองเมื่อได้รับยืนยัน · ยังไม่ได้ชำระ? <Link href={tripHref(b, 'payment')} className="rd">กลับไปชำระเงิน</Link>
        </p>
      )}
      {unconfirmed && gaveUp && <div className="alert">ยังไม่ได้รับยืนยันการชำระเงิน หากชำระแล้วกรุณาติดต่อทีมงานพร้อมหมายเลขการจอง {b.code}</div>}
      {failed && <div className="alert">การชำระเงินไม่สำเร็จ กรุณาลองใหม่อีกครั้ง</div>}

      {/* First thing after paying. Whoever scans the QR later already has the ticket and wants the news first. */}
      {returnedFromPayment && ticket}
      {ahead && !waiting && <NextSteps b={b} />}
      {paid && <TripProgress b={b} />}
      {b.driver && <DriverCard d={b.driver} />}

      <div className="card pad">
        <Van3D slug={b.vehicle.slug} body={b.vehicle.body_style} color={b.vehicle.color} height={150} hint={false} />
        <b>{b.vehicle.name}</b>
        <div className="mut xs">{b.passengers} ท่าน · คุณ{b.customer_name} · {b.phone}</div>
        <ul className="timeline">
          <li>
            <IconPin size={16} className="rd" />
            <div>
              <div>{b.pickup_address}</div>
              <div className="mut xs">{fmt(b.pickup_at)}</div>
              {b.pickup_map_url && <a className="rd xs" href={b.pickup_map_url} target="_blank" rel="noopener noreferrer">ดูหมุดบน Google Maps</a>}
            </div>
          </li>
          <li>
            <IconPin size={16} />
            <div>
              <div>{b.dropoff_address}</div>
              {b.return_at && <div className="mut xs">สิ้นสุด {fmt(b.return_at)}</div>}
              {b.dropoff_map_url && <a className="rd xs" href={b.dropoff_map_url} target="_blank" rel="noopener noreferrer">ดูหมุดบน Google Maps</a>}
            </div>
          </li>
        </ul>
        {b.distance_km ? <div className="mut xs">ระยะทางโดยประมาณ ~{b.distance_km} กม.</div> : null}
      </div>

      {!returnedFromPayment && ticket}

      <div className="card pad">
        <ul className="lines">
          {b.price_breakdown.map((l, i) => <li key={i}><span>{l.label}</span><span>{baht(l.amount)}</span></li>)}
        </ul>
        <div className="row total"><b>{b.price_confirmed ? 'ราคาสุทธิ (ยืนยันแล้ว)' : 'ราคาประมาณการ'}</b><b className="big">{baht(b.estimated_price)}</b></div>
        <div className="row"><span className="mut small">ชำระแล้ว</span><span className="ok">{baht(b.paid_amount)}</span></div>
        {b.payments?.filter((p) => p.by_driver && p.status === 'paid' && p.paid_at).map((p) => (
          <div className="mut xs" key={p.id}>คนขับรับเงินสดแล้ว {baht(p.amount)} · {new Date(p.paid_at!).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })}</div>
        ))}
        <div className="row"><span className="mut small">คงเหลือ</span><span>{baht(b.outstanding)}</span></div>
        {b.outstanding > 0 && paid && <p className="mut xs" style={{ marginTop: 8 }}>ส่วนที่เหลือจ่ายออนไลน์ได้ทุกเมื่อ หรือจ่ายเงินสดกับคนขับในวันเดินทาง</p>}
        {b.outstanding > 0 && !['cancelled', 'expired'].includes(b.status) && !waiting && (
          <Link href={tripHref(b, 'payment')} className="btn" style={{ marginTop: 12 }}>
            {b.paid_amount > 0 ? 'ชำระส่วนที่เหลือ' : 'ชำระเงิน'}
          </Link>
        )}
      </div>

      <div className="card pad">
        <b>ต้องการความช่วยเหลือ?</b>
        <p className="mut xs">แจ้งหมายเลขการจอง {b.code} กับทีมงานได้ทุกช่องทาง</p>
        <ContactGrid />
      </div>
    </div>
  );
}

export default function BookingStatusPage({ params }: { params: { code: string } }) {
  return (
    <Suspense fallback={<div className="container page-pad mut">กำลังโหลด…</div>}>
      <BookingStatus code={params.code} />
    </Suspense>
  );
}
