'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { ContactGrid } from '@/components/ContactLinks';
import { IconCheck, IconClock, IconPin } from '@/components/Icons';
import Van3D from '@/components/Van3D';
import { api } from '@/lib/api';
import { baht } from '@/lib/pricing';
import type { Booking } from '@/lib/types';

const STATUS: Record<Booking['status'], { label: string; tone: 'ok' | 'warn' | 'bad' }> = {
  pending_payment: { label: 'รอชำระเงิน', tone: 'warn' },
  deposit_paid: { label: 'ชำระมัดจำแล้ว · ยืนยันการจอง', tone: 'ok' },
  paid: { label: 'ชำระเงินครบแล้ว · ยืนยันการจอง', tone: 'ok' },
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
  const polls = useRef(0);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const data = await api.booking(code);
        setB(data);
        // Beam confirms via webhook; poll briefly after returning from checkout.
        if (returnedFromPayment && data.status === 'pending_payment' && polls.current++ < 30) {
          timer = setTimeout(load, 4000);
        }
      } catch {
        setError('ไม่พบการจองนี้');
      }
    };
    load();
    return () => clearTimeout(timer);
  }, [code, returnedFromPayment]);

  if (error) return <div className="container page-pad"><p className="err">{error}</p></div>;
  if (!b) return <div className="container page-pad mut">กำลังโหลด…</div>;

  const st = STATUS[b.status];
  const waiting = returnedFromPayment && b.status === 'pending_payment';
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

      <div className="card pad">
        <ul className="lines">
          {b.price_breakdown.map((l) => <li key={l.label}><span>{l.label}</span><span>{baht(l.amount)}</span></li>)}
        </ul>
        <div className="row total"><b>{b.price_confirmed ? 'ราคาสุทธิ (ยืนยันแล้ว)' : 'ราคาประมาณการ'}</b><b className="big">{baht(b.estimated_price)}</b></div>
        <div className="row"><span className="mut small">ชำระแล้ว</span><span className="ok">{baht(b.paid_amount)}</span></div>
        <div className="row"><span className="mut small">คงเหลือ</span><span>{baht(b.outstanding)}</span></div>
        {b.outstanding > 0 && !['cancelled', 'expired'].includes(b.status) && !waiting && (
          <Link href={`/payment/${b.code}`} className="btn" style={{ marginTop: 12 }}>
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
