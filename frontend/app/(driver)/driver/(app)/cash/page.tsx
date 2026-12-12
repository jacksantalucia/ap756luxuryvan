'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { baht, dapi, dfetch, tDate, tTime } from '@/lib/driver/api';
import { preparePhoto } from '@/components/driver/media';
import { useToast } from '@/components/driver/Shell';
import { IBack, ICamera, IX } from '@/components/driver/icons';

type Data = {
  total: number;
  due_at: string | null;
  overdue: boolean;
  items: { id: number; code: string; customer: string; amount: number; at: string }[];
  handovers: { id: number; method: string; amount: number; received: number | null; status: 'pending' | 'received' | 'rejected'; reason: string | null; codes: string[]; created_at: string }[];
};

const STATUS = { pending: ['รอแอดมินตรวจ', 'amber'], received: ['รับแล้ว', 'green'], rejected: ['ไม่รับยอด', 'red'] } as const;

/** Cash the driver holds for the company, and sending it in. */
export default function CashPage() {
  const toast = useToast();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [method, setMethod] = useState<'cash' | 'bank_transfer'>('cash');
  const [slip, setSlip] = useState<{ blob: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => dapi.get<Data>('/cash').then(setData).catch((e) => setError(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  const pickSlip = async (f: File) => {
    try {
      const p = await preparePhoto(f, 'สลิปส่งเงินสด');
      setSlip({ blob: p.blob, url: URL.createObjectURL(p.blob) });
    } catch (e) {
      toast(e instanceof Error ? e.message : 'เปิดรูปไม่ได้', true);
    }
  };

  const send = async () => {
    if (!data) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('expected', String(data.total));
      fd.append('method', method);
      if (method === 'bank_transfer' && slip) fd.append('slip', slip.blob, 'slip.jpg');
      setData(await dfetch<Data>('/cash/handover', { method: 'POST', body: fd }));
      setSlip(null);
      toast('แจ้งส่งเงินแล้ว · รอแอดมินตรวจรับ');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'ส่งไม่สำเร็จ', true);
      load();
    } finally {
      setBusy(false);
    }
  };

  if (error && !data) return <div className="center"><div className="notice red">{error}</div></div>;
  if (!data) return <div className="center"><span className="spinner dark" /></div>;

  return (
    <>
      <div className="page-head">
        <Link href="/driver" className="back" aria-label="กลับ"><IBack /></Link>
        <h1>เงินสดที่ต้องส่ง</h1>
      </div>
      <div className="pad stack" style={{ paddingBottom: 110 }}>
        <section className="card card-pad">
          <div className="mut sm">ถืออยู่ตอนนี้</div>
          <div className="num b red" style={{ fontSize: 36 }}>{baht(data.total)}</div>
          {data.due_at && <div className={`notice ${data.overdue ? 'red' : 'amber'}`}>{data.overdue ? 'เลยกำหนดส่งแล้ว' : 'ส่งภายใน'} {tDate(data.due_at, { weekday: 'short' })}</div>}
          {data.items.length > 0 && (
            <div className="list" style={{ marginTop: 10 }}>
              {data.items.map((i) => (
                <div className="item" key={i.id}>
                  <div className="grow"><div className="b ell">{i.customer}</div><div className="sm mut">{i.code} · {tDate(i.at)} {tTime(i.at)}</div></div>
                  <b className="num">{baht(i.amount)}</b>
                </div>
              ))}
            </div>
          )}
        </section>

        {data.total > 0 && (
          <section className="card card-pad stack">
            <h2 style={{ fontSize: 19 }}>ส่งเงินทั้งหมด {baht(data.total)}</h2>
            <div className="btns even" role="radiogroup" aria-label="วิธีส่งเงิน">
              {([['cash', 'เงินสดที่ออฟฟิศ'], ['bank_transfer', 'โอนเข้าบริษัท']] as const).map(([k, l]) => (
                <button key={k} type="button" role="radio" aria-checked={method === k} className={`btn ${method === k ? 'outline' : 'ghost'}`} onClick={() => setMethod(k)}>{l}</button>
              ))}
            </div>
            {method === 'bank_transfer' && (slip ? (
              <div className="upload" style={{ justifyContent: 'space-between', padding: '0 14px' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={slip.url} alt="สลิป" />
                <span className="ink2">แนบสลิปแล้ว</span>
                <button className="back" style={{ width: 40, height: 40, boxShadow: 'none' }} onClick={() => setSlip(null)} aria-label="ลบสลิป"><IX size={18} /></button>
              </div>
            ) : (
              <label className="upload">
                <ICamera /> แนบสลิปโอนเงิน
                <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) pickSlip(f); }} />
              </label>
            ))}
            <button className="btn block lg" disabled={busy || (method === 'bank_transfer' && !slip)} onClick={send}>{busy ? <span className="spinner" /> : 'แจ้งส่งเงิน'}</button>
          </section>
        )}

        <section>
          <h2 style={{ fontSize: 21, margin: '10px 2px 12px' }}>ประวัติการส่งเงิน</h2>
          <div className="card card-pad list" style={{ paddingTop: 4, paddingBottom: 4 }}>
            {data.handovers.length ? data.handovers.map((h) => (
              <div className="item" key={h.id}>
                <div className="grow">
                  <div className="b num">{baht(h.received ?? h.amount)}</div>
                  <div className="sm mut">{tDate(h.created_at)} {tTime(h.created_at)} · {h.method === 'cash' ? 'เงินสด' : 'โอน'}</div>
                  {h.received !== null && h.received !== h.amount && <div className="xs red">เก็บมา {baht(h.amount)} · {h.received < h.amount ? 'ขาด' : 'เกิน'} {baht(Math.abs(h.received - h.amount))}</div>}
                  {h.reason && <div className="xs red">{h.reason}</div>}
                </div>
                <span className={`tag ${STATUS[h.status][1]}`}>{STATUS[h.status][0]}</span>
              </div>
            )) : <div className="empty">ยังไม่เคยส่งเงิน</div>}
          </div>
        </section>
      </div>
    </>
  );
}
