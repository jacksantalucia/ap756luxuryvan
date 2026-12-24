'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import BookingUnlock from '@/components/BookingUnlock';
import { ContactGrid } from '@/components/ContactLinks';
import { IconClose, IconNext } from '@/components/Icons';
import { forgetTrip, readTrips, tripHref, type SavedTrip } from '@/lib/myTrips';

export default function MyBookings() {
  const router = useRouter();
  const [trips, setTrips] = useState<SavedTrip[]>([]);
  useEffect(() => setTrips(readTrips()), []);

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
            {trips.map((t) => (
              <li key={t.code}>
                <Link href={tripHref(t)}>
                  <span className="grow">
                    <b>{new Date(t.pickup_at).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })}</b>
                    {t.status === 'pending_payment' && <> <span className="my-due">รอชำระเงิน</span></>}
                    <small>{t.route}</small>
                    <small className="mut">{t.code} · {t.vehicle}</small>
                  </span>
                  <IconNext size={18} />
                </Link>
                <button type="button" className="my-forget" aria-label={`ลบการจอง ${t.code} ออกจากเครื่องนี้`} title="ลบออกจากเครื่องนี้" onClick={() => { forgetTrip(t.code); setTrips(readTrips()); }}><IconClose size={16} /></button>
              </li>
            ))}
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
    </div>
  );
}
