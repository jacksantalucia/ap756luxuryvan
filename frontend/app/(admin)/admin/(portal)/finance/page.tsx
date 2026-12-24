'use client';

import { useState } from 'react';
import { api, exportUrl, qs } from '@/lib/admin/api';
import { addDays, baht, fmtDate, ymd } from '@/lib/admin/format';
import type { Expense, Paged } from '@/lib/admin/types';
import { useAuth } from '@/components/admin/auth';
import { BarList, ColumnChart, Donut, LineChart } from '@/components/admin/Charts';
import { IDownload, IEdit, IInfo, IPlus } from '@/components/admin/icons';
import { Badge, Empty, ErrorBox, Field, fieldErrors, Guard, Loading, Modal, PageHeader, Pager, useAction, useConfirm, useLoad } from '@/components/admin/ui';

interface Summary {
  revenue: number; revenue_net: number; deposits_received: number; expenses: number; expenses_net: number; gross_profit: number;
  output_vat: number; input_vat: number; vat_payable: number; wht: number; deposits_held: number; receivables: number;
  trips_completed: number; service_value: number; payments_count: number; vat_registered: boolean; vat_rate: number;
  by_method: { label: string; amount: number }[]; by_category: { label: string; amount: number }[];
}
interface Report {
  summary: Summary;
  series: { granularity: 'day' | 'month'; points: { key: string; revenue: number; expenses: number }[] };
  revenue: { date: string; code: string; customer: string; vehicle: string; type: string; method: string; amount: number; net: number; vat: number }[];
  tax: { month: string; sales: number; output_vat: number; purchases: number; input_vat: number; vat_payable: number; wht: number }[];
  deposits: { code: string; customer: string; pickup_at: string; vehicle: string; status: string; total: number; paid: number; outstanding: number }[];
}

const TABS = [
  { key: 'revenue', label: 'รายได้' },
  { key: 'expenses', label: 'ค่าใช้จ่าย' },
  { key: 'tax', label: 'ภาษี' },
  { key: 'deposits', label: 'มัดจำคงค้าง' },
] as const;

function presets() {
  const now = new Date();
  const [y, m] = ymd(now).split('-').map(Number);
  const first = (yy: number, mm: number) => `${yy}-${String(mm).padStart(2, '0')}-01`;
  const lastOf = (yy: number, mm: number) => ymd(addDays(new Date(`${first(mm === 12 ? yy + 1 : yy, mm === 12 ? 1 : mm + 1)}T12:00:00+07:00`), -1));
  const q = Math.floor((m - 1) / 3);
  const pm = m === 1 ? 12 : m - 1;
  const py = m === 1 ? y - 1 : y;
  return [
    { key: 'month', label: 'เดือนนี้', from: first(y, m), to: ymd(now) },
    { key: 'last', label: 'เดือนก่อน', from: first(py, pm), to: lastOf(py, pm) },
    { key: 'quarter', label: 'ไตรมาสนี้', from: first(y, q * 3 + 1), to: ymd(now) },
    { key: 'year', label: 'ปีนี้', from: `${y}-01-01`, to: ymd(now) },
    { key: '90', label: '90 วัน', from: ymd(addDays(now, -89)), to: ymd(now) },
  ];
}

export default function FinancePage() {
  return (
    <Guard perm="finance.view">
      <Finance />
    </Guard>
  );
}

