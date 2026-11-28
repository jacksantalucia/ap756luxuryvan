'use client';

import { useCallback, useEffect, useState } from 'react';
import { baht, dfetch, dapi } from '@/lib/driver/api';
import { preparePhoto } from '@/components/driver/media';
import { useToast } from '@/components/driver/Shell';
import { ICamera, IFuel, IParking, IPlusC, IRoad, IX } from '@/components/driver/icons';

type Data = {
  date: string;
  total: number;
  count: number;
  pending: number;
  items: { id: number; category: string; label: string; description: string; amount: number; liters: number | null; booking_code: string | null; status: string; reject_reason: string | null; has_receipt: boolean; time: string }[];
  last_fuel: { odometer: number; liters: number } | null;
  jobs: { code: string; label: string }[];
};

const CATS = [
  { key: 'fuel', label: 'น้ำมัน', icon: <IFuel /> },
  { key: 'toll', label: 'ทางด่วน', icon: <IRoad /> },
  { key: 'parking', label: 'จอดรถ', icon: <IParking /> },
  { key: 'other', label: 'อื่นๆ', icon: <IPlusC /> },
];
const ICON: Record<string, React.ReactNode> = { fuel: <IFuel />, toll: <IRoad />, parking: <IParking />, other: <IPlusC /> };
const STATUS: Record<string, [string, string]> = { pending: ['รออนุมัติ', 'amber'], approved: ['อนุมัติแล้ว', 'green'], rejected: ['ไม่อนุมัติ', 'red'] };

