'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, qs } from '@/lib/admin/api';
import { ap } from '@/lib/admin/paths';
import { fmtDateTime } from '@/lib/admin/format';
import { CHANNEL_LABEL, DELIVERY, type AiSettings, type Channel, type ChannelInfo, type OmniMsg } from '@/lib/admin/omni';
import { useAuth } from '@/components/admin/auth';
import { IBell, IBot, IPlus, ITrash } from '@/components/admin/icons';
import { Badge, Empty, ErrorBox, Field, fieldErrors, Guard, Loading, PageHeader, Pager, useAction, useLoad, useToast } from '@/components/admin/ui';

type NotifyRow = { key: string; label: string; enabled: boolean; template: string };
type QuickReply = { label: string; text: string };
type SettingsRes = { channels: ChannelInfo[]; notify: NotifyRow[]; quick_replies: QuickReply[]; placeholders: string[] };
type LogRow = OmniMsg & { conversation_id: number; channel: Channel | null; channel_label: string | null; to: string | null };

const TABS = [
  { key: 'ai', label: 'AI Chatbot' },
  { key: 'notify', label: 'ข้อความแจ้งเตือนลูกค้า' },
  { key: 'log', label: 'ประวัติการแจ้งเตือน' },
  { key: 'quick', label: 'ข้อความตอบกลับด่วน' },
  { key: 'channels', label: 'ช่องทาง' },
  { key: 'simulate', label: 'จำลองข้อความเข้า' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

const SAMPLE: Record<string, string> = {
  name: 'สมศรี', code: 'APLN8S55LE', vehicle: 'Toyota ALPHARD 40', pickup_at: '5 ธ.ค. 09:00 น.', pickup: 'สนามบินสุวรรณภูมิ', dropoff: 'โรงแรมพัทยา',
  total: '4,100 บาท', paid: '1,230 บาท', outstanding: '2,870 บาท', driver: 'สมชาย (ชาย)', driver_phone: '089-xxx-xxxx', plate: '1กข 1234', reason: 'ลูกค้าเลื่อนเดินทาง',
  link: 'https://…/booking/APLN8S55LE',
};
const preview = (t: string) => t.replace(/\{(\w+)\}/g, (m, k) => SAMPLE[k] ?? m);

export default function OmnichannelPage() {
  const { can } = useAuth();
  const [tab, setTab] = useState<TabKey>('ai');
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab') as TabKey | null;
    if (t && TABS.some((x) => x.key === t)) setTab(t);
  }, []);
  const tabs = TABS.filter((t) => t.key !== 'simulate' || can('omni.manage'));

  return (
    <Guard perm="omni.view">
      <PageHeader
        title="Omnichannel"
        sub="AI Chatbot ตอบลูกค้า แจ้งเตือนอัตโนมัติตามสถานะการจอง และตั้งค่าช่องทางแชท · ตอนนี้ทุกช่องทางยังเป็นโหมดจำลอง (ยังไม่เชื่อม LINE OA / Facebook / WhatsApp จริง)"
        actions={<Link href={ap('/inbox')} className="btn ghost">เปิดกล่องข้อความรวม</Link>}
      />
      <div className="card">
        <div className="tabs" style={{ padding: '0 10px' }} role="tablist">
          {tabs.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} className={`tab ${tab === t.key ? 'on' : ''}`} onClick={() => setTab(t.key)}>{t.label}</button>
          ))}
        </div>
        {tab === 'ai' && <AiTab onTry={() => setTab('simulate')} />}
        {tab === 'notify' && <NotifyTab />}
        {tab === 'log' && <LogTab />}
        {tab === 'quick' && <QuickTab />}
        {tab === 'channels' && <ChannelsTab />}
        {tab === 'simulate' && <SimulateTab />}
      </div>
    </Guard>
  );
}

function useSettings() {
  return useLoad((s) => api.get<SettingsRes>('/omni/settings', s), []);
}

