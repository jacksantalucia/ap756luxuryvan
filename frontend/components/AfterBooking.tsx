'use client';

import { useEffect, useState } from 'react';
import { tripHref } from '@/lib/myTrips';
import type { Booking } from '@/lib/types';
import { IconCalendar, IconCheck, IconCopy, IconLine, IconPhone, IconVan, IconWhatsapp } from './Icons';
import { useContact } from './SiteContext';

/** What the customer still has to do once the booking is paid: join the chat, keep the booking. */
export function NextSteps({ b }: { b: Booking }) {
  const c = useContact();
  const [copied, setCopied] = useState(false);
  const [apple, setApple] = useState(false);
  useEffect(() => setApple(/iPhone|iPad|Macintosh/.test(navigator.userAgent)), []);

  // The booking number is already typed; the customer only presses send. The key of the link stays out of it.
  const text = encodeURIComponent(`การจอง ${b.code} ขอรับข้อมูลการเดินทางทางแชตนี้`);
  const line = c.line_id ? `https://line.me/R/oaMessage/${encodeURIComponent(c.line_id.startsWith('@') ? c.line_id : `@${c.line_id}`)}/?${text}` : c.line_url;
  const wa = c.whatsapp ? `${c.whatsapp.split('?')[0]}?text=${text}` : null;

  const copy = async () => {
    const url = window.location.origin + tripHref(b);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('คัดลอกลิงก์นี้เก็บไว้', url); // clipboard blocked, e.g. inside a chat app
    }
  };

  // Calendar entry (2 hours when the end is unknown).
  const start = new Date(b.pickup_at);
  const end = b.return_at ? new Date(b.return_at) : new Date(start.getTime() + 2 * 3600000);
  const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const title = `รถตู้ AP756 มารับ (${b.code})`;
  const details = `${b.pickup_address} → ${b.dropoff_address}\n${b.vehicle.name}\nดูการจอง: ${typeof window === 'undefined' ? '' : window.location.origin}/booking/${b.code}`;
  const google = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${stamp(start)}/${stamp(end)}&location=${encodeURIComponent(b.pickup_address)}&details=${encodeURIComponent(details)}`;
  const saveIcs = () => {
    const esc = (s: string) => s.replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//AP756//Booking//TH', 'BEGIN:VEVENT', `UID:${b.code}@ap756`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`, `SUMMARY:${esc(title)}`, `LOCATION:${esc(b.pickup_address)}`, `DESCRIPTION:${esc(details)}`, 'BEGIN:VALARM', 'TRIGGER:-PT3H', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `AP756-${b.code}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  return (
    <section className="card pad next-steps">
      <h2>จองสำเร็จ เหลือแค่ 2 อย่าง</h2>
      <ol>
        <li>
          <span className="step-no">1</span>
          <div className="grow">
            <b>รับข้อมูลการเดินทางทางแชต</b>
            <p className="mut xs">เราพิมพ์รหัสการจองให้แล้ว กดส่งได้เลย ทีมงานจะแจ้งเรื่องคนขับและการเดินทางในแชตนั้น</p>
            <div className="next-btns">
              {line && <a className="btn g" href={line} target="_blank" rel="noopener noreferrer"><span className="chat-ico ln"><IconLine size={18} /></span> LINE</a>}
              {wa && <a className="btn g" href={wa} target="_blank" rel="noopener noreferrer"><span className="chat-ico wa"><IconWhatsapp size={18} /></span> WhatsApp</a>}
            </div>
          </div>
        </li>
        <li>
          <span className="step-no">2</span>
          <div className="grow">
            <b>เก็บการจองนี้ไว้</b>
            <p className="mut xs">ใครมีลิงก์นี้ก็เปิดดูการจองได้ ส่งให้เฉพาะคนที่เดินทางด้วยกัน</p>
            <div className="next-btns">
              {apple ? <button type="button" className="btn g" onClick={saveIcs}><IconCalendar size={18} /> ลงปฏิทิน</button> : <a className="btn g" href={google} target="_blank" rel="noopener noreferrer"><IconCalendar size={18} /> ลงปฏิทิน</a>}
              <button type="button" className="btn g" onClick={copy}>{copied ? <IconCheck size={18} /> : <IconCopy size={18} />} {copied ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์'}</button>
            </div>
          </div>
        </li>
      </ol>
    </section>
  );
}

const TRIP: Record<string, string> = { started: 'คนขับกำลังไปรับคุณ', arrived: 'คนขับถึงจุดรับแล้ว', picked_up: 'กำลังเดินทาง', dropped_off: 'ถึงปลายทางแล้ว', closed: 'ถึงปลายทางแล้ว' };

/** Where the booking stands: booked → checked by staff → driver → trip. */
export function TripProgress({ b }: { b: Booking }) {
  const trip = b.trip_status ? TRIP[b.trip_status] : null;
  const over = b.status === 'completed' || b.trip_status === 'closed' || b.trip_status === 'dropped_off';
  const steps: [string, boolean][] = [
    ['จองและชำระแล้ว', true],
    ['ทีมงานยืนยัน', over || !!trip || !!b.driver || b.price_confirmed || b.status === 'confirmed'],
    ['ได้คนขับ', over || !!trip || !!b.driver],
    [over ? 'ถึงปลายทางแล้ว' : 'วันเดินทาง', over],
  ];
  const now = steps.findIndex(([, done]) => !done);
  return (
    <section className="card pad" aria-label="ความคืบหน้า">
      <ol className="trip-steps">
        {steps.map(([label, done], i) => (
          <li key={label} className={done ? 'done' : i === now ? 'now' : ''} aria-current={i === now ? 'step' : undefined}>
            <i>{done ? <IconCheck size={14} /> : i + 1}</i>
            <span>{label}</span>
          </li>
        ))}
      </ol>
      {trip && !over && <p className="center small rd" style={{ marginTop: 10 }}>{trip}</p>}
    </section>
  );
}

export function DriverCard({ d }: { d: NonNullable<Booking['driver']> }) {
  return (
    <section className="card pad row">
      <span className="trip-driver-ico"><IconVan size={22} /></span>
      <div className="grow">
        <div className="mut xs">คนขับของคุณ</div>
        <b>{d.name}</b>
        <div className="small">{d.plate ? `ทะเบียน ${d.plate}` : 'ทะเบียนรถจะแจ้งอีกครั้ง'}</div>
        {!d.phone && <div className="mut xs">เบอร์โทรคนขับจะแสดงที่นี่ 1 วันก่อนเดินทาง</div>}
      </div>
      {d.phone && <a className="btn btn-sm" href={`tel:${d.phone}`}><IconPhone size={16} /> โทร</a>}
    </section>
  );
}
