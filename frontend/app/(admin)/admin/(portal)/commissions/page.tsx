'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState } from 'react';
import { api, qs } from '@/lib/admin/api';
import { ADMIN_API, ap } from '@/lib/admin/paths';
import { baht, fmtDate } from '@/lib/admin/format';
import { COMMISSION_TONE, periodLabel, type Commission, type CommissionStatus, type Payout } from '@/lib/admin/agents';
import { useAuth } from '@/components/admin/auth';
import { IDownload } from '@/components/admin/icons';
import { Badge, Empty, ErrorBox, Field, Guard, Loading, Modal, PageHeader, useAction, useConfirm, useLoad } from '@/components/admin/ui';

type ListRes = { commissions: Commission[]; counts: Record<Exclude<CommissionStatus, never>, number>; hold_days: number };
type PayoutRes = { payouts: Payout[]; unassigned: { count: number; amount: number }; wht_rate: number };

const TABS: [CommissionStatus, string, string][] = [
  ['pending', 'รอ', 'ลูกค้าจ่ายแล้ว งานยังไม่จบ หรือยังไม่ครบวันรอ'],
  ['ready', 'พร้อมอนุมัติ', 'งานเสร็จและครบวันรอแล้ว'],
  ['approved', 'อนุมัติแล้ว', 'รอเข้ารอบจ่าย'],
  ['paid', 'จ่ายแล้ว', 'โอนแล้วพร้อม 50 ทวิ'],
  ['void', 'ยกเลิก', 'ยกเลิกงาน หมดเวลาชำระ หรือนำ agent ออก'],
];

const refresh = () => window.dispatchEvent(new Event('agents:refresh'));
const thisMonth = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);

export default function CommissionsPage() {
  return (
    <Guard perm="agents.view">
      <Suspense fallback={<Loading />}>
        <Commissions />
      </Suspense>
    </Guard>
  );
}