function NotifyTab() {
  const { can } = useAuth();
  const { data, error, loading, reload, setData } = useSettings();
  const [rows, setRows] = useState<NotifyRow[] | null>(null);
  const { busy, run } = useAction();
  useEffect(() => { if (data) setRows(data.notify); }, [data]);
  if (error) return <div className="card-b"><ErrorBox message={error} onRetry={reload} /></div>;
  if (loading || !rows || !data) return <Loading />;
  const edit = can('omni.manage');
  const set = (i: number, patch: Partial<NotifyRow>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const save = () =>
    run(async () => setData(await api.put<SettingsRes>('/omni/settings', { notify: Object.fromEntries(rows.map((r) => [r.key, { enabled: r.enabled, template: r.template }])) })), 'บันทึกข้อความแจ้งเตือนแล้ว').catch(() => {});

  return (
    <div className="card-b stack">
      <p className="sm ink2">
        ระบบส่งข้อความหาลูกค้าเองเมื่อการจองเปลี่ยนสถานะ ผ่านช่องทางที่ลูกค้าทักมาล่าสุด ถ้าลูกค้ายังไม่เคยแชท จะส่งเป็น SMS ไปที่เบอร์ในการจอง
      </p>
      <div className="row wrap xs mut" style={{ gap: 6 }}>
        ตัวแปรที่ใช้ได้:
        <span className="ph-chips">{data.placeholders.map((p) => <code key={p}>{`{${p}}`}</code>)}</span>
      </div>
      {rows.map((r, i) => (
        <div key={r.key} className="card" style={{ boxShadow: 'none' }}>
          <div className="card-b stack" style={{ gap: 8 }}>
            <div className="row">
              <IBell size={16} />
              <b className="grow">{r.label}</b>
              <label className="row sm" style={{ gap: 6, cursor: edit ? 'pointer' : 'default' }}>
                <input type="checkbox" checked={r.enabled} disabled={!edit} onChange={(e) => set(i, { enabled: e.target.checked })} /> ส่งอัตโนมัติ
              </label>
            </div>
            <textarea className="inp tpl" rows={2} value={r.template} disabled={!edit} maxLength={600} onChange={(e) => set(i, { template: e.target.value })} aria-label={`ข้อความ ${r.label}`} />
            <div className="xs mut" style={{ overflowWrap: 'anywhere' }}>ตัวอย่าง: {preview(r.template) || '—'}</div>
          </div>
        </div>
      ))}
      {edit && <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" disabled={busy} onClick={save}>{busy ? <span className="spinner" /> : 'บันทึก'}</button></div>}
    </div>
  );
}

function LogTab() {
  const [page, setPage] = useState(1);
  const [event, setEvent] = useState('');
  const { data, error, loading, reload } = useLoad((s) => api.get<{ data: LogRow[]; meta: { page: number; last_page: number; total: number }; events: Record<string, string> }>(`/omni/notifications${qs({ page, event })}`, s), [page, event]);
  return (
    <>
      <div className="card-b row wrap">
        <select className="inp" style={{ width: 'auto' }} value={event} onChange={(e) => { setEvent(e.target.value); setPage(1); }} aria-label="กรองเหตุการณ์">
          <option value="">ทุกเหตุการณ์</option>
          {data && Object.entries(data.events).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      {error ? <div className="card-b"><ErrorBox message={error} onRetry={reload} /></div> : loading && !data ? <Loading /> : (
        <>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>เวลา</th><th>เหตุการณ์</th><th>การจอง</th><th>ถึง</th><th>ข้อความ</th><th>สถานะ</th></tr></thead>
              <tbody>
                {data?.data.map((m) => (
                  <tr key={m.id}>
                    <td className="sm nowrap">{fmtDateTime(m.created_at)}</td>
                    <td className="sm nowrap">{m.event_label}</td>
                    <td className="sm num">{m.booking_code ? <Link className="red" href={ap(`/orders/${m.booking_code}`)}>{m.booking_code}</Link> : '–'}</td>
                    <td className="sm"><Link href={ap(`/inbox?c=${m.conversation_id}`)}>{m.to}</Link><div className="xs mut">{m.channel_label}</div></td>
                    <td className="xs" style={{ minWidth: 240, maxWidth: 420 }}>{m.body}</td>
                    <td><Badge tone={m.delivery === 'sent' ? 'good' : m.delivery === 'failed' ? 'red' : 'warn'}>{DELIVERY[m.delivery]}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data && !data.data.length && <Empty>ยังไม่มีการแจ้งเตือน ระบบจะเริ่มส่งเมื่อมีการจองใหม่หรือสถานะการจองเปลี่ยน</Empty>}
          </div>
          {data && <Pager page={data.meta.page} last={data.meta.last_page} total={data.meta.total} onPage={setPage} />}
        </>
      )}
    </>
  );
}

function QuickTab() {
  const { can } = useAuth();
  const { data, error, loading, reload, setData } = useSettings();
  const [rows, setRows] = useState<QuickReply[] | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  useEffect(() => { if (data) setRows(data.quick_replies); }, [data]);
  if (error) return <div className="card-b"><ErrorBox message={error} onRetry={reload} /></div>;
  if (loading || !rows) return <Loading />;
  const edit = can('omni.manage');
  const set = (i: number, patch: Partial<QuickReply>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const save = () =>
    run(async () => {
      try {
        setData(await api.put<SettingsRes>('/omni/settings', { quick_replies: rows }));
        setErrs({});
      } catch (e) {
        setErrs(fieldErrors(e));
        throw e;
      }
    }, 'บันทึกข้อความด่วนแล้ว').catch(() => {});
  return (
    <div className="card-b stack">
      <p className="sm ink2">ข้อความที่ทีมงานใช้บ่อย กดเลือกได้จากปุ่ม “ข้อความด่วน” ในกล่องข้อความรวม</p>
      {rows.map((r, i) => (
        <div key={i} className="row" style={{ alignItems: 'flex-start' }}>
          <Field label="ชื่อปุ่ม" error={errs[`quick_replies.${i}.label`]} className="" ><input className="inp" style={{ width: 160 }} value={r.label} disabled={!edit} maxLength={40} onChange={(e) => set(i, { label: e.target.value })} /></Field>
          <Field label="ข้อความ" error={errs[`quick_replies.${i}.text`]} className="grow"><textarea className="inp" rows={2} value={r.text} disabled={!edit} maxLength={1000} onChange={(e) => set(i, { text: e.target.value })} /></Field>
          {edit && <button className="ibtn" style={{ marginTop: 24 }} onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label={`ลบ ${r.label}`}><ITrash size={15} /></button>}
        </div>
      ))}
      {!rows.length && <Empty>ยังไม่มีข้อความด่วน</Empty>}
      {edit && (
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <button className="btn ghost sm" onClick={() => setRows([...rows, { label: '', text: '' }])} disabled={rows.length >= 30}><IPlus size={14} /> เพิ่มข้อความ</button>
          <button className="btn" disabled={busy} onClick={save}>{busy ? <span className="spinner" /> : 'บันทึก'}</button>
        </div>
      )}
    </div>
  );
}

function ChannelsTab() {
  const { can } = useAuth();
  const { data, error, loading, reload, setData } = useSettings();
  const { busy, run } = useAction();
  if (error) return <div className="card-b"><ErrorBox message={error} onRetry={reload} /></div>;
  if (loading || !data) return <Loading />;
  const toggle = (c: ChannelInfo) =>
    run(async () => setData(await api.put<SettingsRes>('/omni/settings', { channels: { [c.key]: !c.enabled } })), `${c.enabled ? 'ปิด' : 'เปิด'} ${c.label} แล้ว`).catch(() => {});
  return (
    <div className="card-b stack">
      <p className="sm ink2">
        ปิดช่องทางเพื่อหยุดส่งข้อความและแจ้งเตือนทางช่องทางนั้น การเชื่อมต่อกับแพลตฟอร์มจริง (LINE Messaging API, Meta สำหรับ Messenger / WhatsApp, WeChat, ผู้ให้บริการ SMS) ต้องให้ทีม IT ตั้งค่าคีย์บนเซิร์ฟเวอร์ภายหลัง
      </p>
      <p className="sm ink2">
        เลขจองขึ้นต้นด้วย AP ตามด้วย 2 ตัวที่บอกช่องทางที่ลูกค้าจอง ให้นำลิงก์ของแต่ละช่องทางไปใส่ในเมนู ปุ่ม หรือโพสต์ของช่องทางนั้น ถ้าลูกค้าเข้าเว็บด้วยลิงก์อื่น ระบบนับเป็นเว็บไซต์ (APWB) ส่วนลูกค้าที่มาจากลิงก์แนะนำของ Agent ได้เลข APAG เสมอ
      </p>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>ช่องทาง</th><th>การเชื่อมต่อ</th><th>ใช้งาน</th><th>เลขจอง</th><th>ลิงก์จองของช่องทางนี้</th></tr></thead>
          <tbody>
            {data.channels.map((c) => (
              <tr key={c.key}>
                <td><span className={`ch ch-${c.key}`}>{CHANNEL_LABEL[c.key]}</span></td>
                <td className="sm">{c.key === 'phone' ? <span className="mut">บันทึกการโทรในระบบ</span> : c.live ? <Badge tone="good" dot>เชื่อมต่อแล้ว</Badge> : <Badge tone="warn" dot>ยังไม่เชื่อมต่อ · โหมดจำลอง</Badge>}</td>
                <td>
                  <label className="row sm" style={{ gap: 6, cursor: can('omni.manage') ? 'pointer' : 'default' }}>
                    <input type="checkbox" checked={c.enabled} disabled={!can('omni.manage') || busy} onChange={() => toggle(c)} /> {c.enabled ? 'เปิด' : 'ปิด'}
                  </label>
                </td>
                <td className="sm nowrap"><code>{c.prefix}</code></td>
                <td className="sm">{c.booking_url ? <CopyLink url={c.booking_url} label={CHANNEL_LABEL[c.key]} /> : <span className="mut">–</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CopyLink({ url, label }: { url: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => navigator.clipboard?.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {});
  return (
    <div className="ag-link">
      <input className="inp" style={{ minWidth: 200 }} readOnly value={url} aria-label={`ลิงก์จองจาก ${label}`} onFocus={(e) => e.target.select()} />
      <button className="btn sm ghost" onClick={copy}>{copied ? 'คัดลอกแล้ว' : 'คัดลอก'}</button>
    </div>
  );
}

function SimulateTab() {
  const toast = useToast();
  const [f, setF] = useState({ channel: 'line' as Channel, name: '', phone: '', text: '' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [lastId, setLastId] = useState<number | null>(null);
  const { busy, run } = useAction();
  const submit = () =>
    run(async () => {
      try {
        const r = await api.post<{ conversation_id: number }>('/omni/simulate', f);
        setLastId(r.conversation_id);
        setErrs({});
        setF({ ...f, text: '' });
        toast('ส่งข้อความจำลองเข้ากล่องข้อความรวมแล้ว');
      } catch (e) {
        setErrs(fieldErrors(e));
        throw e;
      }
    }).catch(() => {});
  return (
    <div className="card-b stack" style={{ maxWidth: 720 }}>
      <p className="sm ink2">
        ใช้ทดสอบระหว่างที่ยังไม่ได้เชื่อมช่องทางจริง: สร้างข้อความเหมือนลูกค้าทักเข้ามา ถ้าใส่เบอร์ที่ตรงกับลูกค้าเดิม ระบบจะผูกแชทกับลูกค้าให้อัตโนมัติ
        · ถ้า AI Chatbot เปิดอยู่ บอทจะตอบข้อความนี้ทันที กด "เปิดแชทนี้" เพื่อดูคำตอบ (ใช้ชื่อเดิมเพื่อคุยต่อในแชทเดิม)
      </p>
      <div className="grid3">
        <Field label="ช่องทาง">
          <select className="inp" value={f.channel} onChange={(e) => setF({ ...f, channel: e.target.value as Channel })}>
            {(['line', 'facebook', 'whatsapp', 'wechat', 'sms'] as Channel[]).map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>)}
          </select>
        </Field>
        <Field label="ชื่อที่แสดงในแชท" error={errs.name}><input className="inp" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={120} placeholder="เช่น Somsri 🌸" /></Field>
        <Field label="เบอร์โทร (ถ้ามี)" error={errs.phone}><input className="inp num" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} inputMode="tel" maxLength={20} /></Field>
      </div>
      <Field label="ข้อความจากลูกค้า" error={errs.text}><textarea className="inp" rows={3} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} maxLength={2000} placeholder="สนใจเช่ารถตู้ไปสนามบินวันเสาร์นี้ค่ะ" /></Field>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        {lastId && <Link href={ap(`/inbox?c=${lastId}`)} className="btn ghost">เปิดแชทนี้</Link>}
        <button className="btn" disabled={busy || !f.name.trim() || !f.text.trim()} onClick={submit}>{busy ? <span className="spinner" /> : 'ส่งข้อความเข้า'}</button>
      </div>
    </div>
  );
}

function AiTab({ onTry }: { onTry: () => void }) {
  const { can } = useAuth();
  const { data, error, loading, reload, setData } = useLoad((sig) => api.get<AiSettings>('/omni/ai-settings', sig), []);
  const [f, setF] = useState<{ enabled: boolean; bot_name: string; knowledge: string } | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  useEffect(() => { if (data) setF({ enabled: data.enabled, bot_name: data.bot_name, knowledge: data.knowledge }); }, [data]);
  if (error) return <div className="card-b"><ErrorBox message={error} onRetry={reload} /></div>;
  if (loading || !data || !f) return <Loading />;
  const edit = can('omni.manage');
  const save = () =>
    run(async () => {
      try {
        setData(await api.put<AiSettings>('/omni/ai-settings', f));
        setErrs({});
      } catch (e) {
        setErrs(fieldErrors(e));
        throw e;
      }
    }, 'บันทึกการตั้งค่า AI Chatbot แล้ว').catch(() => {});

  return (
    <div className="card-b stack" style={{ maxWidth: 860 }}>
      <div className="ai-status">
        <span className="tk-ico"><IBot size={20} /></span>
        <div className="grow">
          <b>{data.active ? 'บอทกำลังทำงาน' : !data.configured ? 'ยังไม่ได้ตั้งค่า API key' : 'บอทปิดอยู่'}</b>
          <div className="xs mut">
            {data.configured
              ? `ใช้โมเดล ${data.model} ผ่าน Claude API`
              : 'ทีม IT ต้องใส่ ANTHROPIC_API_KEY ในไฟล์ .env ของเซิร์ฟเวอร์ก่อน บอทจึงจะตอบได้ ระหว่างนี้กล่องข้อความและแจ้งเตือนทำงานตามปกติ'}
          </div>
        </div>
        <Badge tone={data.active ? 'good' : data.configured ? '' : 'warn'} dot>{data.active ? 'ทำงาน' : data.configured ? 'ปิด' : 'ยังไม่พร้อม'}</Badge>
      </div>

      <div className="ai-rules">
        <div>
          <b className="sm">บอทตอบเองได้</b>
          <ul className="sm ink2">
            <li>คำถามทั่วไป รุ่นรถ บริการ</li>
            <li>ราคาประเมิน (คำนวณจากระบบเท่านั้น)</li>
            <li>สร้างการจองรอชำระเงิน และส่งลิงก์ชำระเงิน</li>
            <li>ส่งลิงก์จองบนเว็บ และเช็กสถานะการจองของลูกค้าคนนั้น</li>
          </ul>
        </div>
        <div>
          <b className="sm">ส่งต่อเจ้าหน้าที่ + เปิด Ticket</b>
          <ul className="sm ink2">
            <li>ลูกค้าไม่พอใจหรือร้องเรียน</li>
            <li>ขอส่วนลด ต่อรองราคา</li>
            <li>ขอยกเลิก เลื่อน หรือคืนเงิน</li>
            <li>เรื่องที่บอทไม่แน่ใจ หรือระบบ AI ขัดข้อง</li>
          </ul>
        </div>
      </div>
      <p className="xs mut">
        เมื่อเจ้าหน้าที่ตอบแชทเอง บอทจะหยุดตอบในแชทนั้นจนกว่าจะกดเปิดอีกครั้งในกล่องข้อความ · เมื่อลูกค้าชำระเงินการจองที่บอทสร้าง ระบบเปิด Ticket "ออเดอร์ใหม่จากแชท" ให้ทีมงานยืนยันราคาและจัดคนขับ
        · ข้อความลูกค้าถูกส่งไปประมวลผลที่ Anthropic ควรระบุในนโยบายความเป็นส่วนตัว (PDPA)
      </p>

      <label className="row sm" style={{ gap: 8, cursor: edit ? 'pointer' : 'default' }}>
        <input type="checkbox" checked={f.enabled} disabled={!edit} onChange={(e) => setF({ ...f, enabled: e.target.checked })} />
        เปิดให้บอทตอบแชทลูกค้าอัตโนมัติ (ทุกช่องทาง ยกเว้นบันทึกการโทร)
      </label>
      <Field label="ชื่อบอท" error={errs.bot_name}>
        <input className="inp" value={f.bot_name} disabled={!edit} maxLength={40} onChange={(e) => setF({ ...f, bot_name: e.target.value })} style={{ maxWidth: 320 }} />
      </Field>
      <Field label="ข้อมูลที่บอทใช้ตอบ (นโยบาย คำถามที่พบบ่อย)" hint="บรรทัดละ 1 ข้อ ราคาและส่วนลดไม่ต้องใส่ บอทคำนวณราคาจากระบบเสมอ" error={errs.knowledge}>
        <textarea className="inp" rows={6} value={f.knowledge} disabled={!edit} maxLength={4000} onChange={(e) => setF({ ...f, knowledge: e.target.value })} />
      </Field>
      {edit && (
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn ghost" onClick={onTry}>ทดลองแชทกับบอท</button>
          <button className="btn" disabled={busy || !f.bot_name.trim()} onClick={save}>{busy ? <span className="spinner" /> : 'บันทึก'}</button>
        </div>
      )}
    </div>
  );
}
