'use client';

import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/admin/api';
import { baht, fmtDate, fmtDateTime } from '@/lib/admin/format';
import { ADMIN_API, ap } from '@/lib/admin/paths';
import { useAuth } from '@/components/admin/auth';
import { ICheck, IX } from '@/components/admin/icons';
import { Badge, Empty, ErrorBox, Field, fieldErrors, Guard, Loading, Modal, PageHeader, useAction, useLoad } from '@/components/admin/ui';

type Item = { id: number; code: string; customer: string; amount: number; at: string };
type DriverRow = { id: number; name: string; phone: string; total: number; due_at: string; overdue: boolean; items: Item[] };
type Handover = { id: number; driver: string; method: string; amount: number; received: number | null; status: string; reason: string | null; has_slip: boolean; codes: string[]; created_at: string; reviewed_at: string | null; reviewed_by: string | null };
type Job = { code: string; customer: string; phone: string; driver: string | null; pickup_at: string; outstanding: number; price_confirmed: boolean; reason: string | null };
type Data = { drivers: DriverRow[]; pending: Handover[]; history: Handover[]; uncollected: Job[]; upcoming: Job[] };

/** What staff are counting: everything a driver holds, or a handover the driver already sent in. */
type Count = { title: string; amount: number; url: string; body: Record<string, unknown> };
type Reason = { title: string; label: string; ok: string; url: string; body: Record<string, unknown>; done: string };

export default function DriverCashPage() {
  return (
    <Guard perm={['finance.view', 'drivers.manage']}>
      <DriverCash />
    </Guard>
  );
}

const Codes = ({ codes }: { codes: string[] }) => <>{codes.map((c, i) => <span key={c}>{i > 0 && ', '}<Link className="red" href={ap(`/orders/${c}`)}>{c}</Link></span>)}</>;

