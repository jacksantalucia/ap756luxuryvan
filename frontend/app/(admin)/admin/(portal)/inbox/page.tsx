'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { api, qs } from '@/lib/admin/api';
import { ap } from '@/lib/admin/paths';
import { baht, fmtDate, fmtDateTime, fmtTime, relTime, TIER } from '@/lib/admin/format';
import { CHANNEL_LABEL, CONV_STATUS, DELIVERY, type Channel, type ChannelInfo, type Conversation, type ConvBooking, type ConvStatus, type OmniMsg } from '@/lib/admin/omni';
import { useAuth } from '@/components/admin/auth';
import { IArrowL, IBell, IBot, IChat, IInfo, IPhone, IPlus, ISearch, ISend, IX } from '@/components/admin/icons';
import { Badge, ErrorBox, Field, fieldErrors, Guard, Loading, Modal, useAction, useDebounced, useToast } from '@/components/admin/ui';

type ListRes = {
  data: Conversation[];
  meta: { page: number; last_page: number; total: number };
  counts: { open: number; pending: number; closed: number; mine: number; unread: number; by_channel: Record<string, number> };
  channels: ChannelInfo[];
};
type ThreadRes = { conversation: Conversation; messages: OmniMsg[]; bookings: ConvBooking[]; live: boolean; ai_active: boolean };
type QuickReply = { label: string; text: string };

const initials = (s: string) => s.replace(/^(คุณ|นาย|นาง|นางสาว)\s*/, '').trim().slice(0, 2).toUpperCase() || '?';
const CH_MARK: Record<Channel, string> = { line: 'L', facebook: 'M', whatsapp: 'W', wechat: 'C', sms: 'S', phone: 'T' };

function ChannelTag({ ch }: { ch: Channel }) {
  return <span className={`ch ch-${ch}`}>{CHANNEL_LABEL[ch]}</span>;
}

function Avatar({ c }: { c: Conversation }) {
  return (
    <span className={`ch-av ch-${c.channel}`} aria-hidden="true">
      {initials(c.display_name)}
      <small>{CH_MARK[c.channel]}</small>
    </span>
  );
}

export default function InboxPage() {
  return (
    <Guard perm="omni.view">
      <Inbox />
    </Guard>
  );
}