export default function ExpensesPage() {
  const toast = useToast();
  const [data, setData] = useState<Data | null>(null);
  const [cat, setCat] = useState('fuel');
  const [job, setJob] = useState('');
  const [amount, setAmount] = useState('');
  const [liters, setLiters] = useState('');
  const [odo, setOdo] = useState('');
  const [note, setNote] = useState('');
  const [receipt, setReceipt] = useState<{ blob: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});

  const load = useCallback(() => dapi.get<Data>('/expenses').then((d) => { setData(d); setJob((j) => j || d.jobs.at(-1)?.code || ''); }), []);
  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const kmPerL = cat === 'fuel' && data?.last_fuel && odo && liters ? (Number(odo.replace(/\D/g, '')) - data.last_fuel.odometer) / Number(liters) : null;

  const pickReceipt = async (f: File) => {
    try {
      const p = await preparePhoto(f, 'ใบเสร็จ');
      setReceipt({ blob: p.blob, url: URL.createObjectURL(p.blob) });
    } catch (e) {
      toast(e instanceof Error ? e.message : 'เปิดรูปไม่ได้', true);
    }
  };

  const submit = async () => {
    setBusy(true);
    setErrs({});
    try {
      const fd = new FormData();
      fd.append('category', cat);
      fd.append('amount', String(Number(amount.replace(/\D/g, ''))));
      if (cat === 'fuel') fd.append('liters', liters);
      if (odo) fd.append('odometer', String(Number(odo.replace(/\D/g, ''))));
      if (job) fd.append('booking_code', job);
      if (note.trim()) fd.append('description', note.trim());
      if (receipt) fd.append('receipt', receipt.blob, 'receipt.jpg');
      setData(await dfetch<Data>('/expenses', { method: 'POST', body: fd }));
      setAmount('');
      setLiters('');
      setOdo('');
      setNote('');
      setReceipt(null);
      toast('บันทึกแล้ว · รอแอดมินอนุมัติ');
    } catch (e) {
      const ae = e as { errors?: Record<string, string[]>; message?: string };
      setErrs(Object.fromEntries(Object.entries(ae.errors ?? {}).map(([k, v]) => [k, v[0]])));
      toast(ae.message ?? 'บันทึกไม่สำเร็จ', true);
    } finally {
      setBusy(false);
    }
  };

  const valid = Number(amount.replace(/\D/g, '')) > 0 && (cat !== 'fuel' || Number(liters) > 0);

  return (
    <>
      <header className="hero" style={{ paddingBottom: 30 }}>
        <div className="date">บันทึกค่าใช้จ่าย</div>
        <div className="row between" style={{ alignItems: 'flex-end' }}>
          <h1 style={{ fontSize: 40 }} className="num">{baht(data?.total ?? 0)}</h1>
          <div style={{ textAlign: 'right', opacity: 0.9 }}>
            <div>วันนี้ {data?.count ?? 0} รายการ</div>
            <div>รออนุมัติ {data?.pending ?? 0}</div>
          </div>
        </div>
      </header>

      <div className="pad stack" style={{ marginTop: 16 }}>
        <section className="card card-pad stack">
          <div className="fld">
            <label>ประเภท</label>
            <div className="cats" role="radiogroup" aria-label="ประเภทค่าใช้จ่าย">
              {CATS.map((c) => (
                <button key={c.key} type="button" role="radio" aria-checked={cat === c.key} className={`chip-btn ${cat === c.key ? 'on' : ''}`} onClick={() => setCat(c.key)}>
                  {c.icon}
                  {c.label}
                </button>
              ))}
            </div>
          </div>
          <div className="fld">
            <label htmlFor="job">งานที่เกี่ยวข้อง</label>
            <select id="job" className="inp" value={job} onChange={(e) => setJob(e.target.value)}>
              <option value="">ไม่ระบุงาน</option>
              {data?.jobs.map((j) => <option key={j.code} value={j.code}>{j.label}</option>)}
            </select>
          </div>
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <div className="fld grow">
              <label htmlFor="amt">จำนวนเงิน (บาท)</label>
              <input id="amt" className="inp big num" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d,]/g, ''))} placeholder="0" />
              {errs.amount && <span className="err">{errs.amount}</span>}
            </div>
            {cat === 'fuel' && (
              <div className="fld grow">
                <label htmlFor="lit">ลิตร</label>
                <input id="lit" className="inp num" inputMode="decimal" value={liters} onChange={(e) => setLiters(e.target.value.replace(/[^\d.]/g, ''))} placeholder="0.0" />
                {errs.liters && <span className="err">{errs.liters}</span>}
              </div>
            )}
          </div>
          {cat === 'fuel' && (
            <>
              <div className="fld">
                <label htmlFor="odo">เลขไมล์ตอนเติม</label>
                <input id="odo" className="inp num" inputMode="numeric" value={odo} onChange={(e) => setOdo(e.target.value.replace(/[^\d,]/g, ''))} placeholder={data?.last_fuel ? `ครั้งก่อน ${data.last_fuel.odometer.toLocaleString('th-TH')}` : 'เช่น 48215'} />
              </div>
              <div className="hint">
                {kmPerL && kmPerL > 0 && kmPerL < 40
                  ? `เลขไมล์ ${Number(odo.replace(/\D/g, '')).toLocaleString('th-TH')} · เฉลี่ย ${kmPerL.toFixed(1)} กม./ลิตร จากการเติมครั้งก่อน`
                  : data?.last_fuel
                    ? `เติมครั้งก่อนที่เลขไมล์ ${data.last_fuel.odometer.toLocaleString('th-TH')} · ใส่เลขไมล์เพื่อดูอัตราสิ้นเปลือง`
                    : 'ใส่เลขไมล์ทุกครั้งที่เติม เพื่อคำนวณอัตราสิ้นเปลือง'}
              </div>
            </>
          )}
          {cat === 'other' && (
            <div className="fld"><label htmlFor="note">รายละเอียด</label><input id="note" className="inp" value={note} onChange={(e) => setNote(e.target.value)} placeholder="เช่น ค่าล้างรถ" maxLength={120} /></div>
          )}
          {receipt ? (
            <div className="upload" style={{ justifyContent: 'space-between', padding: '0 14px' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={receipt.url} alt="ใบเสร็จ" />
              <span className="ink2">แนบใบเสร็จแล้ว</span>
              <button className="back" style={{ width: 40, height: 40, boxShadow: 'none' }} onClick={() => setReceipt(null)} aria-label="ลบรูปใบเสร็จ"><IX size={18} /></button>
            </div>
          ) : (
            <label className="upload">
              <ICamera /> ถ่ายรูปใบเสร็จ
              <input type="file" accept="image/*" capture="environment" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) pickReceipt(f); }} />
            </label>
          )}
        </section>

        <section>
          <h2 style={{ fontSize: 21, margin: '10px 2px 12px' }}>รายการวันนี้</h2>
          <div className="card card-pad list" style={{ paddingTop: 4, paddingBottom: 4 }}>
            {data?.items.length ? (
              data.items.map((e) => (
                <div className="item" key={e.id}>
                  <span className="ico-box">{ICON[e.category] ?? <IPlusC />}</span>
                  <div className="grow">
                    <div className="b ell">{e.description}</div>
                    <div className="sm mut">{e.time}{e.booking_code ? ` · ${e.booking_code}` : ''}{!e.has_receipt ? ' · ไม่มีใบเสร็จ' : ''}</div>
                    {e.status === 'rejected' && e.reject_reason && <div className="xs red">{e.reject_reason}</div>}
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="b num">{baht(e.amount)}</div>
                    <div className={`xs ${STATUS[e.status]?.[1] === 'green' ? '' : ''}`} style={{ color: STATUS[e.status]?.[1] === 'green' ? 'var(--green-ink)' : STATUS[e.status]?.[1] === 'red' ? 'var(--red)' : 'var(--amber)' }}>{STATUS[e.status]?.[0]}</div>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty">ยังไม่มีรายการวันนี้</div>
            )}
          </div>
        </section>
        <div style={{ height: 70 }} />
      </div>

      <div className="sticky-cta above-tab">
        <button className="btn block lg" disabled={busy || !valid} onClick={submit}>{busy ? <span className="spinner" /> : 'บันทึกค่าใช้จ่าย'}</button>
      </div>
    </>
  );
}