function DriverCash() {
  const { can } = useAuth();
  const manage = can('finance.manage');
  const { data: loaded, error, loading, reload } = useLoad((s) => api.get<Data>('/driver-cash', s), []);
  const [saved, setSaved] = useState<Data | null>(null);
  const data = saved ?? loaded;
  const [count, setCount] = useState<Count | null>(null);
  const [reason, setReason] = useState<Reason | null>(null);
  const done = (d: Data) => {
    setSaved(d);
    setCount(null);
    setReason(null);
    window.dispatchEvent(new Event('cash:refresh'));
  };

  if (error && !data) return <ErrorBox message={error} onRetry={reload} />;
  if (loading && !data) return <Loading />;
  if (!data) return null;
  const held = data.drivers.reduce((a, d) => a + d.total, 0);
  const overdue = data.drivers.filter((d) => d.overdue);

  return (
    <>
      <PageHeader title="เงินสดจากคนขับ" sub="เงินที่คนขับเก็บจากลูกค้าหน้างาน จนถึงบริษัทนับรับ" />
      <div className="tiles">
        <div className="card tile"><span className="lbl">อยู่กับคนขับ</span><span className="val">{baht(held)}</span><span className="sub">{data.drivers.length} คน</span></div>
        <div className="card tile"><span className="lbl">เลยกำหนดส่ง</span><span className="val" style={{ color: overdue.length ? 'var(--red)' : undefined }}>{baht(overdue.reduce((a, d) => a + d.total, 0))}</span><span className="sub">{overdue.length} คน</span></div>
        <div className="card tile"><span className="lbl">รอตรวจรับ</span><span className="val" style={{ color: data.pending.length ? 'var(--warn)' : undefined }}>{baht(data.pending.reduce((a, h) => a + h.amount, 0))}</span><span className="sub">{data.pending.length} รายการ</span></div>
        <div className="card tile"><span className="lbl">งานจบแล้วยังเก็บไม่ได้</span><span className="val">{baht(data.uncollected.reduce((a, j) => a + j.outstanding, 0))}</span><span className="sub">{data.uncollected.length} งาน</span></div>
      </div>

      <div className="stack">
        {data.pending.length > 0 && (
          <section className="card">
            <div className="card-h"><h3>คนขับแจ้งส่งเงิน รอตรวจรับ</h3></div>
            <div className="tbl-wrap">
              <table className="tbl">
                <thead><tr><th>คนขับ</th><th>แจ้งเมื่อ</th><th>วิธีส่ง</th><th>งาน</th><th className="num">ยอด</th><th /></tr></thead>
                <tbody>
                  {data.pending.map((h) => (
                    <tr key={h.id}>
                      <td><b className="sm">{h.driver}</b></td>
                      <td className="sm nowrap">{fmtDateTime(h.created_at)}</td>
                      <td className="sm">{h.method === 'cash' ? 'เงินสดที่ออฟฟิศ' : 'โอนเงิน'}{h.has_slip && <div><a className="red xs" href={`${ADMIN_API}/driver-cash/handovers/${h.id}/slip`} target="_blank" rel="noopener noreferrer">ดูสลิป</a></div>}</td>
                      <td className="sm"><Codes codes={h.codes} /></td>
                      <td className="num b">{baht(h.amount)}</td>
                      <td className="right nowrap">
                        {manage && (
                          <>
                            <button className="btn sm" onClick={() => setCount({ title: `รับเงินจาก ${h.driver}`, amount: h.amount, url: `/driver-cash/handovers/${h.id}/review`, body: { decision: 'received' } })}><ICheck size={14} /> รับเงิน</button>{' '}
                            <button className="btn sm danger" title="ไม่รับยอด" aria-label={`ไม่รับยอดจาก ${h.driver}`} onClick={() => setReason({ title: `ไม่รับยอด ${baht(h.amount)} จาก ${h.driver}`, label: 'เหตุผล (คนขับจะเห็นข้อความนี้)', ok: 'ไม่รับยอด', url: `/driver-cash/handovers/${h.id}/review`, body: { decision: 'rejected' }, done: 'ไม่รับยอดแล้ว · เงินกลับไปอยู่ในชื่อคนขับ' })}><IX size={14} /></button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section className="card">
          <div className="card-h"><h3>เงินสดที่อยู่กับคนขับ</h3></div>
          {data.drivers.length ? data.drivers.map((d) => (
            <div key={d.id} className="card-b" style={{ borderTop: '1px solid var(--line)' }}>
              <div className="row wrap" style={{ justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <b>{d.name}</b> {d.overdue && <Badge tone="red">เลยกำหนดส่ง</Badge>}
                  <div className="xs mut"><a href={`tel:${d.phone}`}>{d.phone}</a> · กำหนดส่ง {fmtDate(d.due_at)}</div>
                </div>
                <div className="row" style={{ gap: 12 }}>
                  <b className="num" style={{ fontSize: 18 }}>{baht(d.total)}</b>
                  {manage && <button className="btn sm" onClick={() => setCount({ title: `รับเงินจาก ${d.name}`, amount: d.total, url: `/driver-cash/drivers/${d.id}/receive`, body: { expected: d.total } })}>นับรับเงิน</button>}
                </div>
              </div>
              <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'grid', gap: 6 }}>
                {d.items.map((i) => (
                  <li key={i.id} className="row sm" style={{ justifyContent: 'space-between', gap: 10 }}>
                    <span style={{ minWidth: 0 }}><Link className="red" href={ap(`/orders/${i.code}`)}>{i.code}</Link> · {i.customer} <span className="mut xs">{fmtDateTime(i.at)}</span></span>
                    <span className="row nowrap" style={{ gap: 8 }}>
                      <span className="num">{baht(i.amount)}</span>
                      {manage && <button className="btn sm ghost" onClick={() => setReason({ title: `ยกเลิกรายการรับเงิน ${i.code}`, label: `เหตุผล · ลูกค้าจะกลับไปค้างชำระ ${baht(i.amount)}`, ok: 'ยกเลิกรายการ', url: `/driver-cash/payments/${i.id}/void`, body: {}, done: 'ยกเลิกรายการรับเงินแล้ว' })}>บันทึกผิด</button>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )) : <Empty>ไม่มีเงินสดค้างอยู่กับคนขับ</Empty>}
        </section>

        {data.uncollected.length > 0 && <Jobs title="งานจบแล้ว ยังเก็บเงินไม่ได้" jobs={data.uncollected} />}
        {data.upcoming.length > 0 && <Jobs title="งานวันนี้และพรุ่งนี้ที่ลูกค้ายังค้างชำระ" jobs={data.upcoming} upcoming />}

        <section className="card">
          <div className="card-h"><h3>ประวัติรับเงินล่าสุด</h3></div>
          {data.history.length ? (
            <div className="tbl-wrap">
              <table className="tbl">
                <thead><tr><th>ตรวจเมื่อ</th><th>คนขับ</th><th>วิธีส่ง</th><th>งาน</th><th className="num">เก็บมา</th><th className="num">รับจริง</th><th>สถานะ</th></tr></thead>
                <tbody>
                  {data.history.map((h) => (
                    <tr key={h.id}>
                      <td className="sm nowrap">{h.reviewed_at && fmtDateTime(h.reviewed_at)}{h.reviewed_by && <div className="xs mut">{h.reviewed_by}</div>}</td>
                      <td className="sm">{h.driver}</td>
                      <td className="sm">{h.method === 'cash' ? 'เงินสด' : 'โอนเงิน'}{h.has_slip && <> · <a className="red" href={`${ADMIN_API}/driver-cash/handovers/${h.id}/slip`} target="_blank" rel="noopener noreferrer">สลิป</a></>}</td>
                      <td className="sm"><Codes codes={h.codes} /></td>
                      <td className="num">{baht(h.amount)}</td>
                      <td className={`num b ${h.received !== null && h.received < h.amount ? 'red' : ''}`}>{h.received === null ? '–' : baht(h.received)}</td>
                      <td><Badge tone={h.status === 'received' ? 'good' : 'red'}>{h.status === 'received' ? 'รับแล้ว' : 'ไม่รับยอด'}</Badge>{h.reason && <div className="xs red">{h.reason}</div>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty>ยังไม่มีประวัติ</Empty>}
        </section>
      </div>

      {count && <CountModal count={count} onClose={() => setCount(null)} onDone={done} />}
      {reason && <ReasonModal r={reason} onClose={() => setReason(null)} onDone={done} />}
    </>
  );
}

function Jobs({ title, jobs, upcoming }: { title: string; jobs: Job[]; upcoming?: boolean }) {
  return (
    <section className="card">
      <div className="card-h"><h3>{title}</h3></div>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>งาน</th><th>วันรับ</th><th>คนขับ</th><th className="num">ค้างชำระ</th><th>{upcoming ? 'ราคา' : 'เหตุผลจากคนขับ'}</th></tr></thead>
          <tbody>
            {jobs.map((j) => (
              <tr key={j.code}>
                <td className="sm"><Link className="red b" href={ap(`/orders/${j.code}`)}>{j.code}</Link><div>{j.customer}</div><a className="xs mut" href={`tel:${j.phone}`}>{j.phone}</a></td>
                <td className="sm nowrap">{fmtDateTime(j.pickup_at)}</td>
                <td className="sm">{j.driver ?? '–'}</td>
                <td className="num b red">{baht(j.outstanding)}</td>
                <td className="sm">{upcoming ? (j.price_confirmed ? <Badge tone="good">ยืนยันแล้ว</Badge> : <Badge tone="warn">ต้องยืนยันราคาก่อนเก็บ</Badge>) : j.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function CountModal({ count, onClose, onDone }: { count: Count; onClose: () => void; onDone: (d: Data) => void }) {
  const [received, setReceived] = useState(String(count.amount));
  const [why, setWhy] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  const n = Number(received);
  const diff = n - count.amount;
  const valid = received !== '' && Number.isInteger(n) && n >= 0 && (diff === 0 || !!why.trim());
  const save = () => run(async () => {
    try { onDone(await api.post<Data>(count.url, { ...count.body, received: n, reason: diff ? why.trim() : null })); } catch (e) { setErrs(fieldErrors(e)); throw e; }
  }, `รับเงิน ${baht(n)} แล้ว`).catch(() => {});
  return (
    <Modal title={count.title} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>ยกเลิก</button><button className="btn" disabled={busy || !valid} onClick={save}>{busy ? <span className="spinner" /> : `ยืนยันรับ ${baht(n || 0)}`}</button></>}>
      <div className="stack">
        <p className="sm">ยอดที่คนขับเก็บมา <b className="num">{baht(count.amount)}</b></p>
        <Field label="นับได้จริง (บาท)" error={errs.received}><input className="inp num" type="number" min={0} value={received} onChange={(e) => setReceived(e.target.value)} autoFocus /></Field>
        {received !== '' && diff !== 0 && (
          <Field label={`${diff < 0 ? 'ขาด' : 'เกิน'} ${baht(Math.abs(diff))} · เหตุผล`} error={errs.reason}><input className="inp" value={why} maxLength={200} onChange={(e) => setWhy(e.target.value)} /></Field>
        )}
      </div>
    </Modal>
  );
}

function ReasonModal({ r, onClose, onDone }: { r: Reason; onClose: () => void; onDone: (d: Data) => void }) {
  const [text, setText] = useState('');
  const { busy, run } = useAction();
  const save = () => run(async () => onDone(await api.post<Data>(r.url, { ...r.body, reason: text.trim() })), r.done).catch(() => {});
  return (
    <Modal title={r.title} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>กลับ</button><button className="btn bad" disabled={busy || !text.trim()} onClick={save}>{r.ok}</button></>}>
      <Field label={r.label}><input className="inp" value={text} maxLength={200} onChange={(e) => setText(e.target.value)} autoFocus /></Field>
    </Modal>
  );
}
