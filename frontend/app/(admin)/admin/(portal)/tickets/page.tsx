'use client';

import Link from 'next/link';
import { useState } from 'react';
import { api, qs } from '@/lib/admin/api';
import { ap } from '@/lib/admin/paths';
import { baht, fmtDateTime, relTime } from '@/lib/admin/format';
import type { Ticket, TicketStatus, TicketType } from '@/lib/admin/omni';
import { IBot, IChat, IOrders, ITicket } from '@/components/admin/icons';
import { Badge, Empty, ErrorBox, Guard, Loading, PageHeader, useAction, useLoad } from '@/components/admin/ui';

type ListRes = { tickets: Ticket[]; counts: Partial<Record<TicketStatus, number>> };

const STATUS_TONE: Record<TicketStatus, string> = { open: 'red', in_progress: 'info', done: 'good' };

export default function TicketsPage() {
  return (
    <Guard perm="omni.tickets">
      <Tickets />
    </Guard>
  );
}

function Tickets() {
  const [status, setStatus] = useState<'active' | TicketStatus | 'all'>('active');
  const [type, setType] = useState<TicketType | ''>('');
  const { data, error, loading, reload, setData } = useLoad((s) => api.get<ListRes>(`/omni/tickets${qs({ status, type })}`, s), [status, type]);
  const active = (data?.counts.open ?? 0) + (data?.counts.in_progress ?? 0);

  return (
    <>
      <PageHeader
        title="Ticket จากแชท"
        sub="งานที่มาจาก Omnichannel: ออเดอร์ที่ลูกค้าจองผ่าน AI Chatbot แล้วชำระเงิน และแชทที่บอทส่งต่อให้เจ้าหน้าที่"
        actions={<Link href={ap('/inbox')} className="btn ghost"><IChat size={16} /> กล่องข้อความรวม</Link>}
      />
      <div className="toolbar row wrap" style={{ marginBottom: 14, gap: 10 }}>
        <div className="seg">
          {([['active', `ยังไม่เสร็จ${active ? ` ${active}` : ''}`], ['open', 'รอรับงาน'], ['in_progress', 'กำลังดำเนินการ'], ['done', 'เสร็จแล้ว'], ['all', 'ทั้งหมด']] as const).map(([k, l]) => (
            <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{l}</button>
          ))}
        </div>
        <div className="seg">
          {([['', 'ทุกประเภท'], ['new_order', 'ออเดอร์ใหม่'], ['handoff', 'ส่งต่อจากบอท']] as const).map(([k, l]) => (
            <button key={k} className={type === k ? 'on' : ''} onClick={() => setType(k)}>{l}</button>
          ))}
        </div>
      </div>
      {error ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : loading || !data ? (
        <Loading />
      ) : !data.tickets.length ? (
        <div className="card"><div className="card-b"><Empty>{status === 'active' ? 'ไม่มี Ticket ค้าง' : 'ไม่มี Ticket'}</Empty></div></div>
      ) : (
        <div className="tk-list">
          {data.tickets.map((t) => (
            <TicketRow key={t.id} t={t} onSaved={(n) => setData({ ...data, tickets: data.tickets.map((x) => (x.id === n.id ? n : x)) })} />
          ))}
        </div>
      )}
    </>
  );
}

function TicketRow({ t, onSaved }: { t: Ticket; onSaved: (t: Ticket) => void }) {
  const { busy, run } = useAction();
  const set = (status: TicketStatus, ok: string) =>
    run(async () => onSaved((await api.put<{ ticket: Ticket }>(`/omni/tickets/${t.id}`, { status })).ticket), ok).catch(() => {});
  const b = t.booking;

  return (
    <article className={`card tk ${t.status}`}>
      <span className={`tk-ico ${t.type}`} aria-hidden="true">{t.type === 'handoff' ? <IBot size={20} /> : <ITicket size={20} />}</span>
      <div style={{ minWidth: 0 }}>
        <div className="row wrap" style={{ gap: 6, marginBottom: 2 }}>
          <Badge tone={STATUS_TONE[t.status]} dot>{t.status_label}</Badge>
          <Badge>{t.type_label}</Badge>
          <span className="xs mut" title={fmtDateTime(t.created_at)}>{relTime(t.created_at)}</span>
        </div>
        <h3>{t.title}</h3>
        {t.detail && <div className="tk-detail">{t.detail}</div>}
        <div className="row wrap xs mut" style={{ gap: 10, marginTop: 8 }}>
          {b && (
            <span>
              การจอง <b className="ink2">{b.code}</b> · {b.status_label} · ราคา <span className="num">{baht(b.total)}</span> · ชำระแล้ว <b className="money num">{baht(b.paid_amount)}</b>
              {b.price_status !== 'confirmed' && <span style={{ color: 'var(--warn)' }}> · รอยืนยันราคา</span>}
            </span>
          )}
          {t.conversation && <span>แชท {t.conversation.display_name} ({t.conversation.channel_label})</span>}
          {t.assignee && <span>ผู้รับผิดชอบ: {t.assignee.name}</span>}
        </div>
      </div>
      <div className="tk-actions">
        {t.status === 'open' && <button className="btn sm" disabled={busy} onClick={() => set('in_progress', 'รับงานแล้ว')}>รับงาน</button>}
        {t.status === 'in_progress' && (
          <button className="btn sm" disabled={busy} onClick={() => set('done', 'ปิดงานแล้ว')}>ปิดงาน</button>
        )}
        {t.status === 'done' && <button className="btn sm ghost" disabled={busy} onClick={() => set('open', 'เปิดงานอีกครั้งแล้ว')}>เปิดอีกครั้ง</button>}
        {b && <Link className="btn sm ghost" href={ap(`/orders/${b.code}`)}><IOrders size={14} /> การจอง</Link>}
        {t.conversation && <Link className="btn sm ghost" href={ap(`/inbox?c=${t.conversation.id}`)}><IChat size={14} /> แชท</Link>}
      </div>
    </article>
  );
}
