'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { baht, dapi, tTime, type JobDetail } from '@/lib/driver/api';
import { markSharedDevice } from '@/lib/myTrips';
import { useToast } from '@/components/driver/Shell';
import { ICheck, IX } from '@/components/driver/icons';

const COLLECT_STEPS = ['arrived', 'picked_up', 'dropped_off'];
const REASONS = ['ลูกค้าจะโอนภายหลัง', 'ลูกค้าบริษัท วางบิล', 'ลูกค้าไม่ยอมจ่าย'];

/** The customer's balance on a running trip: take cash, or let the customer pay online on this phone. */
export default function CashCard({ job, onPaid }: { job: JobDetail; onPaid: () => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  const canCollect = !!job.trip_status && COLLECT_STEPS.includes(job.trip_status);

  // The customer may be paying online right now: the balance disappears by itself.
  useEffect(() => {
    if (job.outstanding <= 0 || !canCollect || open) return;
    const t = setInterval(() => document.visibilityState === 'visible' && onPaid(), 10000);
    return () => clearInterval(t);
  }, [job.outstanding, canCollect, open, onPaid]);

  if (job.is_cancelled || job.driver_response !== 'accepted') return null;
  if (job.outstanding <= 0) {
    return job.cash_collected ? (
      <div className="notice green">รับเงินสดแล้ว {baht(job.cash_collected.amount)} · {tTime(job.cash_collected.at)} น.</div>
    ) : null;
  }
  return (
    <section className="card card-pad stack" aria-label="เก็บเงินลูกค้า">
      <div className="row between">
        <div>
          <div className="mut sm">ต้องเก็บจากลูกค้า</div>
          <b className="num red" style={{ fontSize: 28 }}>{baht(job.outstanding)}</b>
        </div>
        {job.trip_status === 'closed' && <span className="tag amber">ยังไม่ได้เก็บ</span>}
      </div>
      {!job.price_confirmed && job.trip_status !== 'closed' && <div className="notice amber" style={{ marginTop: 0 }}>ราคานี้ยังเป็นราคาประเมิน กรุณาโทรเช็กยอดกับแอดมินก่อนเก็บเงิน</div>}
      {job.trip_status === 'closed' ? (
        job.uncollected_reason && <div className="sm mut">{job.uncollected_reason}</div>
      ) : canCollect ? (
        <div className="btns even">
          <a className="btn outline" href={job.pay_path} onClick={markSharedDevice} target="_blank" rel="noopener noreferrer">ลูกค้าสแกน QR</a>
          <button className="btn" onClick={() => setOpen(true)}>รับเงินสด</button>
        </div>
      ) : (
        <div className="sm mut">เก็บเงินได้ตั้งแต่ถึงจุดรับจนถึงก่อนปิดงาน</div>
      )}
      {open && <CollectSheet job={job} onClose={() => setOpen(false)} onDone={async () => { await onPaid(); setOpen(false); }} />}
    </section>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  // Outside the glass cards: a fixed sheet inside one would be placed in the card, not on the screen.
  return createPortal(
    <div className="ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal stack" role="dialog" aria-modal="true" aria-label={title}>
        <div className="row between">
          <h2 style={{ fontSize: 20 }}>{title}</h2>
          <button className="back" style={{ width: 40, height: 40 }} onClick={onClose} aria-label="ปิด"><IX size={18} /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

function CollectSheet({ job, onClose, onDone }: { job: JobDetail; onClose: () => void; onDone: () => Promise<void> }) {
  const toast = useToast();
  const due = job.outstanding;
  const [given, setGiven] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const n = Number(given || 0);
  const change = n - due;
  // Amounts customers usually hand over: the exact balance, then rounded up to full notes.
  const quick = Array.from(new Set([due, Math.ceil(due / 500) * 500, Math.ceil(due / 1000) * 1000]));

  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      await dapi.post(`/jobs/${job.code}/cash`, { amount: due, given: n });
      toast(change > 0 ? `รับเงินแล้ว · ทอน ${baht(change)}` : 'รับเงินแล้ว');
      await onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ');
      setBusy(false);
    }
  };

  return (
    <Sheet title="รับเงินสด" onClose={onClose}>
      <div className="row between"><span className="mut">ยอดที่ต้องเก็บ</span><b className="num red" style={{ fontSize: 24 }}>{baht(due)}</b></div>
      <div className="fld">
        <label htmlFor="given">ลูกค้าให้เงินมา (บาท)</label>
        <input id="given" className="inp big num" inputMode="numeric" value={given} placeholder="0" autoFocus onChange={(e) => setGiven(e.target.value.replace(/\D/g, '').slice(0, 7))} />
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        {quick.map((q) => <button key={q} type="button" className="chip" style={{ border: 0, minHeight: 40, padding: '0 14px' }} onClick={() => setGiven(String(q))}>{q === due ? `พอดี ${baht(q)}` : baht(q)}</button>)}
      </div>
      {n > 0 && (change >= 0
        ? <div className="notice green row between" style={{ marginTop: 0 }}><span>เงินทอน</span><b className="num" style={{ fontSize: 22 }}>{baht(change)}</b></div>
        : <div className="notice amber" style={{ marginTop: 0 }}>ยังขาด {baht(-change)} · ถ้าลูกค้าจ่ายไม่ครบ ให้โทรหาแอดมิน</div>)}
      {err && <div className="notice red" role="alert" style={{ marginTop: 0 }}>{err}</div>}
      <button className="btn block lg" disabled={busy || change < 0} onClick={save}>{busy ? <span className="spinner" /> : <><ICheck size={20} /> ยืนยันรับเงินสด {baht(due)}</>}</button>
      <p className="xs mut">กดแล้วแก้เองไม่ได้ ถ้ากดผิดให้แจ้งแอดมิน</p>
    </Sheet>
  );
}

/** Closing a trip that still has a balance: the driver says why the money was not collected. */
export function UncollectedSheet({ amount, busy, onClose, onSubmit }: { amount: number; busy: boolean; onClose: () => void; onSubmit: (reason: string) => void }) {
  const [pick, setPick] = useState('');
  const [other, setOther] = useState('');
  const reason = pick === 'other' ? other.trim() : pick;
  return (
    <Sheet title="ปิดงานโดยยังไม่ได้เก็บเงิน" onClose={onClose}>
      <div className="notice amber" style={{ marginTop: 0 }}>ลูกค้ายังค้าง {baht(amount)} · ถ้าเก็บเงินได้ ให้ปิดหน้านี้แล้วกด “รับเงินสด”</div>
      <div className="stack" role="radiogroup" aria-label="เหตุผล">
        {[...REASONS.map((r) => [r, r]), ['other', 'อื่นๆ']].map(([k, l]) => (
          <button key={k} type="button" role="radio" aria-checked={pick === k} className={`btn block ${pick === k ? '' : 'ghost'}`} onClick={() => setPick(k)}>{l}</button>
        ))}
      </div>
      {pick === 'other' && <div className="fld"><label htmlFor="why">เหตุผล</label><input id="why" className="inp" maxLength={200} value={other} onChange={(e) => setOther(e.target.value)} autoFocus /></div>}
      <button className="btn block lg" disabled={busy || !reason} onClick={() => onSubmit(reason)}>{busy ? <span className="spinner" /> : 'ปิดงานและแจ้งแอดมิน'}</button>
    </Sheet>
  );
}