function Inbox() {
  const { can } = useAuth();
  const [status, setStatus] = useState<'active' | ConvStatus | 'all'>('active');
  const [channel, setChannel] = useState<Channel | ''>('');
  const [mine, setMine] = useState(false);
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [list, setList] = useState<ListRes | null>(null);
  const [listErr, setListErr] = useState<string | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [showInfo, setShowInfo] = useState(false);
  const [starting, setStarting] = useState(false);

  // Deep link: ?c=<id>
  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get('c'));
    if (id) setSel(id);
  }, []);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (sel) url.searchParams.set('c', String(sel));
    else url.searchParams.delete('c');
    window.history.replaceState(null, '', url);
  }, [sel]);

  const loadList = useCallback(
    (signal?: AbortSignal) =>
      api
        .get<ListRes>(`/omni/conversations${qs({ status, channel, mine, q: dq })}`, signal)
        .then((r) => {
          setList(r);
          setListErr(null);
        })
        .catch((e) => e?.name !== 'AbortError' && setListErr(e instanceof Error ? e.message : 'โหลดไม่สำเร็จ')),
    [status, channel, mine, dq],
  );

  useEffect(() => {
    const ac = new AbortController();
    loadList(ac.signal);
    const t = setInterval(() => document.visibilityState === 'visible' && loadList(), 10000);
    return () => {
      ac.abort();
      clearInterval(t);
    };
  }, [loadList]);

  const channelChips = useMemo(() => list?.channels.filter((c) => c.enabled) ?? [], [list]);

  return (
    <div className={`card inbox ${sel ? 'has-sel' : ''} ${showInfo ? 'show-info' : ''}`}>
      <section className="ib-list" aria-label="รายการแชท">
        <div className="ib-filters">
          <div className="row">
            <div className="search grow">
              <ISearch size={16} />
              <input className="inp" placeholder="ค้นหาชื่อ เบอร์ เลขที่จอง" value={q} onChange={(e) => setQ(e.target.value)} aria-label="ค้นหาแชท" />
            </div>
            {can('omni.reply') && (
              <button className="ibtn" onClick={() => setStarting(true)} title="เริ่มแชท SMS / บันทึกการโทร" aria-label="เริ่มแชทใหม่">
                <IPlus size={16} />
              </button>
            )}
          </div>
          <div className="seg" style={{ alignSelf: 'flex-start' }}>
            {(['active', 'pending', 'closed', 'all'] as const).map((s) => (
              <button key={s} className={status === s ? 'on' : ''} onClick={() => setStatus(s)}>
                {s === 'active' ? 'กำลังคุย' : s === 'all' ? 'ทั้งหมด' : CONV_STATUS[s]}
                {s === 'pending' && list?.counts.pending ? ` ${list.counts.pending}` : ''}
              </button>
            ))}
          </div>
          <div className="chips" role="group" aria-label="กรองตามช่องทาง">
            <button className={!channel && !mine ? 'on' : ''} onClick={() => { setChannel(''); setMine(false); }}>
              ทุกช่องทาง
            </button>
            <button className={mine ? 'on' : ''} onClick={() => setMine(!mine)}>
              ของฉัน{list?.counts.mine ? ` ${list.counts.mine}` : ''}
            </button>
            {channelChips.map((c) => (
              <button key={c.key} className={channel === c.key ? 'on' : ''} onClick={() => setChannel(channel === c.key ? '' : c.key)}>
                {c.label}
                {list?.counts.by_channel[c.key] ? ` ${list.counts.by_channel[c.key]}` : ''}
              </button>
            ))}
          </div>
        </div>
        <div className="ib-scroll">
          {listErr ? (
            <div className="card-b"><ErrorBox message={listErr} onRetry={() => loadList()} /></div>
          ) : !list ? (
            <Loading />
          ) : !list.data.length ? (
            <div className="ib-empty">
              <div>
                <IChat size={28} />
                <p className="sm" style={{ marginTop: 6 }}>{q ? 'ไม่พบแชทที่ค้นหา' : 'ยังไม่มีแชทในมุมมองนี้'}</p>
                {can('omni.manage') && !q && <Link href={ap('/omnichannel?tab=simulate')} className="btn sm ghost" style={{ marginTop: 10 }}>ลองจำลองข้อความเข้า</Link>}
              </div>
            </div>
          ) : (
            list.data.map((c) => (
              <button key={c.id} className={`ib-item ${sel === c.id ? 'on' : ''} ${c.unread ? 'unread' : ''}`} onClick={() => { setSel(c.id); setShowInfo(false); }}>
                <Avatar c={c} />
                <div style={{ minWidth: 0 }}>
                  <div className="nm"><span>{c.customer?.name ?? c.display_name}</span></div>
                  <div className="pv">{c.last_preview ?? '—'}</div>
                  <div className="row" style={{ gap: 5, marginTop: 4, flexWrap: 'wrap' }}>
                    <ChannelTag ch={c.channel} />
                    {c.booking_code && <span className="xs mut num">{c.booking_code}</span>}
                    {c.status === 'pending' && <Badge tone="warn">รอลูกค้า</Badge>}
                    {c.status === 'closed' && <Badge>ปิดแล้ว</Badge>}
                    {c.assignee && <span className="xs mut">· {c.assignee.name}</span>}
                  </div>
                </div>
                <div>
                  <div className="when">{c.last_message_at ? shortWhen(c.last_message_at) : ''}</div>
                  {c.unread > 0 && <span className="dot">{c.unread}</span>}
                </div>
              </button>
            ))
          )}
        </div>
      </section>

      {sel ? (
        <Thread key={sel} id={sel} onBack={() => setSel(null)} onChanged={() => loadList()} onInfo={() => setShowInfo(!showInfo)} showInfo={showInfo} />
      ) : (
        <section className="ib-thread">
          <div className="ib-empty">
            <div>
              <IChat size={36} />
              <h3 style={{ marginTop: 8 }}>กล่องข้อความรวม</h3>
              <p className="sm" style={{ marginTop: 4, maxWidth: 360 }}>
                แชทจาก LINE OA, Messenger, WhatsApp, WeChat และ SMS อยู่ที่นี่ที่เดียว เลือกแชททางซ้ายเพื่อเริ่มตอบ
              </p>
            </div>
          </div>
        </section>
      )}
      {!sel && <section className="ib-info" aria-hidden="true" />}

      {starting && <StartModal onClose={() => setStarting(false)} onDone={(id) => { setStarting(false); setSel(id); loadList(); }} />}
    </div>
  );
}

