'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { baht } from '@/lib/pricing';

/** Read the way the browser will read it: "/\\other.com" looks like one of our paths but opens another site. */
function sameSite(url: string, origin: string): boolean {
  try {
    return new URL(url, origin).origin === origin;
  } catch {
    return false;
  }
}

/**
 * DEV ONLY: stands in for Beam's hosted checkout when the API runs without
 * Beam credentials (mock mode). No money moves.
 */
function MockCheckout() {
  const q = useSearchParams();
  const paymentId = q.get('payment') ?? '';
  const method = q.get('method') ?? 'qr_promptpay';
  const amount = Number(q.get('amount') ?? 0);
  const ret = q.get('return') ?? '/';
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  // Decorative pseudo-QR pattern
  const cells = useMemo(() => {
    let seed = Number(paymentId) * 9301 + 49297 || 7;
    return Array.from({ length: 21 * 21 }, () => ((seed = (seed * 9301 + 49297) % 233280) / 233280) > 0.52);
  }, [paymentId]);

  // Read the origin after mount so server and first client render match (no hydration warning).
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);
  const safeReturn = origin && sameSite(ret, origin) ? ret : '/';

  const complete = async () => {
    setBusy(true);
    try {
      await api.mockComplete(paymentId);
      window.location.href = safeReturn;
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'ผิดพลาด');
      setBusy(false);
    }
  };

  return (
    <div className="container page-pad col gap-14 mock">
      <div className="alert warn">โหมดทดสอบ ยังไม่ได้เชื่อมต่อระบบรับชำระเงิน จึงไม่มีการตัดเงินจริง</div>
      <div className="card pad center-col">
        <div className="mut xs">ยอดชำระ</div>
        <div className="big">{baht(amount)}</div>
        {method === 'qr_promptpay' ? (
          <div className="qr-box" aria-label="QR พร้อมเพย์ (จำลอง)">
            {cells.map((on, i) => {
              const x = i % 21;
              const y = Math.floor(i / 21);
              const finder = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13);
              const ring = finder && ((x % 14 === 0 || x % 14 === 6 || y % 14 === 0 || y % 14 === 6) || (x % 14 >= 2 && x % 14 <= 4 && y % 14 >= 2 && y % 14 <= 4));
              return <i key={i} className={(finder ? ring : on) ? 'on' : ''} />;
            })}
          </div>
        ) : (
          <div className="mock-card">
            <div>4242 4242 4242 4242</div>
            <div className="row mut xs"><span>12/30</span><span>CVV •••</span></div>
          </div>
        )}
        {err && <p className="err">{err}</p>}
        <button type="button" className="btn" onClick={complete} disabled={busy}>{busy ? 'กำลังดำเนินการ…' : 'จำลองการชำระเงินสำเร็จ'}</button>
        <a href={safeReturn} className="mut xs">ยกเลิก กลับไปหน้าการจอง</a>
      </div>
    </div>
  );
}

export default function MockPage() {
  return (
    <Suspense fallback={null}>
      <MockCheckout />
    </Suspense>
  );
}
