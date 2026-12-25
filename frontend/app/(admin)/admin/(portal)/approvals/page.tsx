'use client';

import { useEffect, useState } from 'react';
import { api, qs } from '@/lib/admin/api';
import { ADMIN_API } from '@/lib/admin/paths';
import { baht, fmtDate, fmtTime } from '@/lib/admin/format';
import type { Expense, Paged } from '@/lib/admin/types';
import { useAuth } from '@/components/admin/auth';
import { ICheck, IEdit, IX } from '@/components/admin/icons';
import { Badge, Empty, ErrorBox, Field, fieldErrors, Guard, Loading, Modal, PageHeader, Pager, useAction, useLoad } from '@/components/admin/ui';

type WorkRow = {
  id: number; date: string; driver: string; driver_nickname: string | null; clock_in: string | null; clock_out: string | null;
  worked_minutes: number; regular_minutes: number; ot_minutes: number; ot_amount: number; allowance: number; status: string;
  reject_reason: string | null; vehicle: string | null; plate_no: string | null; reviewed_by: string | null; editable: boolean;
};
type Rules = { offer_minutes: number; regular_hours: number; ot_rate: number; allowance: number; allowance_min_km: number; cash_due_days: number };

const hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
const hhmm = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' }) : '');
const TONE: Record<string, string> = { pending: 'warn', approved: 'good', rejected: 'red', open: 'info' };
const LABEL: Record<string, string> = { pending: 'รออนุมัติ', approved: 'อนุมัติแล้ว', rejected: 'ไม่อนุมัติ', open: 'กำลังทำงาน' };

export default function ApprovalsPage() {
  const { can } = useAuth();
  const tabs = [
    can('drivers.manage') && { key: 'ot', label: 'OT / เบี้ยเลี้ยง' },
    can('finance.manage') && { key: 'expenses', label: 'ค่าใช้จ่ายจากคนขับ' },
    can('drivers.manage') && { key: 'rules', label: 'กติกาคนขับ' },
  ].filter(Boolean) as { key: string; label: string }[];
  const [tab, setTab] = useState<string>('');
  useEffect(() => {
    if (!tab && tabs[0]) setTab(tabs[0].key);
  }, [tab, tabs]);

  return (
    <Guard perm={['drivers.manage', 'finance.manage']}>
      <PageHeader title="อนุมัติ OT / ค่าใช้จ่าย" sub="ตรวจรายการที่คนขับส่งจาก Driver Portal · อนุมัติแล้วจะเข้ารายงานการเงินอัตโนมัติ" />
      <div className="card">
        <div className="tabs" style={{ padding: '0 10px' }} role="tablist">
          {tabs.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} className={`tab ${tab === t.key ? 'on' : ''}`} onClick={() => setTab(t.key)}>{t.label}</button>
          ))}
        </div>
        {tab === 'ot' && <Timesheets />}
        {tab === 'expenses' && <DriverExpenses />}
        {tab === 'rules' && <RulesForm />}
      </div>
    </Guard>
  );
}

function ReasonModal({ title, onClose, onSubmit }: { title: string; onClose: () => void; onSubmit: (reason: string) => void }) {
  const [reason, setReason] = useState('');
  return (
    <Modal title={title} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>ยกเลิก</button><button className="btn bad" disabled={!reason.trim()} onClick={() => onSubmit(reason.trim())}>ไม่อนุมัติ</button></>}>
      <Field label="เหตุผล (คนขับจะเห็นข้อความนี้)"><input className="inp" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus maxLength={200} /></Field>
    </Modal>
  );
}

