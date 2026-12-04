'use client';

import Link from 'next/link';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { api, qs } from '@/lib/admin/api';
import { ap } from '@/lib/admin/paths';
import { baht, fmtDate } from '@/lib/admin/format';
import { AGENT_TONE, COMMISSION_TONE, referralLink, type Agent, type AgentProgram, type AgentStatus, type Commission } from '@/lib/admin/agents';
import { useAuth } from '@/components/admin/auth';
import { ISearch, ISliders } from '@/components/admin/icons';
import { Badge, Empty, ErrorBox, Field, Guard, Loading, Modal, PageHeader, fieldErrors, useAction, useConfirm, useDebounced, useLoad } from '@/components/admin/ui';

type ListRes = {
  agents: Agent[];
  counts: Partial<Record<AgentStatus, number>>;
  totals: { active: number; new_this_month: number; sales_month: number; jobs_month: number; unpaid: number };
  program: AgentProgram;
};
type DetailRes = { agent: Agent; commissions: Commission[]; bookings: { code: string; customer_name: string; status_label: string; paid_amount: number; pickup_at: string }[] };

const refresh = () => window.dispatchEvent(new Event('agents:refresh'));

export default function AgentsPage() {
  return (
    <Guard perm="agents.view">
      <Agents />
    </Guard>
  );
}