function shortWhen(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  return d.toDateString() === today.toDateString() ? fmtTime(iso) : fmtDate(iso, { year: undefined });
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  const t = new Date();
  const y = new Date(Date.now() - 86400000);
  if (d.toDateString() === t.toDateString()) return 'วันนี้';
  if (d.toDateString() === y.toDateString()) return 'เมื่อวาน';
  return fmtDate(iso, { weekday: 'short' });
}

function Thread({ id, onBack, onChanged, onInfo, showInfo }: { id: number; onBack: () => void; onChanged: () => void; onInfo: () => void; showInfo: boolean }) {
  const { can } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<ThreadRes | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [note, setNote] = useState(false);
  const [sending, setSending] = useState(false);
  const [menu, setMenu] = useState<'quick' | 'link' | null>(null);
  const [quick, setQuick] = useState<QuickReply[]>([]);
  const scroller = useRef<HTMLDivElement>(null);
  const lastCount = useRef(0);

  const load = useCallback(
    (signal?: AbortSignal) =>
      api
        .get<ThreadRes>(`/omni/conversations/${id}`, signal)
        .then((r) => { setData(r); setErr(null); })
        .catch((e) => e?.name !== 'AbortError' && setErr(e instanceof Error ? e.message : 'โหลดไม่สำเร็จ')),
    [id],
  );

  useEffect(() => {
    const ac = new AbortController();
    // Opening marks the chat read: refresh the list and the menu badge.
    load(ac.signal).then(() => {
      onChanged();
      window.dispatchEvent(new Event('omni:refresh'));
    });
    const t = setInterval(() => document.visibilityState === 'visible' && load(), 5000);
    return () => { ac.abort(); clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  useEffect(() => {
    if (can('omni.reply')) api.get<{ quick_replies: QuickReply[] }>('/omni/settings').then((r) => setQuick(r.quick_replies)).catch(() => {});
  }, [can]);

  // Close the quick-reply / link menu on any click outside it or on Escape.
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => !(e.target as HTMLElement).closest('.pop') && setMenu(null);
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && setMenu(null);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  // Stick to the bottom when new messages arrive.
  useEffect(() => {
    const n = data?.messages.length ?? 0;
    if (n !== lastCount.current && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
    lastCount.current = n;
  }, [data]);

  const c = data?.conversation;
  const isPhone = c?.channel === 'phone';
  const canReply = can('omni.reply');

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await api.post(`/omni/conversations/${id}/messages`, { body, note: note || isPhone });
      setText('');
      await load();
      onChanged();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'ส่งไม่สำเร็จ', true);
    } finally {
      setSending(false);
    }
  };

  const setBot = async (on: boolean) => {
    try {
      const r = await api.put<ThreadRes>(`/omni/conversations/${id}`, { bot_enabled: on });
      setData(r);
      onChanged();
      toast(on ? 'เปิดบอทตอบอัตโนมัติในแชทนี้แล้ว' : 'ปิดบอทในแชทนี้แล้ว');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ', true);
    }
  };

  const sendLink = async (type: 'booking_form' | 'payment', code?: string) => {
    setMenu(null);
    try {
      await api.post(`/omni/conversations/${id}/link`, { type, code });
      await load();
      onChanged();
      toast(type === 'payment' ? 'ส่งลิงก์ชำระเงินแล้ว' : 'ส่งลิงก์จองรถแล้ว');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'ส่งไม่สำเร็จ', true);
    }
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  if (err && !data) return <section className="ib-thread"><div className="card-b"><ErrorBox message={err} onRetry={() => load()} /></div></section>;
  if (!data || !c) return <section className="ib-thread"><Loading /></section>;

  const payable = data.bookings.filter((b) => ['pending_payment', 'deposit_paid', 'paid', 'confirmed'].includes(b.status) && b.outstanding > 0);
  let lastDay = '';

  return (
    <>
      <section className="ib-thread" aria-label={`แชทกับ ${c.display_name}`}>
        <header className="ib-head">
          <button className="ibtn ib-back" onClick={onBack} aria-label="กลับไปรายการแชท"><IArrowL size={16} /></button>
          <Avatar c={c} />
          <div className="grow">
            <h3>{c.customer?.name ?? c.display_name}</h3>
            <div className="row xs mut" style={{ gap: 6 }}>
              <ChannelTag ch={c.channel} />
              {c.phone && <span className="num">{c.phone}</span>}
              {c.customer && c.customer.name !== c.display_name && <span>· {c.display_name}</span>}
            </div>
          </div>
          {canReply && data.ai_active && !isPhone && (
            <button
              className={`bot-switch ${c.bot_enabled ? 'on' : ''}`}
              onClick={() => setBot(!c.bot_enabled)}
              aria-pressed={c.bot_enabled}
              title={c.bot_enabled ? 'บอทกำลังตอบแชทนี้ กดเพื่อปิด' : 'บอทหยุดตอบแชทนี้ กดเพื่อเปิด'}
            >
              <IBot size={14} /> <span className="hide-sm">บอท</span> {c.bot_enabled ? 'เปิด' : 'ปิด'}
            </button>
          )}
          {canReply && <StatusSelect c={c} onSaved={(r) => { setData(r); onChanged(); }} />}
          <button className="ibtn ib-info-btn" onClick={onInfo} aria-label="ข้อมูลลูกค้า" aria-expanded={showInfo}><IInfo size={16} /></button>
        </header>
        {!data.live && !isPhone && (
          <div className="ib-banner" role="note">
            <IInfo size={14} />
            <span>ยังไม่ได้เชื่อมต่อ {c.channel_label} จริง: ข้อความที่ส่งจากที่นี่จะถูกบันทึกไว้ในระบบ แต่ยังไม่ถึงลูกค้า</span>
          </div>
        )}
        {data.ai_active && !isPhone && !c.bot_enabled && c.bot_paused_reason && (
          <div className="ib-banner bot" role="status">
            <IBot size={14} />
            <span className="grow">บอทหยุดตอบแชทนี้: {c.bot_paused_reason}</span>
            {canReply && <button className="btn sm ghost" onClick={() => setBot(true)}>ให้บอทตอบต่อ</button>}
          </div>
        )}
        <div className="ib-msgs" ref={scroller}>
          {!data.messages.length && <div className="ib-day">{isPhone ? 'ยังไม่มีบันทึกการโทร' : 'ยังไม่มีข้อความ'}</div>}
          {data.messages.map((m) => {
            const day = dayLabel(m.created_at);
            const showDay = day !== lastDay;
            lastDay = day;
            return (
              <div key={m.id} style={{ display: 'contents' }}>
                {showDay && <div className="ib-day">{day}</div>}
                <div className={`bub ${m.direction} ${m.kind === 'text' ? '' : m.kind} ${m.sender === 'bot' ? 'bot' : ''}`}>
                  {m.sender === 'bot' && <span className="ai-tag"><IBot size={11} /> AI</span>}
                  {m.kind === 'notification' && (
                    <span className="xs row" style={{ gap: 4, color: 'var(--info)' }}><IBell size={12} /> แจ้งเตือนอัตโนมัติ · {m.event_label}{m.booking_code ? ` · ${m.booking_code}` : ''}</span>
                  )}
                  {m.kind === 'note' && <span className="xs" style={{ color: 'var(--warn)' }}>{isPhone ? 'บันทึกการโทร' : 'บันทึกภายใน (ลูกค้าไม่เห็น)'}</span>}
                  <div className="txt">{m.body}</div>
                  <div className="meta">
                    <span>{fmtTime(m.created_at)}</span>
                    {m.direction === 'out' && m.user && <span>· {m.user}</span>}
                    {m.direction === 'out' && m.kind !== 'note' && (
                      <span className={m.delivery === 'simulated' ? 'sim' : m.delivery === 'failed' ? 'fail' : ''}>· {DELIVERY[m.delivery]}</span>
                    )}
                    {m.error && <span className="fail">{m.error}</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {canReply && (
          <div className={`ib-compose ${note || isPhone ? 'note' : ''}`}>
            <textarea
              className="inp"
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKey}
              maxLength={2000}
              placeholder={isPhone ? 'บันทึกสิ่งที่คุยทางโทรศัพท์…' : note ? 'บันทึกภายใน ลูกค้าจะไม่เห็น…' : `ตอบทาง ${c.channel_label}… (Enter ส่ง, Shift+Enter ขึ้นบรรทัดใหม่)`}
              aria-label="ข้อความ"
            />
            <div className="ib-tools">
              {!isPhone && (
                <>
                  <div className="pop">
                    <button className="btn sm ghost" onClick={() => setMenu(menu === 'quick' ? null : 'quick')} aria-expanded={menu === 'quick'}>ข้อความด่วน</button>
                    {menu === 'quick' && (
                      <div className="pop-menu" role="menu">
                        {quick.length ? quick.map((r, i) => (
                          <button key={i} role="menuitem" onClick={() => { setText((t) => (t ? t + '\n' : '') + r.text); setMenu(null); }}>
                            <b className="sm">{r.label}</b>
                            <div className="xs mut" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.text}</div>
                          </button>
                        )) : <div className="xs mut" style={{ padding: 8 }}>ยังไม่มีข้อความด่วน เพิ่มได้ในหน้าแจ้งเตือน / ช่องทาง</div>}
                      </div>
                    )}
                  </div>
                  <div className="pop">
                    <button className="btn sm ghost" onClick={() => setMenu(menu === 'link' ? null : 'link')} aria-expanded={menu === 'link'}>ส่งลิงก์</button>
                    {menu === 'link' && (
                      <div className="pop-menu" role="menu">
                        <button role="menuitem" onClick={() => sendLink('booking_form')}>
                          <b className="sm">ลิงก์จองรถตู้</b>
                          <div className="xs mut">ลูกค้ากรอกฟอร์มจอง ระบบคำนวณราคาให้</div>
                        </button>
                        {payable.map((b) => (
                          <button key={b.code} role="menuitem" onClick={() => sendLink('payment', b.code)}>
                            <b className="sm">ลิงก์ชำระเงิน {b.code}</b>
                            <div className="xs mut">คงเหลือ {baht(b.outstanding)} · {fmtDateTime(b.pickup_at)}</div>
                          </button>
                        ))}
                        {!payable.length && <div className="xs mut" style={{ padding: 8 }}>ลิงก์ชำระเงิน: ผูกแชทกับลูกค้าที่มีการจองค้างชำระก่อน</div>}
                      </div>
                    )}
                  </div>
                  <label className="row xs" style={{ gap: 6, cursor: 'pointer' }}>
                    <input type="checkbox" checked={note} onChange={(e) => setNote(e.target.checked)} /> บันทึกภายใน
                  </label>
                </>
              )}
              <span className="grow" />
              <button className="btn sm" onClick={send} disabled={!text.trim() || sending}>
                {sending ? <span className="spinner" /> : <ISend size={14} />} {isPhone || note ? 'บันทึก' : 'ส่ง'}
              </button>
            </div>
          </div>
        )}
      </section>
      <InfoPanel data={data} onSaved={(r) => { setData(r); onChanged(); }} onClose={onInfo} />
    </>
  );
}

function StatusSelect({ c, onSaved }: { c: Conversation; onSaved: (r: ThreadRes) => void }) {
  const { busy, run } = useAction();
  return (
    <select
      className="inp"
      style={{ width: 'auto', height: 34 }}
      value={c.status}
      disabled={busy}
      aria-label="สถานะแชท"
      onChange={(e) => run(async () => onSaved(await api.put<ThreadRes>(`/omni/conversations/${c.id}`, { status: e.target.value }))).catch(() => {})}
    >
      {(Object.keys(CONV_STATUS) as ConvStatus[]).map((s) => <option key={s} value={s}>{CONV_STATUS[s]}</option>)}
    </select>
  );
}

function InfoPanel({ data, onSaved, onClose }: { data: ThreadRes; onSaved: (r: ThreadRes) => void; onClose: () => void }) {
  const { can } = useAuth();
  const c = data.conversation;
  const [agents, setAgents] = useState<{ id: number; name: string }[]>([]);
  const [linking, setLinking] = useState(false);
  const { busy, run } = useAction();
  const canReply = can('omni.reply');

  useEffect(() => {
    api.get<{ data: { id: number; name: string }[] }>('/omni/agents').then((r) => setAgents(r.data)).catch(() => {});
  }, []);

  const put = (body: Record<string, unknown>, ok: string) => run(async () => onSaved(await api.put<ThreadRes>(`/omni/conversations/${c.id}`, body)), ok).catch(() => {});

  return (
    <aside className="ib-info" aria-label="ข้อมูลลูกค้า">
      <div className="sec" style={{ flexDirection: 'row', alignItems: 'center' }}>
        <h4 className="grow">ข้อมูลแชท</h4>
        <button className="ibtn ib-info-btn" onClick={onClose} aria-label="ปิด"><IX size={14} /></button>
      </div>
      <div className="sec">
        <h4>ลูกค้า</h4>
        {c.customer ? (
          <>
            <Link href={ap(`/customers/${c.customer.id}`)} className="bk">
              <b>{c.customer.name}</b>
              <div className="xs mut num">{c.customer.phone} · {TIER[c.customer.tier] ?? c.customer.tier}</div>
            </Link>
            {canReply && <button className="btn sm ghost" disabled={busy} onClick={() => setLinking(true)}>เปลี่ยนลูกค้า</button>}
          </>
        ) : (
          <>
            <p className="sm mut">ยังไม่ได้ผูกกับข้อมูลลูกค้า</p>
            {canReply && <button className="btn sm soft" onClick={() => setLinking(true)}>ผูกลูกค้า / เพิ่มลูกค้าใหม่</button>}
          </>
        )}
      </div>
      <div className="sec">
        <h4>ผู้รับผิดชอบ</h4>
        <select className="inp" value={c.assignee?.id ?? ''} disabled={!canReply || busy} onChange={(e) => put({ assigned_to: e.target.value ? Number(e.target.value) : null }, 'มอบหมายแชทแล้ว')} aria-label="ผู้รับผิดชอบแชท">
          <option value="">— ยังไม่มอบหมาย —</option>
          {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </div>
      <div className="sec">
        <h4>การจองที่เกี่ยวข้อง</h4>
        {data.bookings.length ? data.bookings.map((b) => (
          <Link key={b.code} href={ap(`/orders/${b.code}`)} className="bk" style={c.booking_code === b.code ? { borderColor: 'var(--red)' } : undefined}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <b className="sm num">{b.code}</b>
              <span className="xs mut">{b.status_label}</span>
            </div>
            <div className="xs mut">{fmtDateTime(b.pickup_at)} · {b.vehicle}</div>
            <div className="xs">{baht(b.total)}{b.outstanding > 0 && <span className="red"> · ค้าง {baht(b.outstanding)}</span>}</div>
          </Link>
        )) : <p className="sm mut">ไม่มีการจอง</p>}
        {canReply && data.bookings.length > 0 && (
          <select className="inp" value={c.booking_code ?? ''} disabled={busy} onChange={(e) => put({ booking_code: e.target.value || null }, 'ผูกการจองแล้ว')} aria-label="การจองหลักของแชทนี้">
            <option value="">— การจองหลักของแชทนี้ —</option>
            {data.bookings.map((b) => <option key={b.code} value={b.code}>{b.code} · {fmtDate(b.pickup_at)}</option>)}
          </select>
        )}
      </div>
      <div className="sec">
        <h4>ช่องทาง</h4>
        <div className="sm"><ChannelTag ch={c.channel} /> <span className="xs mut">{data.live ? 'เชื่อมต่อแล้ว' : c.channel === 'phone' ? 'บันทึกการโทร' : 'ยังไม่เชื่อมต่อ (จำลอง)'}</span></div>
        <div className="xs mut" style={{ overflowWrap: 'anywhere' }}>ID: {c.external_id}</div>
        <div className="xs mut">ข้อความล่าสุด {relTime(c.last_message_at)}</div>
      </div>
      {linking && <LinkCustomer c={c} onClose={() => setLinking(false)} onSaved={(r) => { setLinking(false); onSaved(r); }} />}
    </aside>
  );
}

function LinkCustomer({ c, onClose, onSaved }: { c: Conversation; onClose: () => void; onSaved: (r: ThreadRes) => void }) {
  const [q, setQ] = useState(c.phone ?? '');
  const dq = useDebounced(q);
  const [found, setFound] = useState<{ id: number; name: string; phone: string; tier: string }[]>([]);
  const [name, setName] = useState(c.display_name);
  const [phone, setPhone] = useState(c.phone ?? '');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, run } = useAction();

  useEffect(() => {
    api.get<{ data: typeof found }>(`/omni/customers${qs({ q: dq })}`).then((r) => setFound(r.data)).catch(() => {});
  }, [dq]);

  const link = (id: number) => run(async () => onSaved(await api.put<ThreadRes>(`/omni/conversations/${c.id}`, { customer_id: id })), 'ผูกลูกค้าแล้ว').catch(() => {});
  const create = () =>
    run(async () => {
      try {
        onSaved(await api.post<ThreadRes>(`/omni/conversations/${c.id}/customer`, { name, phone }));
      } catch (e) {
        setErrs(fieldErrors(e));
        throw e;
      }
    }, 'เพิ่มลูกค้าและผูกแชทแล้ว').catch(() => {});

  return (
    <Modal title={`ผูกแชท ${c.display_name} กับลูกค้า`} onClose={onClose}>
      <div className="stack">
        <div className="search">
          <ISearch size={16} />
          <input className="inp" placeholder="ค้นหาชื่อหรือเบอร์โทร" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        </div>
        <div className="stack" style={{ gap: 6 }}>
          {found.map((f) => (
            <button key={f.id} className="bk" style={{ textAlign: 'left', background: 'none', cursor: 'pointer' }} disabled={busy} onClick={() => link(f.id)}>
              <b className="sm">{f.name}</b> <span className="xs mut num">{f.phone} · {TIER[f.tier] ?? f.tier}</span>
            </button>
          ))}
          {!found.length && <p className="sm mut">ไม่พบลูกค้า เพิ่มใหม่ได้ด้านล่าง</p>}
        </div>
        <div className="divider" />
        <b className="sm">เพิ่มลูกค้าใหม่จากแชทนี้</b>
        <div className="grid2">
          <Field label="ชื่อ" error={errs.name}><input className="inp" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></Field>
          <Field label="เบอร์โทร" error={errs.phone}><input className="inp num" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" maxLength={20} /></Field>
        </div>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn" disabled={busy || !name.trim() || !phone.trim()} onClick={create}>เพิ่มและผูก</button>
        </div>
      </div>
    </Modal>
  );
}

function StartModal({ onClose, onDone }: { onClose: () => void; onDone: (id: number) => void }) {
  const [channel, setChannel] = useState<'sms' | 'phone'>('phone');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  const submit = () =>
    run(async () => {
      try {
        const r = await api.post<{ conversation: Conversation }>('/omni/conversations', { channel, name, phone });
        onDone(r.conversation.id);
      } catch (e) {
        setErrs(fieldErrors(e));
        throw e;
      }
    }).catch(() => {});
  return (
    <Modal
      title="เริ่มแชทใหม่"
      onClose={onClose}
      footer={<><button className="btn ghost" onClick={onClose}>ยกเลิก</button><button className="btn" disabled={busy || !name.trim() || !phone.trim()} onClick={submit}>เริ่ม</button></>}
    >
      <div className="stack">
        <div className="seg" style={{ alignSelf: 'flex-start' }}>
          <button className={channel === 'phone' ? 'on' : ''} onClick={() => setChannel('phone')}><IPhone size={13} /> บันทึกการโทร</button>
          <button className={channel === 'sms' ? 'on' : ''} onClick={() => setChannel('sms')}>ส่ง SMS</button>
        </div>
        <p className="xs mut">
          {channel === 'phone' ? 'ใช้จดสิ่งที่คุยกับลูกค้าทางโทรศัพท์ ให้ทีมเห็นประวัติเดียวกัน' : 'เริ่มส่ง SMS หาลูกค้า (ตอนนี้ยังเป็นโหมดจำลอง ยังไม่ส่งจริง)'}
        </p>
        <div className="grid2">
          <Field label="ชื่อลูกค้า" error={errs.name}><input className="inp" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus /></Field>
          <Field label="เบอร์โทร" error={errs.phone} hint="ถ้าเป็นลูกค้าเดิม ระบบผูกให้อัตโนมัติ"><input className="inp num" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" maxLength={20} /></Field>
        </div>
      </div>
    </Modal>
  );
}