/** Corrects the hours of one day, e.g. a late evening in the middle of a trip over several days. */
function HoursModal({ row, onClose, onSaved }: { row: WorkRow; onClose: () => void; onSaved: () => void }) {
  const [from, setFrom] = useState(hhmm(row.clock_in));
  const [to, setTo] = useState(hhmm(row.clock_out));
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  const save = () => run(async () => {
    try { await api.put(`/work-days/${row.id}`, { clock_in: from, clock_out: to }); onSaved(); } catch (e) { setErrs(fieldErrors(e)); throw e; }
  }, 'แก้เวลาแล้ว · คำนวณ OT ใหม่').catch(() => {});
  return (
    <Modal title={`แก้เวลาทำงาน · ${row.driver}`} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>ยกเลิก</button><button className="btn" disabled={busy || !from || !to} onClick={save}>บันทึก</button></>}>
      <p className="sm mut" style={{ marginBottom: 12 }}>{fmtDate(row.date + 'T12:00:00+07:00')}</p>
      <div className="grid2">
        <Field label="เริ่มงาน" error={errs.clock_in}><input className="inp" type="time" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="เลิกงาน" hint={from && to && to < from ? 'นับเป็นเช้าวันถัดไป' : undefined} error={errs.clock_out}><input className="inp" type="time" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function Timesheets() {
  const [status, setStatus] = useState('pending');
  const [page, setPage] = useState(1);
  const [rejecting, setRejecting] = useState<WorkRow | null>(null);
  const [editing, setEditing] = useState<WorkRow | null>(null);
  const { data, error, loading, reload } = useLoad((s) => api.get<Paged<WorkRow> & { meta: { pending: number } }>(`/work-days${qs({ status, page })}`, s), [status, page]);
  const { busy, run } = useAction();
  const review = (w: WorkRow, decision: 'approved' | 'rejected', reason?: string) =>
    run(async () => { await api.post(`/work-days/${w.id}/review`, { decision, reason }); setRejecting(null); reload(); }, decision === 'approved' ? `อนุมัติ ${baht(w.ot_amount + w.allowance)} แล้ว · บันทึกเป็นค่าจ้างคนขับ` : 'ไม่อนุมัติแล้ว').catch(() => {});

  return (
    <>
      <div className="card-b row wrap">
        <div className="seg">
          {['pending', 'approved', 'rejected', ''].map((s) => (
            <button key={s} className={status === s ? 'on' : ''} onClick={() => { setStatus(s); setPage(1); }}>{s ? LABEL[s] : 'ทั้งหมด'}{s === 'pending' && data?.meta.pending ? ` (${data.meta.pending})` : ''}</button>
          ))}
        </div>
      </div>
      {error ? <div className="card-b"><ErrorBox message={error} onRetry={reload} /></div> : loading && !data ? <Loading /> : (
        <>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>วันที่</th><th>คนขับ</th><th>เวลา</th><th className="num">ชั่วโมง</th><th className="num">OT</th><th className="num">ค่า OT</th><th className="num">เบี้ยเลี้ยง</th><th className="num">รวม</th><th>สถานะ</th><th /></tr></thead>
              <tbody>
                {data?.data.map((w) => (
                  <tr key={w.id}>
                    <td className="sm nowrap">{fmtDate(w.date + 'T12:00:00+07:00')}</td>
                    <td><b className="sm">{w.driver}</b>{w.plate_no && <div className="xs mut">{w.plate_no} · {w.vehicle}</div>}</td>
                    <td className="sm nowrap">{fmtTime(w.clock_in)} – {w.clock_out ? fmtTime(w.clock_out) : '…'}</td>
                    <td className="num">{hm(w.worked_minutes)}</td>
                    <td className="num red">{hm(w.ot_minutes)}</td>
                    <td className="num">{baht(w.ot_amount)}</td>
                    <td className="num">{baht(w.allowance)}</td>
                    <td className="num b">{baht(w.ot_amount + w.allowance)}</td>
                    <td><Badge tone={TONE[w.status]}>{LABEL[w.status] ?? w.status}</Badge>{w.reviewed_by && <div className="xs mut">{w.reviewed_by}</div>}{w.reject_reason && <div className="xs red">{w.reject_reason}</div>}</td>
                    <td className="right nowrap">
                      {w.editable && <><button className="btn sm ghost" onClick={() => setEditing(w)} title="แก้เวลา" aria-label={`แก้เวลาทำงาน ${w.driver}`}><IEdit size={14} /></button>{' '}</>}
                      {w.status === 'pending' && (
                        <>
                          <button className="btn sm" disabled={busy} onClick={() => review(w, 'approved')}><ICheck size={14} /> อนุมัติ</button>{' '}
                          <button className="btn sm danger" disabled={busy} onClick={() => setRejecting(w)} title="ไม่อนุมัติ" aria-label={`ไม่อนุมัติ ${w.driver}`}><IX size={14} /></button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data && !data.data.length && <Empty>{status === 'pending' ? 'ไม่มีรายการรออนุมัติ' : 'ไม่มีรายการ'}</Empty>}
          </div>
          {data && <Pager page={data.meta.page} last={data.meta.last_page} total={data.meta.total} onPage={setPage} />}
        </>
      )}
      {editing && <HoursModal row={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
      {rejecting && <ReasonModal title={`ไม่อนุมัติ OT ${rejecting.driver}`} onClose={() => setRejecting(null)} onSubmit={(r) => review(rejecting, 'rejected', r)} />}
    </>
  );
}

function DriverExpenses() {
  const [status, setStatus] = useState('pending');
  const [page, setPage] = useState(1);
  const [view, setView] = useState<Expense | null>(null);
  const [rejecting, setRejecting] = useState<Expense | null>(null);
  const { data, error, loading, reload } = useLoad((s) => api.get<Paged<Expense>>(`/expenses${qs({ from_driver: true, status, page })}`, s), [status, page]);
  const { busy, run } = useAction();
  const review = (e: Expense, decision: 'approved' | 'rejected', reason?: string) =>
    run(async () => { await api.post(`/expenses/${e.id}/review`, { decision, reason }); setRejecting(null); setView(null); reload(); }, decision === 'approved' ? 'อนุมัติแล้ว · เข้ารายงานการเงิน' : 'ไม่อนุมัติแล้ว').catch(() => {});

  return (
    <>
      <div className="card-b row wrap">
        <div className="seg">
          {['pending', 'approved', 'rejected', ''].map((s) => (
            <button key={s} className={status === s ? 'on' : ''} onClick={() => { setStatus(s); setPage(1); }}>{s ? LABEL[s] : 'ทั้งหมด'}{s === 'pending' && data?.meta.pending ? ` (${data.meta.pending})` : ''}</button>
          ))}
        </div>
      </div>
      {error ? <div className="card-b"><ErrorBox message={error} onRetry={reload} /></div> : loading && !data ? <Loading /> : (
        <>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>วันที่</th><th>คนขับ</th><th>รายการ</th><th>งาน</th><th>ใบเสร็จ</th><th className="num">จำนวน</th><th>สถานะ</th><th /></tr></thead>
              <tbody>
                {data?.data.map((e) => (
                  <tr key={e.id}>
                    <td className="sm nowrap">{fmtDate(e.spent_on + 'T12:00:00+07:00')} <span className="mut">{fmtTime(e.created_at)}</span></td>
                    <td className="sm">{e.driver}</td>
                    <td className="sm">{e.description}{e.odometer ? <div className="xs mut">เลขไมล์ {e.odometer.toLocaleString('th-TH')}</div> : null}</td>
                    <td className="sm">{e.booking_code ?? '–'}</td>
                    <td>{e.has_receipt ? <button className="btn sm ghost" onClick={() => setView(e)}>ดูใบเสร็จ</button> : <span className="xs mut">ไม่มี</span>}</td>
                    <td className="num b">{baht(e.amount)}</td>
                    <td><Badge tone={TONE[e.status]}>{LABEL[e.status]}</Badge>{e.reject_reason && <div className="xs red">{e.reject_reason}</div>}</td>
                    <td className="right nowrap">
                      {e.status === 'pending' && (
                        <>
                          <button className="btn sm" disabled={busy} onClick={() => review(e, 'approved')}><ICheck size={14} /> อนุมัติ</button>{' '}
                          <button className="btn sm danger" disabled={busy} onClick={() => setRejecting(e)} title="ไม่อนุมัติ" aria-label="ไม่อนุมัติ"><IX size={14} /></button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data && !data.data.length && <Empty>{status === 'pending' ? 'ไม่มีรายการรออนุมัติ' : 'ไม่มีรายการ'}</Empty>}
          </div>
          {data && <Pager page={data.meta.page} last={data.meta.last_page} total={data.meta.total} onPage={setPage} />}
        </>
      )}
      {view && (
        <Modal title={`ใบเสร็จ · ${view.description} ${baht(view.amount)}`} onClose={() => setView(null)} footer={view.status === 'pending' ? <><button className="btn danger" onClick={() => { setRejecting(view); setView(null); }}>ไม่อนุมัติ</button><button className="btn" disabled={busy} onClick={() => review(view, 'approved')}>อนุมัติ</button></> : undefined}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${ADMIN_API}/expenses/${view.id}/receipt`} alt="ใบเสร็จ" style={{ width: '100%', borderRadius: 12 }} />
        </Modal>
      )}
      {rejecting && <ReasonModal title={`ไม่อนุมัติ ${rejecting.description}`} onClose={() => setRejecting(null)} onSubmit={(r) => review(rejecting, 'rejected', r)} />}
    </>
  );
}

function RulesForm() {
  const { data, error, loading, reload } = useLoad((s) => api.get<Rules>('/driver-rules', s), []);
  const [f, setF] = useState<Rules | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  useEffect(() => { if (data) setF(data); }, [data]);
  if (error) return <div className="card-b"><ErrorBox message={error} onRetry={reload} /></div>;
  if (loading || !f) return <Loading />;
  const num = (k: keyof Rules, label: string, hint: string) => (
    <Field label={label} hint={hint} error={errs[k]}><input className="inp num" type="number" min={0} value={f[k]} onChange={(e) => setF({ ...f, [k]: Number(e.target.value) })} /></Field>
  );
  const save = () => run(async () => { try { setF(await api.put<Rules>('/driver-rules', f)); setErrs({}); } catch (e) { setErrs(fieldErrors(e)); throw e; } }, 'บันทึกกติกาแล้ว · มีผลกับรายการใหม่').catch(() => {});
  return (
    <div className="card-b stack">
      <div className="grid3">
        {num('offer_minutes', 'เวลาให้คนขับตอบรับงาน (นาที)', 'เกินเวลา งานกลับไปรอมอบหมาย')}
        {num('regular_hours', 'เวลาทำงานปกติ (ชม./วัน)', 'เกินจากนี้คิดเป็น OT')}
        {num('ot_rate', 'ค่า OT (บาท/ชม.)', 'คิดตามนาทีจริง')}
        {num('allowance', 'เบี้ยเลี้ยงต่างจังหวัด (บาท/วัน)', 'จ่ายเมื่อเข้าเงื่อนไขด้านขวา')}
        {num('allowance_min_km', 'ระยะทางขั้นต่ำสำหรับเบี้ยเลี้ยง (กม.)', 'หรือเป็นงานเหมารายวัน')}
        {num('cash_due_days', 'กำหนดส่งเงินสด (วันทำการ)', 'นับจากวันที่เก็บเงินจากลูกค้า')}
      </div>
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" disabled={busy} onClick={save}>{busy ? <span className="spinner" /> : 'บันทึก'}</button></div>
    </div>
  );
}
