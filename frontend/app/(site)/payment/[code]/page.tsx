'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { IconBack, IconCard, IconCheck, IconQr, IconShield } from '@/components/Icons';
import { api, ApiError } from '@/lib/api';
import { baht } from '@/lib/pricing';
import type { Booking } from '@/lib/types';

export default function PaymentPage({ params }: { params: { code: string } }) {
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loadError, setLoadError] = useState('');
  const [plan, setPlan] = useState<'deposit' | 'full'>('deposit');
  const [method, setMethod] = useState<'card' | 'qr_promptpay'>('qr_promptpay');
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .booking(params.code)
      .then((b) => {
        setBooking(b);
        if (b.paid_amount > 0) setPlan('full');
      })
      .catch((e) => setLoadError(e instanceof ApiError && e.status === 404 ? 'ไม่พบการจองนี้' : 'โหลดข้อมูลการจองไม่สำเร็จ'));
  }, [params.code]);

  if (loadError) {
    return (
      <div className="container page-pad center-col">
        <p className="err">{loadError}</p>
        <Link href="/booking" className="btn">จองใหม่</Link>
      </div>
    );
  }
  if (!booking) return <div className="container page-pad mut">กำลังโหลด…</div>;

  // A completed trip may still have a balance; only cancelled/expired bookings are closed for payment.
  const closed = ['cancelled', 'expired'].includes(booking.status);
  const settled = closed || booking.outstanding <= 0;
  const canDeposit = booking.paid_amount === 0;
  const amount = plan === 'deposit' && canDeposit ? Math.min(booking.deposit, booking.outstanding) : booking.outstanding;
  const when = new Date(booking.pickup_at).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' });

  const pay = async () => {
    setPaying(true);
    setError('');
    try {
      const res = await api.pay(booking.code, method, canDeposit ? plan : 'full');
      window.location.href = res.checkout_url;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ไม่สามารถเริ่มการชำระเงินได้');
      setPaying(false);
    }
  };

  return (
    <div className="pay">
      <div className="pay-hero">
        <div className="container">
          <Link href={`/booking/${booking.code}`} className="ib" aria-label="ย้อนกลับ"><IconBack size={22} /></Link>
          <h1>ชำระเงิน</h1>
          <p>ขั้นที่ 3 จาก 3</p>
        </div>
      </div>

      <div className="container pay-body col gap-12">
        <div className="card pad">
          <div className="row"><span className="mut xs">สรุปการจอง · {booking.code}</span><b>{baht(booking.estimated_price)}</b></div>
          <div className="summary-route">{booking.pickup_address} → {booking.dropoff_address}</div>
          <div className="mut xs">{when} · {booking.vehicle.name} · {booking.passengers} คน</div>
          {booking.paid_amount > 0 && <div className="ok xs">ชำระแล้ว {baht(booking.paid_amount)} · คงเหลือ {baht(booking.outstanding)}</div>}
        </div>

        {settled ? (
          <div className="card pad center-col">
            {!closed && <span className="okbadge"><IconCheck size={28} /></span>}
            <b>{closed ? (booking.status === 'expired' ? 'การจองนี้หมดเวลาชำระเงินแล้ว' : 'การจองนี้ถูกยกเลิกแล้ว') : 'การจองนี้ชำระเงินครบแล้ว'}</b>
            <Link href={`/booking/${booking.code}`} className="btn">ดูสถานะการจอง</Link>
          </div>
        ) : (
          <>
            {canDeposit && (
              <div className="seg2">
                <button type="button" className={`chip ${plan === 'deposit' ? 'on' : ''}`} onClick={() => setPlan('deposit')}>จ่ายมัดจำ {baht(booking.deposit)}</button>
                <button type="button" className={`chip ${plan === 'full' ? 'on' : ''}`} onClick={() => setPlan('full')}>จ่ายเต็มจำนวน</button>
              </div>
            )}

            <button type="button" className={`card paym ${method === 'qr_promptpay' ? 'is-on' : ''}`} onClick={() => setMethod('qr_promptpay')} aria-pressed={method === 'qr_promptpay'}>
              <span className="radio" aria-hidden="true" />
              <span className="paym-ico qr"><IconQr size={22} /></span>
              <span className="paym-text">
                <b>ThaiQR พร้อมเพย์</b>
                <small className="mut">สแกนจ่ายผ่านแอปธนาคารทุกธนาคาร</small>
              </span>
            </button>

            <button type="button" className={`card paym ${method === 'card' ? 'is-on' : ''}`} onClick={() => setMethod('card')} aria-pressed={method === 'card'}>
              <span className="radio" aria-hidden="true" />
              <span className="paym-ico"><IconCard size={22} /></span>
              <span className="paym-text">
                <b>บัตรเครดิต / เดบิต</b>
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
            <span className="mut small">ยอดชำระตอนนี้{plan === 'deposit' && canDeposit ? ` (มัดจำ ${Math.round((booking.deposit / booking.estimated_price) * 100)}%)` : ''}</span>
            <b className="big">{baht(amount)}</b>
          </div>
          <button type="button" className="btn" onClick={pay} disabled={paying}>
            <IconShield size={18} /> {paying ? 'กำลังไปหน้าชำระเงิน…' : 'ชำระเงินอย่างปลอดภัย'}
          </button>
          <p className="mut xs center">ข้อมูลบัตรประมวลผลโดยผู้ให้บริการชำระเงิน ระบบของเราไม่เก็บเลขบัตร</p>
        </div>
      )}
    </div>
  );
}
