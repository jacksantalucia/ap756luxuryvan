'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { tripHref } from '@/lib/myTrips';
import { baht } from '@/lib/pricing';
import { hasTicket, isPaid, tripStage } from '@/lib/tripStage';
import type { Booking } from '@/lib/types';
import BookingTicket from './BookingTicket';
import './booking-view.css';
import { ContactPanel } from './ContactLinks';
import { IconPhone } from './Icons';
import TripRoad from './TripRoad';
import Van3D from './Van3D';

const full = (s: string) => new Date(s).toLocaleString('th-TH', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Asia/Bangkok' });
const short = (s: string) => new Date(s).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' });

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
  const stage = tripStage(b);
  const ticket = hasTicket(b);
  const off = b.status === 'cancelled' || b.status === 'expired';

  const price = (
    <section className="card bk-price">
      <h2>{b.outstanding > 0 && !off ? 'ค่าบริการและการชำระเงิน' : 'ค่าบริการ'}</h2>
      <ul className="lines">
        {b.price_breakdown.map((l, i) => <li key={i}><span>{l.label}</span><span>{baht(l.amount)}</span></li>)}
      </ul>
      <div className="row total"><b>{b.price_confirmed ? 'ราคาสุทธิ (ยืนยันแล้ว)' : 'ราคาประมาณการ'}</b><b className="big">{baht(b.estimated_price)}</b></div>
      <div className="row"><span className="mut small">ชำระแล้ว</span><span className="ok">{baht(b.paid_amount)}</span></div>
      {b.payments?.filter((p) => p.by_driver && p.status === 'paid' && p.paid_at).map((p) => (
        <div className="mut xs" key={p.id}>คนขับรับเงินสดแล้ว {baht(p.amount)} · {short(p.paid_at!)}</div>
      ))}
      {!off && <div className="row"><span className="mut small">คงเหลือ</span><span>{baht(b.outstanding)}</span></div>}
      {b.outstanding > 0 && isPaid(b) && <p className="mut xs">ส่วนที่เหลือจ่ายออนไลน์ได้ทุกเมื่อ หรือจ่ายเงินสดกับคนขับในวันเดินทาง</p>}
      {b.outstanding > 0 && !off && !checking && (
        <Link href={tripHref(b, 'payment')} className="btn">{b.paid_amount > 0 ? 'ชำระส่วนที่เหลือ' : 'ชำระเงิน'}</Link>
      )}
    </section>
  );

  return (
    <div className="container page-pad bk">
      <section className={`bk-status tone-${checking ? 'warn' : stage.tone}`} aria-live="polite">
        <p className="bk-code">หมายเลขการจอง <b>{b.code}</b></p>
        <h1>{checking ? 'กำลังตรวจสอบการชำระเงิน…' : stage.title}</h1>
        <p className="bk-sub">{checking ? <>หน้านี้จะอัปเดตเองเมื่อได้รับยืนยัน · ยังไม่ได้ชำระ? <Link href={tripHref(b, 'payment')} className="rd">กลับไปชำระเงิน</Link></> : stage.sub}</p>
        {note}
        {!checking && <TripRoad slug={b.vehicle.slug} stage={stage} />}
        {b.driver && (
          <div className="bk-driver">
            <div className="grow">
              <small>คนขับของคุณ</small>
              <b>{b.driver.name}</b>
              {!b.driver.phone && <small>เบอร์โทรจะแสดงที่นี่ 1 วันก่อนเดินทาง</small>}
            </div>
            {b.driver.plate ? <span className="bk-plate" aria-label={`ทะเบียน ${b.driver.plate}`}>{b.driver.plate}</span> : <small>ทะเบียนรถจะแจ้งอีกครั้ง</small>}
            {b.driver.phone && <a className="btn bk-call" href={`tel:${b.driver.phone}`} aria-label="โทรหาคนขับ"><IconPhone size={20} /><span>โทร</span></a>}
          </div>
        )}
      </section>

      <div className="bk-side">{ticket ? <BookingTicket b={b} /> : price}</div>

      <div className="bk-rest">
        <section className="card bk-trip">
          <h2>รายละเอียดการเดินทาง</h2>
          {/* The ticket already shows the car. */}
          {!ticket && <Van3D slug={b.vehicle.slug} body={b.vehicle.body_style} color={b.vehicle.color} height={160} hint={false} />}
          <ol className="bk-route">
            <li>
              <small>จุดรับ</small>
              <b>{b.pickup_address}</b>
              {b.pickup_map_url && <a className="rd xs" href={b.pickup_map_url} target="_blank" rel="noopener noreferrer">ดูหมุดบน Google Maps</a>}
            </li>
            <li>
              <small>จุดส่ง</small>
              <b>{b.dropoff_address}</b>
              {b.dropoff_map_url && <a className="rd xs" href={b.dropoff_map_url} target="_blank" rel="noopener noreferrer">ดูหมุดบน Google Maps</a>}
            </li>
          </ol>
          <dl className="bk-facts">
            <div className="wide"><dt>วันและเวลารับ</dt><dd>{full(b.pickup_at)} น.</dd></div>
            {b.return_at && <div className="wide"><dt>สิ้นสุด</dt><dd>{full(b.return_at)} น.</dd></div>}
            <div><dt>รถ</dt><dd>{b.vehicle.name}</dd></div>
            <div><dt>ผู้โดยสาร</dt><dd>{b.passengers} ท่าน</dd></div>
            <div><dt>ผู้จอง</dt><dd>{b.customer_name}<br />{b.phone}</dd></div>
            {b.distance_km ? <div><dt>ระยะทางโดยประมาณ</dt><dd>{b.distance_km} กม.</dd></div> : null}
          </dl>
        </section>
        {ticket && price}
      </div>

      <div className="bk-help"><ContactPanel code={b.code} /></div>
    </div>
  );
}