function Agents() {
  const { can } = useAuth();
  const [status, setStatus] = useState<AgentStatus | ''>('');
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [selected, setSelected] = useState<number | null>(null);
  const [settings, setSettings] = useState(false);
  const { data, error, loading, reload } = useLoad((s) => api.get<ListRes>(`/agents${qs({ status, q: dq })}`, s), [status, dq]);
  const total = Object.values(data?.counts ?? {}).reduce((a, b) => a + (b ?? 0), 0);

  useEffect(() => {
    if (data && selected === null && data.agents.length) setSelected(data.agents[0].id);
  }, [data, selected]);

  return (
    <>
      <PageHeader
        title="Agents"
        sub={data ? `ผู้แนะนำลูกค้า · อัตราค่าคอมเริ่มต้น ${data.program.default_rate}% · รอ ${data.program.hold_days} วันหลังงานเสร็จก่อนอนุมัติ` : 'ผู้แนะนำลูกค้า'}
        actions={can('agents.manage') && data && <button className="btn ghost" onClick={() => setSettings(true)}><ISliders size={16} /> ตั้งค่าโปรแกรม</button>}
      />
      {data && (
        <div className="tiles">
          <div className="card tile"><span className="lbl">Agent ที่ใช้งาน</span><span className="val">{data.totals.active}</span><span className="sub">อนุมัติใหม่เดือนนี้ {data.totals.new_this_month}</span></div>
          <div className="card tile"><span className="lbl">รออนุมัติ</span><span className="val" style={{ color: data.counts.pending ? 'var(--warn)' : undefined }}>{data.counts.pending ?? 0}</span><span className="sub">สมัครผ่านเว็บ</span></div>
          <div className="card tile"><span className="lbl">ยอดชำระผ่าน Agent เดือนนี้</span><span className="val">{baht(data.totals.sales_month)}</span><span className="sub">{data.totals.jobs_month} งาน</span></div>
          <div className="card tile"><span className="lbl">ค่าคอมค้างจ่าย</span><span className="val">{baht(data.totals.unpaid)}</span><span className="sub">รอและอนุมัติแล้ว</span></div>
        </div>
      )}

      <div className="ag-split">
        <div className="card">
          <div className="card-b" style={{ paddingBottom: 0 }}>
            <div className="toolbar">
              <div className="seg">
                {([['', `ทั้งหมด ${total}`], ['pending', `รออนุมัติ ${data?.counts.pending ?? 0}`], ['active', `ใช้งาน ${data?.counts.active ?? 0}`], ['suspended', `ระงับ ${data?.counts.suspended ?? 0}`], ['rejected', 'ไม่อนุมัติ']] as const).map(([k, l]) => (
                  <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{l}</button>
                ))}
              </div>
              <div className="search">
                <ISearch size={16} />
                <input className="inp" placeholder="ค้นหาชื่อ โค้ด เบอร์" value={q} onChange={(e) => setQ(e.target.value)} aria-label="ค้นหา agent" />
              </div>
            </div>
          </div>
          {error ? (
            <div className="card-b"><ErrorBox message={error} onRetry={reload} /></div>
          ) : loading && !data ? (
            <Loading />
          ) : (
            <div className="tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Agent</th>
                    <th>โค้ด</th>
                    <th>สถานะ</th>
                    <th className="num">อัตรา</th>
                    <th className="num">งานเดือนนี้</th>
                    <th className="num">ยอดชำระ</th>
                    <th className="num">ค่าคอมสะสม</th>
                  </tr>
                </thead>
                <tbody style={{ opacity: loading ? 0.5 : 1 }}>
                  {data?.agents.map((a) => (
                    <tr key={a.id} className={`click ${selected === a.id ? 'sel' : ''}`} onClick={() => setSelected(a.id)}>
                      <td><b>{a.name}</b><div className="xs mut">{a.type_label}{a.contact_name ? ` · ${a.contact_name}` : ''}</div></td>
                      <td>{a.code ? <code className="ag-code">{a.code}</code> : <span className="xs mut">ยังไม่ออกโค้ด</span>}</td>
                      <td><Badge tone={AGENT_TONE[a.status]} dot>{a.status_label}</Badge></td>
                      <td className="num">{a.effective_rate}%{a.commission_rate === null && <div className="xs mut">ค่าเริ่มต้น</div>}</td>
                      <td className="num">{a.stats.jobs}</td>
                      <td className="num">{a.stats.sales ? baht(a.stats.sales) : '–'}</td>
                      <td className="num">{a.stats.commission ? baht(a.stats.commission) : '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {data && !data.agents.length && <Empty>{q ? 'ไม่พบ agent' : 'ยังไม่มี agent ในสถานะนี้'}</Empty>}
            </div>
          )}
        </div>

        {selected !== null && <AgentDetail key={selected} id={selected} onChanged={() => { reload(); refresh(); }} />}
      </div>

      {settings && data && <ProgramSettings program={data.program} onClose={() => setSettings(false)} onSaved={() => { setSettings(false); reload(); }} />}
    </>
  );
}

function AgentDetail({ id, onChanged }: { id: number; onChanged: () => void }) {
  const { can } = useAuth();
  const { data, error, loading, setData } = useLoad((s) => api.get<DetailRes>(`/agents/${id}`, s), [id]);
  const { busy, run } = useAction();
  const { confirm, dialog } = useConfirm();
  const [rate, setRate] = useState('');
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const a = data?.agent;
  const link = a?.code ? referralLink(a.code) : '';

  useEffect(() => {
    if (a) setRate(String(a.effective_rate));
  }, [a]);
  useEffect(() => {
    if (!link) return setQr('');
    QRCode.toDataURL(link, { margin: 1, width: 360, color: { dark: '#12131a', light: '#ffffff' } }).then(setQr).catch(() => setQr(''));
  }, [link]);

  if (error) return <div className="card card-b"><ErrorBox message={error} /></div>;
  if (loading || !a) return <div className="card"><Loading /></div>;

  const save = (body: Record<string, unknown>, ok: string) =>
    run(async () => {
      const r = await api.put<DetailRes>(`/agents/${a.id}`, body);
      setData(r);
      onChanged();
    }, ok).catch(() => {});
  const act = async (action: string, text: React.ReactNode, ok: string, danger = false) => {
    if (await confirm(text, ok, danger)) save({ action, ...(action === 'approve' ? { commission_rate: Number(rate) } : {}) }, `${ok}แล้ว`);
  };
  const copy = () => {
    navigator.clipboard?.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {});
  };
  const manage = can('agents.manage');

  return (
    <aside className="card ag-detail" aria-label={`ข้อมูล ${a.name}`}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <h3>{a.name}</h3>
          <div className="xs mut">{a.type_label}{a.code ? ` · ${a.code}` : ''} · สมัคร {fmtDate(a.created_at)}</div>
        </div>
        <Badge tone={AGENT_TONE[a.status]} dot>{a.status_label}</Badge>
      </div>

      <dl className="ag-dl">
        {a.contact_name && <><dt>ผู้ติดต่อ</dt><dd>{a.contact_name}</dd></>}
        <dt>เบอร์</dt><dd>{a.phone}</dd>
        {a.email && <><dt>อีเมล</dt><dd>{a.email}</dd></>}
        {a.line_id && <><dt>LINE</dt><dd>{a.line_id}</dd></>}
        <dt>เลขภาษี</dt><dd className="num">{a.tax_id ?? '–'}</dd>
        <dt>บัญชี</dt><dd>{a.bank_name ?? '–'} <span className="num">{a.bank_account ?? ''}</span>{a.bank_account_name && <div className="xs mut">{a.bank_account_name}</div>}</dd>
        {a.address && <><dt>ที่อยู่</dt><dd>{a.address}</dd></>}
        {a.approved_at && <><dt>อนุมัติ</dt><dd>{fmtDate(a.approved_at)}{a.approved_by ? ` · ${a.approved_by}` : ''}</dd></>}
      </dl>
      {!a.bank_account_full && <p className="xs mut" style={{ marginTop: -6 }}>เลขบัญชีเต็มเห็นเฉพาะผู้มีสิทธิ์จ่ายค่าคอม</p>}

      {a.status === 'pending' && manage && (
        <div className="ag-box">
          <h5>ตรวจก่อนอนุมัติ</h5>
          <ul className="ag-check">
            <li>เบอร์และเลขภาษีถูกต้อง</li>
            <li>ชื่อบัญชีตรงกับชื่อผู้สมัคร</li>
            <li>ยอมรับเงื่อนไขและ PDPA แล้ว</li>
          </ul>
          <label className="ag-rate">อัตราค่าคอม <input className="inp num" value={rate} onChange={(e) => setRate(e.target.value)} inputMode="decimal" aria-label="อัตราค่าคอม" /> %</label>
          <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
            <button className="btn" disabled={busy} onClick={() => act('approve', <>อนุมัติ <b>{a.name}</b> และออกโค้ด agent ที่อัตรา {rate}%?</>, 'อนุมัติ')}>อนุมัติและออกโค้ด</button>
            <button className="btn ghost" disabled={busy} onClick={() => act('reject', <>ไม่อนุมัติใบสมัครของ <b>{a.name}</b>?</>, 'ไม่อนุมัติ', true)}>ไม่อนุมัติ</button>
          </div>
        </div>
      )}

      {a.code && a.status === 'active' && (
        <div className="ag-box">
          <h5>ลิงก์แนะนำ</h5>
          <div className="ag-link">
            <input className="inp" readOnly value={link} aria-label="ลิงก์แนะนำ" onFocus={(e) => e.target.select()} />
            <button className="btn sm ghost" onClick={copy}>{copied ? 'คัดลอกแล้ว' : 'คัดลอก'}</button>
          </div>
          {qr && (
            <div className="ag-qr">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt={`QR ลิงก์แนะนำ ${a.code}`} width={96} height={96} />
              <p className="xs mut">ส่งลิงก์หรือ QR ให้ agent แชร์กับลูกค้า หรือพิมพ์ติดเคาน์เตอร์<br /><a href={qr} download={`ap756-${a.code}.png`}>ดาวน์โหลด QR (PNG)</a></p>
            </div>
          )}
        </div>
      )}

      {a.status !== 'pending' && a.status !== 'rejected' && (
        <div className="ag-box">
          <h5>อัตราค่าคอม</h5>
          {manage ? (
            <div className="row wrap" style={{ gap: 8 }}>
              <label className="ag-rate"><input className="inp num" value={rate} onChange={(e) => setRate(e.target.value)} inputMode="decimal" aria-label="อัตราค่าคอม" /> %</label>
              <button className="btn sm ghost" disabled={busy || Number(rate) === a.effective_rate || rate === ''} onClick={() => save({ commission_rate: Number(rate) }, 'บันทึกอัตราแล้ว')}>บันทึก</button>
              <span className="xs mut">{a.commission_rate === null ? 'ใช้ค่าเริ่มต้น' : 'อัตราเฉพาะ'} · มีผลกับการจองใหม่เท่านั้น</span>
            </div>
          ) : (
            <b>{a.effective_rate}%</b>
          )}
        </div>
      )}

      <div className="ag-box">
        <h5>สรุป</h5>
        <dl className="ag-dl">
          <dt>งานเดือนนี้</dt><dd>{a.stats.jobs} งาน · {baht(a.stats.sales)}</dd>
          <dt>ค่าคอมสะสม</dt><dd><b>{baht(a.stats.commission)}</b></dd>
          <dt>ค้างจ่าย</dt><dd>{baht(a.stats.unpaid)}</dd>
        </dl>
      </div>

      {data.commissions.length > 0 && (
        <div className="ag-box">
          <h5>ค่าคอมล่าสุด</h5>
          <div className="ag-mini">
            {data.commissions.slice(0, 8).map((c) => (
              <Link key={c.id} href={ap(`/orders/${c.booking?.code}`)} className="ag-mini-row">
                <span><b className="num">{c.booking?.code}</b><span className="xs mut"> · {c.booking?.customer_name}</span></span>
                <span className="num">{baht(c.amount)}</span>
                <Badge tone={COMMISSION_TONE[c.status]}>{c.status_label}</Badge>
              </Link>
            ))}
          </div>
          <Link className="xs" href={ap(`/commissions?agent=${a.id}`)}>ดูค่าคอมทั้งหมดของ agent นี้</Link>
        </div>
      )}

      {manage && (a.status === 'active' || a.status === 'suspended') && (
        <div className="row wrap" style={{ gap: 8 }}>
          {a.status === 'active' ? (
            <button className="btn ghost sm" disabled={busy} onClick={() => act('suspend', <>ระงับ <b>{a.name}</b>? โค้ดจะใช้ไม่ได้ทันที ค่าคอมที่มีอยู่แล้วยังจ่ายตามปกติ</>, 'ระงับ', true)}>ระงับ agent</button>
          ) : (
            <button className="btn sm" disabled={busy} onClick={() => act('activate', <>เปิดใช้งาน <b>{a.name}</b> อีกครั้ง?</>, 'เปิดใช้งาน')}>เปิดใช้งานอีกครั้ง</button>
          )}
        </div>
      )}
      {dialog}
    </aside>
  );
}

function ProgramSettings({ program, onClose, onSaved }: { program: AgentProgram; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ ...program });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  const save = () =>
    run(async () => {
      try {
        await api.put('/agents/program', f);
        onSaved();
      } catch (e) {
        setErrs(fieldErrors(e));
        throw e;
      }
    }, 'บันทึกการตั้งค่าแล้ว').catch(() => {});

  return (
    <Modal
      title="ตั้งค่า Agent Program"
      onClose={onClose}
      footer={<><button className="btn ghost" onClick={onClose}>ยกเลิก</button><button className="btn" disabled={busy} onClick={save}>บันทึก</button></>}
    >
      <div className="col" style={{ gap: 12 }}>
        <label className="row" style={{ justifyContent: 'flex-start', gap: 8 }}>
          <input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} /> เปิดรับสมัครและใช้โค้ด agent บนเว็บ
        </label>
        <Field label="อัตราค่าคอมเริ่มต้น (%)" error={errs.default_rate} hint="ใช้กับ agent ที่ไม่ได้ตั้งอัตราเฉพาะ มีผลกับการจองใหม่">
          <input className="inp" type="number" min={0} max={50} step="0.5" value={f.default_rate} onChange={(e) => setF({ ...f, default_rate: Number(e.target.value) })} />
        </Field>
        <Field label="รอหลังงานเสร็จก่อนอนุมัติ (วัน)" error={errs.hold_days} hint="กันกรณีลูกค้าขอคืนเงินหลังเดินทาง">
          <input className="inp" type="number" min={0} max={60} value={f.hold_days} onChange={(e) => setF({ ...f, hold_days: Number(e.target.value) })} />
        </Field>
        <Field label="เว็บจำลิงก์แนะนำไว้ (วัน)" error={errs.cookie_days}>
          <input className="inp" type="number" min={1} max={90} value={f.cookie_days} onChange={(e) => setF({ ...f, cookie_days: Number(e.target.value) })} />
        </Field>
      </div>
    </Modal>
  );
}