function Finance() {
  const { can } = useAuth();
  const ps = presets();
  const [range, setRange] = useState({ key: 'month', from: ps[0].from, to: ps[0].to });
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('revenue');
  const { data, error, loading, reload } = useLoad((s) => api.get<Report>(`/finance/summary${qs({ from: range.from, to: range.to })}`, s), [range.from, range.to]);
  const s = data?.summary;

  const Export = ({ type, label }: { type: string; label?: string }) =>
    can('finance.export') ? (
      <div className="row" style={{ gap: 6 }}>
        {label && <span className="xs mut hide-sm">{label}</span>}
        {(['xlsx', 'csv', 'pdf'] as const).map((f) => (
          <a key={f} className="btn sm ghost" href={exportUrl({ type, format: f, from: range.from, to: range.to })} download>
            <IDownload size={14} /> {f === 'xlsx' ? 'Excel' : f.toUpperCase()}
          </a>
        ))}
      </div>
    ) : null;

  return (
    <>
      <PageHeader title="การเงิน / บัญชี" sub="รายได้ ค่าใช้จ่าย ภาษี และเงินมัดจำ · ส่งออก Excel / CSV / PDF" actions={<Export type="summary" label="สรุปการเงิน" />} />

      <div className="toolbar">
        <div className="seg" role="radiogroup" aria-label="ช่วงเวลา">
          {ps.map((p) => (
            <button key={p.key} className={range.key === p.key ? 'on' : ''} onClick={() => setRange({ key: p.key, from: p.from, to: p.to })}>{p.label}</button>
          ))}
        </div>
        <input className="inp" type="date" style={{ width: 'auto' }} value={range.from} max={range.to} onChange={(e) => setRange({ key: 'custom', from: e.target.value, to: range.to })} aria-label="ตั้งแต่วันที่" />
        <span className="mut">ถึง</span>
        <input className="inp" type="date" style={{ width: 'auto' }} value={range.to} min={range.from} onChange={(e) => setRange({ key: 'custom', from: range.from, to: e.target.value })} aria-label="ถึงวันที่" />
      </div>

      {error ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : !data || !s ? (
        <Loading />
      ) : (
        <div style={{ opacity: loading ? 0.6 : 1 }}>
          <div className="tiles">
            <div className="card tile hero money-in">
              <span className="lbl">รายรับ (รวม VAT)</span>
              <span className="val">{baht(s.revenue)}</span>
              <span className="sub">{s.payments_count} รายการ · มัดจำ {baht(s.deposits_received)}</span>
            </div>
            <div className="card tile">
              <span className="lbl">ค่าใช้จ่าย</span>
              <span className="val">{baht(s.expenses)}</span>
              <span className="sub">ก่อน VAT {baht(s.expenses_net)}</span>
            </div>
            <div className="card tile">
              <span className="lbl">กำไรขั้นต้น (ก่อน VAT)</span>
              <span className={`val ${s.gross_profit < 0 ? 'red' : 'money'}`}>{baht(s.gross_profit, 0)}</span>
              <span className="sub">รายรับสุทธิ {baht(s.revenue_net)}</span>
            </div>
            <div className="card tile">
              <span className="lbl">VAT ต้องนำส่ง</span>
              <span className="val">{baht(s.vat_payable)}</span>
              <span className="sub">ภาษีขาย {baht(s.output_vat)} − ภาษีซื้อ {baht(s.input_vat)}</span>
            </div>
          </div>
          <div className="tiles">
            <div className="card tile"><span className="lbl">เงินมัดจำ/รับล่วงหน้าคงค้าง</span><span className="val">{baht(s.deposits_held)}</span><span className="sub">หนี้สิน จนกว่าจะให้บริการ</span></div>
            <div className="card tile"><span className="lbl">ลูกหนี้คงค้าง</span><span className="val">{baht(s.receivables)}</span><span className="sub">งานที่ยืนยันราคาแล้ว</span></div>
            <div className="card tile"><span className="lbl">ภาษีหัก ณ ที่จ่าย</span><span className="val">{baht(s.wht)}</span><span className="sub">ต้องนำส่ง ภ.ง.ด.3/53</span></div>
            <div className="card tile"><span className="lbl">งานที่ให้บริการเสร็จ</span><span className="val">{s.trips_completed}</span><span className="sub">มูลค่า {baht(s.service_value)}</span></div>
          </div>

          <div className="grid-dash">
            <section className="card">
              <div className="card-h">
                <h2>รายรับเทียบค่าใช้จ่าย ({data.series.granularity === 'day' ? 'รายวัน' : 'รายเดือน'})</h2>
              </div>
              <div className="card-b">
                <ColumnChart
                  title="รายรับเทียบค่าใช้จ่าย"
                  data={data.series.points as unknown as Record<string, number | string>[]}
                  labelKey="key"
                  series={[
                    { key: 'revenue', label: 'รายรับ', color: 'var(--rev)' },
                    { key: 'expenses', label: 'ค่าใช้จ่าย', color: 'var(--exp)' },
                  ]}
                  formatLabel={(k) => (k.length === 7 ? new Date(k + '-15T12:00:00+07:00').toLocaleDateString('th-TH', { month: 'short', year: '2-digit' }) : fmtDate(k + 'T12:00:00+07:00', { year: undefined }))}
                  formatTip={(k) => (k.length === 7 ? new Date(k + '-15T12:00:00+07:00').toLocaleDateString('th-TH', { month: 'long', year: 'numeric' }) : fmtDate(k + 'T12:00:00+07:00', { weekday: 'short' }))}
                />
              </div>
            </section>
            <section className="card">
              <div className="card-h"><h2>ค่าใช้จ่ายตามหมวด</h2></div>
              <div className="card-b">
                {s.by_category.length ? <BarList tone="cost" rows={s.by_category.map((c) => ({ label: c.label, value: c.amount }))} format={(n) => baht(n)} /> : <Empty>ไม่มีค่าใช้จ่าย</Empty>}
              </div>
            </section>
          </div>

          <div className="grid-dash">
            <section className="card">
              <div className="card-h">
                <h2>กำไร (รายรับ − ค่าใช้จ่าย)<span className="sub">{data.series.granularity === 'day' ? 'รายวัน' : 'รายเดือน'} · ต่ำกว่าเส้น 0 คือขาดทุน</span></h2>
              </div>
              <div className="card-b">
                <LineChart
                  title="กำไรในช่วงเวลา"
                  data={data.series.points.map((p) => ({ key: p.key, profit: p.revenue - p.expenses }))}
                  labelKey="key"
                  height={200}
                  series={[{ key: 'profit', label: 'กำไร', color: 'var(--rev)' }]}
                  formatLabel={(k) => (k.length === 7 ? new Date(k + '-15T12:00:00+07:00').toLocaleDateString('th-TH', { month: 'short', year: '2-digit' }) : fmtDate(k + 'T12:00:00+07:00', { year: undefined }))}
                  formatTip={(k) => (k.length === 7 ? new Date(k + '-15T12:00:00+07:00').toLocaleDateString('th-TH', { month: 'long', year: 'numeric' }) : fmtDate(k + 'T12:00:00+07:00', { weekday: 'short' }))}
                />
              </div>
            </section>
            <section className="card">
              <div className="card-h"><h2>รายรับตามช่องทางชำระ</h2></div>
              <div className="card-b">
                {s.by_method.length ? (
                  <Donut
                    title="รายรับตามช่องทางชำระเงิน"
                    centerLabel="รายรับรวม"
                    format={(n) => (n >= 10000 ? `฿${(n / 1000).toFixed(1)}K` : baht(n))}
                    rows={s.by_method.map((c, i) => ({ key: c.label, label: c.label, value: c.amount, color: ['#e11d48', '#3d7bc4', '#e3a237', '#8b5cf6'][i] ?? '#8a8a93' }))}
                  />
                ) : <Empty>ไม่มีรายรับในช่วงนี้</Empty>}
              </div>
            </section>
          </div>

          <section className="card">
            <div className="tabs" style={{ padding: '0 10px' }} role="tablist">
              {TABS.map((t) => (
                <button key={t.key} role="tab" aria-selected={tab === t.key} className={`tab ${tab === t.key ? 'on' : ''}`} onClick={() => setTab(t.key)}>{t.label}</button>
              ))}
            </div>
            {tab === 'revenue' && (
              <>
                <div className="card-b row between wrap"><span className="sm mut">เงินที่ได้รับในช่วงเวลา (ตามวันที่รับเงิน) · ราคารวม VAT {s.vat_rate}%</span><Export type="revenue" /></div>
                <div className="tbl-wrap">
                  <table className="tbl">
                    <thead><tr><th>วันที่รับเงิน</th><th>เลขที่จอง</th><th>ลูกค้า</th><th>ประเภท</th><th>ช่องทาง</th><th className="num">ก่อน VAT</th><th className="num">VAT</th><th className="num">ยอดรับ</th></tr></thead>
                    <tbody>
                      {data.revenue.map((r, i) => (
                        <tr key={i}><td className="sm nowrap">{r.date}</td><td className="b red">{r.code}</td><td className="sm">{r.customer}</td><td className="sm">{r.type}</td><td className="sm">{r.method}</td><td className="num">{baht(r.net, 2)}</td><td className="num">{baht(r.vat, 2)}</td><td className="num b money">{baht(r.amount)}</td></tr>
                      ))}
                    </tbody>
                    {data.revenue.length > 0 && <tfoot><tr><td colSpan={5}>รวม {data.revenue.length} รายการ</td><td className="num">{baht(s.revenue_net, 2)}</td><td className="num">{baht(s.output_vat, 2)}</td><td className="num money">{baht(s.revenue)}</td></tr></tfoot>}
                  </table>
                  {!data.revenue.length && <Empty>ไม่มีรายรับในช่วงนี้</Empty>}
                </div>
              </>
            )}
            {tab === 'expenses' && <Expenses range={range} onChanged={reload} exportBtn={<Export type="expenses" />} />}
            {tab === 'tax' && (
              <>
                <div className="card-b row between wrap">
                  <span className="sm mut row" style={{ gap: 6 }}><IInfo size={14} /> สรุป ภ.พ.30 รายเดือน (ภาษีขาย − ภาษีซื้อ) และภาษีหัก ณ ที่จ่ายที่ต้องนำส่ง</span>
                  <Export type="tax" />
                </div>
                <div className="tbl-wrap">
                  <table className="tbl">
                    <thead><tr><th>เดือน</th><th className="num">ยอดขาย</th><th className="num">ภาษีขาย</th><th className="num">ยอดซื้อ</th><th className="num">ภาษีซื้อ</th><th className="num">VAT ต้องชำระ</th><th className="num">หัก ณ ที่จ่าย</th></tr></thead>
                    <tbody>
                      {data.tax.map((t) => (
                        <tr key={t.month}>
                          <td>{new Date(t.month + '-15T12:00:00+07:00').toLocaleDateString('th-TH', { month: 'long', year: 'numeric' })}</td>
                          <td className="num">{baht(t.sales)}</td><td className="num">{baht(t.output_vat, 2)}</td><td className="num">{baht(t.purchases)}</td><td className="num">{baht(t.input_vat, 2)}</td>
                          <td className={`num b ${t.vat_payable < 0 ? 'good' : ''}`}>{baht(t.vat_payable, 2)}</td><td className="num">{baht(t.wht)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!s.vat_registered && <div className="card-b"><div className="alert info">ตั้งค่าบริษัทเป็น “ไม่ได้จดทะเบียน VAT” — ระบบจึงไม่คำนวณภาษีขาย (แก้ได้ที่ CMS → ข้อมูลบริษัท)</div></div>}
              </>
            )}
            {tab === 'deposits' && (
              <>
                <div className="card-b row between wrap"><span className="sm mut">เงินที่ลูกค้าชำระแล้วสำหรับงานที่ยังไม่ให้บริการ (บันทึกเป็นเงินรับล่วงหน้า)</span><Export type="deposits" /></div>
                <div className="tbl-wrap">
                  <table className="tbl">
                    <thead><tr><th>เลขที่จอง</th><th>ลูกค้า</th><th>วันเดินทาง</th><th>สถานะ</th><th className="num">ราคางาน</th><th className="num">รับแล้ว</th><th className="num">คงค้าง</th></tr></thead>
                    <tbody>
                      {data.deposits.map((d) => (
                        <tr key={d.code}><td className="b red">{d.code}</td><td className="sm">{d.customer}</td><td className="sm nowrap">{d.pickup_at}</td><td><Badge>{d.status}</Badge></td><td className="num">{baht(d.total)}</td><td className="num b money">{baht(d.paid)}</td><td className="num">{baht(d.outstanding)}</td></tr>
                      ))}
                    </tbody>
                    {data.deposits.length > 0 && <tfoot><tr><td colSpan={4}>รวม {data.deposits.length} งาน</td><td className="num">{baht(data.deposits.reduce((a, d) => a + d.total, 0))}</td><td className="num">{baht(s.deposits_held)}</td><td className="num">{baht(data.deposits.reduce((a, d) => a + d.outstanding, 0))}</td></tr></tfoot>}
                  </table>
                  {!data.deposits.length && <Empty>ไม่มีเงินมัดจำคงค้าง</Empty>}
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}

function Expenses({ range, onChanged, exportBtn }: { range: { from: string; to: string }; onChanged: () => void; exportBtn: React.ReactNode }) {
  const { can } = useAuth();
  const [page, setPage] = useState(1);
  const [cat, setCat] = useState('');
  const [edit, setEdit] = useState<Expense | 'new' | null>(null);
  const { data, error, loading, reload } = useLoad(
    (sig) => api.get<Paged<Expense> & { categories: { key: string; label: string }[] }>(`/expenses${qs({ from: range.from, to: range.to, category: cat, page })}`, sig),
    [range.from, range.to, cat, page],
  );

  return (
    <>
      <div className="card-b row between wrap">
        <div className="row wrap">
          <select className="inp" style={{ width: 'auto' }} value={cat} onChange={(e) => { setCat(e.target.value); setPage(1); }} aria-label="หมวด">
            <option value="">ทุกหมวด</option>
            {data?.categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
          {data && <span className="sm mut">รวม (อนุมัติแล้ว) {baht(data.meta.sum ?? 0)}{data.meta.pending ? <> · <Badge tone="warn">รออนุมัติ {data.meta.pending}</Badge></> : null}</span>}
        </div>
        <div className="row wrap">
          {exportBtn}
          {can('finance.manage') && <button className="btn sm" onClick={() => setEdit('new')}><IPlus size={14} /> บันทึกค่าใช้จ่าย</button>}
        </div>
      </div>
      {error ? (
        <div className="card-b"><ErrorBox message={error} onRetry={reload} /></div>
      ) : loading && !data ? (
        <Loading />
      ) : (
        <>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>วันที่</th><th>หมวด</th><th>รายการ</th><th>ผู้ขาย / ใบเสร็จ</th><th>อ้างอิง</th><th className="num">VAT</th><th className="num">หัก ณ ที่จ่าย</th><th className="num">ยอดรวม</th><th /></tr></thead>
              <tbody>
                {data?.data.map((e) => (
                  <tr key={e.id}>
                    <td className="sm nowrap">{fmtDate(e.spent_on + 'T12:00:00+07:00')}</td>
                    <td><Badge>{e.category_label}</Badge></td>
                    <td className="sm">{e.description}{e.status !== 'approved' && <> <Badge tone={e.status === 'pending' ? 'warn' : 'red'}>{e.status === 'pending' ? 'รออนุมัติ' : 'ไม่อนุมัติ'}</Badge></>}{e.from_driver && <div className="xs mut">ส่งจาก Driver Portal</div>}</td>
                    <td className="sm">{e.vendor ?? '–'}<div className="xs mut">{e.receipt_no}</div></td>
                    <td className="xs ink2">{e.booking_code ?? e.driver ?? e.vehicle ?? '–'}</td>
                    <td className="num">{e.vat_amount ? baht(e.vat_amount) : '–'}</td>
                    <td className="num">{e.withholding_tax ? baht(e.withholding_tax) : '–'}</td>
                    <td className="num b">{baht(e.amount)}</td>
                    <td className="right">{can('finance.manage') && <button className="ibtn" onClick={() => setEdit(e)} aria-label="แก้ไข"><IEdit size={15} /></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data && !data.data.length && <Empty>ไม่มีค่าใช้จ่ายในช่วงนี้</Empty>}
          </div>
          {data && <Pager page={data.meta.page} last={data.meta.last_page} total={data.meta.total} onPage={setPage} />}
        </>
      )}
      {edit && data && (
        <ExpenseForm
          expense={edit === 'new' ? null : edit}
          categories={data.categories}
          onClose={() => setEdit(null)}
          onSaved={() => { setEdit(null); reload(); onChanged(); }}
        />
      )}
    </>
  );
}

function ExpenseForm({ expense, categories, onClose, onSaved }: { expense: Expense | null; categories: { key: string; label: string }[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    spent_on: expense?.spent_on ?? ymd(new Date()),
    category: expense?.category ?? 'fuel',
    description: expense?.description ?? '',
    amount: String(expense?.amount ?? ''),
    vat_amount: String(expense?.vat_amount ?? ''),
    withholding_tax: String(expense?.withholding_tax ?? ''),
    vendor: expense?.vendor ?? '',
    receipt_no: expense?.receipt_no ?? '',
    booking_code: expense?.booking_code ?? '',
  });
  const [hasVat, setHasVat] = useState(Boolean(expense?.vat_amount));
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  const { confirm, dialog } = useConfirm();
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const amount = Number(f.amount) || 0;
  const vat = hasVat ? (f.vat_amount === '' ? Math.round((amount * 7) / 107) : Number(f.vat_amount)) : 0;

  const save = () =>
    run(async () => {
      const body = {
        ...f,
        amount,
        vat_amount: vat,
        withholding_tax: Number(f.withholding_tax) || 0,
        vendor: f.vendor || null,
        receipt_no: f.receipt_no || null,
        booking_code: f.booking_code.trim().toUpperCase() || null,
      };
      try {
        expense ? await api.put(`/expenses/${expense.id}`, body) : await api.post('/expenses', body);
        onSaved();
      } catch (e) {
        setErrs(fieldErrors(e));
        throw e;
      }
    }, 'บันทึกค่าใช้จ่ายแล้ว').catch(() => {});

  const remove = async () => {
    if (!expense || !(await confirm(`ลบรายการ “${expense.description}” ${baht(expense.amount)}?`, 'ลบ', true))) return;
    run(async () => { await api.del(`/expenses/${expense.id}`); onSaved(); }, 'ลบรายการแล้ว').catch(() => {});
  };

  return (
    <Modal
      title={expense ? 'แก้ไขค่าใช้จ่าย' : 'บันทึกค่าใช้จ่าย'}
      onClose={onClose}
      footer={
        <>
          {expense && <button className="btn danger" style={{ marginRight: 'auto' }} onClick={remove}>ลบ</button>}
          <button className="btn ghost" onClick={onClose}>ยกเลิก</button>
          <button className="btn" disabled={busy || !f.description || amount <= 0} onClick={save}>{busy ? <span className="spinner" /> : 'บันทึก'}</button>
        </>
      }
    >
      <div className="grid2">
        <Field label="วันที่ *" error={errs.spent_on}><input className="inp" type="date" value={f.spent_on} max={ymd(new Date())} onChange={(e) => set('spent_on', e.target.value)} /></Field>
        <Field label="หมวด *">
          <select className="inp" value={f.category} onChange={(e) => set('category', e.target.value)}>
            {categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        </Field>
        <Field label="รายการ *" error={errs.description} className="span2"><input className="inp" value={f.description} onChange={(e) => set('description', e.target.value)} placeholder="เช่น เติมน้ำมัน ฮว 7561" /></Field>
        <Field label="ยอดรวม (บาท) *" error={errs.amount}><input className="inp num" type="number" min={1} value={f.amount} onChange={(e) => set('amount', e.target.value)} /></Field>
        <Field label="ภาษีหัก ณ ที่จ่าย" error={errs.withholding_tax} hint="เช่น ค่าเช่า 5%, ค่าบริการ 3%"><input className="inp num" type="number" min={0} value={f.withholding_tax} onChange={(e) => set('withholding_tax', e.target.value)} /></Field>
        <div className="fld span2">
          <label className="check"><input type="checkbox" checked={hasVat} onChange={(e) => { setHasVat(e.target.checked); if (e.target.checked && !Number(f.vat_amount)) set('vat_amount', ''); }} /> มีใบกำกับภาษี (VAT 7% รวมในยอด)</label>
          {hasVat && (
            <div className="row" style={{ marginTop: 6 }}>
              <input className="inp num" style={{ maxWidth: 160 }} type="number" min={0} value={f.vat_amount} placeholder={String(Math.round((amount * 7) / 107))} onChange={(e) => set('vat_amount', e.target.value)} aria-label="ยอด VAT" />
              <span className="xs mut">VAT ที่จะบันทึก {baht(vat)} (เว้นว่าง = คำนวณ 7/107 อัตโนมัติ)</span>
            </div>
          )}
          {errs.vat_amount && <span className="msg">{errs.vat_amount}</span>}
        </div>
        <Field label="ผู้ขาย"><input className="inp" value={f.vendor} onChange={(e) => set('vendor', e.target.value)} /></Field>
        <Field label="เลขที่ใบเสร็จ"><input className="inp" value={f.receipt_no} onChange={(e) => set('receipt_no', e.target.value)} /></Field>
        <Field label="อ้างอิงเลขที่จอง (ถ้ามี)" error={errs.booking_code} className="span2"><input className="inp" value={f.booking_code} onChange={(e) => set('booking_code', e.target.value)} placeholder="APWBXXXXXX" /></Field>
      </div>
      {dialog}
    </Modal>
  );
}