function Commissions() {
  const { can } = useAuth();
  const params = useSearchParams();
  const agentId = params.get('agent') ?? '';
  const [status, setStatus] = useState<CommissionStatus>('ready');
  const { data, error, loading, reload } = useLoad((s) => api.get<ListRes>(`/commissions${qs({ status, agent_id: agentId })}`, s), [status, agentId]);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const { busy, run } = useAction();
  const { confirm, dialog } = useConfirm();
  const [voiding, setVoiding] = useState<Commission | null>(null);
  const [payoutTick, setPayoutTick] = useState(0);

  const rows = data?.commissions ?? [];
  const canApprove = can('commissions.approve') && status === 'ready';
  const sel = rows.filter((c) => picked.has(c.id));
  const selSum = sel.reduce((s, c) => s + c.amount, 0);
  const agentName = agentId && rows[0]?.agent ? rows[0].agent.name : null;

  const switchTab = (k: CommissionStatus) => {
    setStatus(k);
    setPicked(new Set());
  };
  const toggle = (id: number) => setPicked((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const approve = async () => {
    if (!(await confirm(<>อนุมัติค่าคอม <b>{sel.length}</b> รายการ รวม <b>{baht(selSum)}</b>?</>, 'อนุมัติ'))) return;
    run(async () => {
      await api.post('/commissions/approve', { ids: sel.map((c) => c.id) });
      setPicked(new Set());
      reload();
      setPayoutTick((t) => t + 1);
      refresh();
    }, 'อนุมัติแล้ว').catch(() => {});
  };

  return (
    <>
      <PageHeader
        title="ค่าคอมมิชชั่น"
        sub={`นับจากยอดที่ลูกค้าจ่ายจริง · อนุมัติได้เมื่องานเสร็จแล้ว ${data?.hold_days ?? 7} วัน · จ่ายเดือนละครั้ง หัก ณ ที่จ่าย 3%`}
        actions={<Link href={ap('/agents')} className="btn ghost">Agents</Link>}
      />
      {agentId && (
        <div className="alert info" style={{ marginBottom: 12 }}>
          แสดงเฉพาะ agent {agentName ?? `#${agentId}`} · <Link href={ap('/commissions')}>ดูทั้งหมด</Link>
        </div>
      )}

      <div className="card">
        <div className="card-b" style={{ paddingBottom: 0 }}>
          <div className="toolbar">
            <div className="seg">
              {TABS.map(([k, l, hint]) => (
                <button key={k} className={status === k ? 'on' : ''} onClick={() => switchTab(k)} title={hint}>
                  {l}{data ? ` ${data.counts[k] ?? 0}` : ''}
                </button>
              ))}
            </div>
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
                <thead>
                  <tr>
                    {canApprove && (
                      <th style={{ width: 36 }}>
                        <input type="checkbox" aria-label="เลือกทั้งหมด" checked={rows.length > 0 && sel.length === rows.length} onChange={(e) => setPicked(new Set(e.target.checked ? rows.map((c) => c.id) : []))} />
                      </th>
                    )}
                    <th>การจอง</th>
                    <th>Agent</th>
                    <th>เดินทาง</th>
                    <th className="num">ลูกค้าจ่าย</th>
                    <th className="num">อัตรา</th>
                    <th className="num">ค่าคอม</th>
                    <th>สถานะ</th>
                    {can('commissions.approve') && (status === 'pending' || status === 'ready' || status === 'approved') && <th />}
                  </tr>
                </thead>
                <tbody style={{ opacity: loading ? 0.5 : 1 }}>
                  {rows.map((c) => (
                    <tr key={c.id} className={picked.has(c.id) ? 'sel' : ''}>
                      {canApprove && <td><input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} aria-label={`เลือก ${c.booking?.code}`} /></td>}
                      <td>
                        {c.booking ? <Link href={ap(`/orders/${c.booking.code}`)}><b className="num">{c.booking.code}</b></Link> : '–'}
                        <div className="xs mut">{c.booking?.customer_name}{c.booking?.vehicle ? ` · ${c.booking.vehicle}` : ''}</div>
                      </td>
                      <td>{c.agent?.name}<div className="xs mut">{c.agent?.code}</div></td>
                      <td className="sm nowrap">{fmtDate(c.booking?.pickup_at)}<div className="xs mut">{c.booking?.status_label}</div></td>
                      <td className="num">{baht(c.base_amount)}</td>
                      <td className="num">{c.rate}%</td>
                      <td className="num"><b>{c.status === 'void' ? <s>{baht(c.amount)}</s> : baht(c.amount)}</b></td>
                      <td>
                        <Badge tone={COMMISSION_TONE[c.status]} dot>{c.status_label}</Badge>
                        {c.status === 'pending' && c.eligible_at && <div className="xs mut">อนุมัติได้ {fmtDate(c.eligible_at)}</div>}
                        {c.status === 'void' && c.void_reason && <div className="xs mut">{c.void_reason}</div>}
                      </td>
                      {can('commissions.approve') && (status === 'pending' || status === 'ready' || status === 'approved') && (
                        <td>{!c.payout_id && <button className="btn sm ghost" onClick={() => setVoiding(c)}>ยกเลิก</button>}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              {data && !rows.length && <Empty>ไม่มีรายการในสถานะนี้</Empty>}
            </div>
            {canApprove && rows.length > 0 && (
              <div className="ag-sumbar">
                <span>เลือก <b>{sel.length}</b> รายการ · รวม <b className="num">{baht(selSum)}</b></span>
                <button className="btn" disabled={busy || !sel.length} onClick={approve}>อนุมัติรายการที่เลือก</button>
              </div>
            )}
          </>
        )}
      </div>

      <Payouts tick={payoutTick} onChanged={() => { reload(); refresh(); }} />

      {voiding && (
        <VoidModal
          c={voiding}
          onClose={() => setVoiding(null)}
          onDone={() => { setVoiding(null); reload(); refresh(); }}
        />
      )}
      {dialog}
    </>
  );
}

function VoidModal({ c, onClose, onDone }: { c: Commission; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const { busy, run } = useAction();
  return (
    <Modal
      title={`ยกเลิกค่าคอม ${c.booking?.code ?? ''}`}
      onClose={onClose}
      footer={<><button className="btn ghost" onClick={onClose}>ปิด</button><button className="btn bad" disabled={busy || reason.trim().length < 3} onClick={() => run(async () => { await api.post(`/commissions/${c.id}/void`, { reason }); onDone(); }, 'ยกเลิกค่าคอมแล้ว').catch(() => {})}>ยกเลิกค่าคอม</button></>}
    >
      <p className="sm" style={{ marginBottom: 10 }}>ค่าคอม {baht(c.amount)} ของ {c.agent?.name} จะไม่ถูกนับจ่าย</p>
      <Field label="เหตุผล">
        <input className="inp" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="เช่น ลูกค้าเป็นลูกค้าเดิมของบริษัท" autoFocus />
      </Field>
    </Modal>
  );
}

function Payouts({ tick, onChanged }: { tick: number; onChanged: () => void }) {
  const { can } = useAuth();
  const [period, setPeriod] = useState(thisMonth());
  const { data, error, loading, reload } = useLoad((s) => api.get<PayoutRes>(`/payouts${qs({ period })}`, s), [period, tick]);
  const { busy, run } = useAction();
  const { confirm, dialog } = useConfirm();
  const [paying, setPaying] = useState<Payout | null>(null);
  const months = useMemo(() => {
    const out: string[] = [];
    const [y, m] = thisMonth().split('-').map(Number);
    for (let i = 0; i < 12; i++) {
      const d = new Date(y, m - 1 - i, 1);
      out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    return out;
  }, []);
  const pay = can('commissions.pay');

  const create = async () => {
    if (!data) return;
    if (!(await confirm(<>สร้างรอบจ่าย {periodLabel(period)} จากค่าคอมที่อนุมัติแล้ว {data.unassigned.count} รายการ รวม <b>{baht(data.unassigned.amount)}</b>?</>, 'สร้างรอบจ่าย'))) return;
    run(async () => { await api.post('/payouts', { period }); reload(); onChanged(); }, 'สร้างรอบจ่ายแล้ว').catch(() => {});
  };

  return (
    <section style={{ marginTop: 22 }}>
      <div className="ph" style={{ marginBottom: 12 }}>
        <div>
          <h2 style={{ fontSize: 18 }}>รอบจ่ายค่าคอม</h2>
          <p>แยกต่อ agent ต่อเดือน · หัก ณ ที่จ่าย {data?.wht_rate ?? 3}% · บันทึกเป็นค่าใช้จ่ายหมวด “ค่าคอมมิชชั่น Agent” เมื่อโอนแล้ว</p>
        </div>
        <div className="row wrap">
          <select className="inp" value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="เดือน">
            {months.map((m) => <option key={m} value={m}>{periodLabel(m)}</option>)}
          </select>
          {pay && <button className="btn" disabled={busy || !data?.unassigned.count} onClick={create}>สร้างรอบจ่าย{data?.unassigned.count ? ` (${data.unassigned.count})` : ''}</button>}
        </div>
      </div>
      {error ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : loading && !data ? (
        <Loading />
      ) : !data?.payouts.length ? (
        <div className="card card-b"><Empty>{data?.unassigned.count ? `ยังไม่มีรอบจ่าย ${periodLabel(period)} · มีค่าคอมอนุมัติแล้วรอเข้ารอบ ${data.unassigned.count} รายการ (${baht(data.unassigned.amount)})` : `ยังไม่มีรอบจ่าย ${periodLabel(period)}`}</Empty></div>
      ) : (
        <div className="ag-payouts">
          {data.payouts.map((p) => (
            <article key={p.id} className="card ag-po">
              <div className="row" style={{ alignItems: 'flex-start' }}>
                <div style={{ minWidth: 0 }}>
                  <b>{p.agent?.name}</b>
                  <div className="xs mut">{p.agent?.code} · {p.agent?.type === 'company' ? 'บริษัท' : 'บุคคล'} · {p.count ?? 0} งาน</div>
                </div>
                <Badge tone={p.status === 'paid' ? 'good' : 'red'} dot>{p.status_label}</Badge>
              </div>
              <div className="ag-lines">
                <div><span>ค่าคอมรวม</span><span className="num">{baht(p.gross, 2)}</span></div>
                <div><span>หัก ณ ที่จ่าย 3%</span><span className="num">−{baht(p.withholding_tax, 2)}</span></div>
                <div className="tot"><span>โอนสุทธิ</span><span className="num">{baht(p.net, 2)}</span></div>
              </div>
              <div className="xs mut">
                {p.agent?.bank_name} {p.agent?.bank_account} {p.agent?.bank_account_name ? `· ${p.agent.bank_account_name}` : ''}
                {p.status === 'paid' && <div>โอน {fmtDate(p.paid_at)} · อ้างอิง {p.transfer_ref}</div>}
              </div>
              {pay && (
                <div className="row wrap" style={{ gap: 6 }}>
                  {p.status === 'draft' && <button className="btn sm" onClick={() => setPaying(p)}>บันทึกว่าโอนแล้ว</button>}
                  <a className="btn sm ghost" href={`${ADMIN_API}/payouts/${p.id}/export?format=pdf`}><IDownload size={14} /> PDF</a>
                  <a className="btn sm ghost" href={`${ADMIN_API}/payouts/${p.id}/export?format=xlsx`}><IDownload size={14} /> Excel</a>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      {paying && <PaidModal p={paying} onClose={() => setPaying(null)} onDone={() => { setPaying(null); reload(); onChanged(); }} />}
      {dialog}
    </section>
  );
}

function PaidModal({ p, onClose, onDone }: { p: Payout; onClose: () => void; onDone: () => void }) {
  const [ref, setRef] = useState('');
  const { busy, run } = useAction();
  return (
    <Modal
      title={`บันทึกการโอน · ${p.agent?.name ?? ''}`}
      onClose={onClose}
      footer={<><button className="btn ghost" onClick={onClose}>ยกเลิก</button><button className="btn" disabled={busy || !ref.trim()} onClick={() => run(async () => { await api.post(`/payouts/${p.id}/paid`, { transfer_ref: ref }); onDone(); }, 'บันทึกการโอนแล้ว').catch(() => {})}>บันทึกว่าโอนแล้ว</button></>}
    >
      <div className="ag-lines" style={{ marginBottom: 12 }}>
        <div><span>โอนเข้า</span><span>{p.agent?.bank_name} <span className="num">{p.agent?.bank_account}</span></span></div>
        <div><span>ชื่อบัญชี</span><span>{p.agent?.bank_account_name ?? '–'}</span></div>
        <div className="tot"><span>ยอดโอนสุทธิ</span><span className="num">{baht(p.net, 2)}</span></div>
      </div>
      <Field label="เลขอ้างอิงการโอน" hint="ระบบจะเปลี่ยนค่าคอมในรอบนี้เป็น “จ่ายแล้ว” และบันทึกเป็นค่าใช้จ่ายพร้อมภาษีหัก ณ ที่จ่าย">
        <input className="inp" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="เช่น เลขที่รายการจากแอปธนาคาร" autoFocus />
      </Field>
    </Modal>
  );
}
