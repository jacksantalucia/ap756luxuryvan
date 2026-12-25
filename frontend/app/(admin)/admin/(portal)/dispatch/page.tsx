'use client';

import { ap } from '@/lib/admin/paths';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, qs } from '@/lib/admin/api';
import { addDays, DRIVER_STATUS, fmtTime, ymd } from '@/lib/admin/format';
import type { Driver, Order } from '@/lib/admin/types';
import AssignDriver from '@/components/admin/AssignDriver';
import { useAuth } from '@/components/admin/auth';
import { IChevL, IChevR, IRefresh } from '@/components/admin/icons';
import { Badge, ErrorBox, Guard, Loading, PageHeader, useLoad } from '@/components/admin/ui';

type Cal = { trips: Order[]; drivers: Driver[]; summary: { trips: number; unassigned: number; drivers_active: number } };

/** Monday of the week containing d (Bangkok dates). */
function weekStart(d: Date): Date {
  const local = new Date(ymd(d) + 'T00:00:00+07:00');
  const dow = (new Date(ymd(d) + 'T12:00:00Z').getUTCDay() + 6) % 7;
  return addDays(local, -dow);
}

export default function DispatchPage() {
  return (
    <Guard perm="dispatch.view">
      <Dispatch />
    </Guard>
  );
}

function Dispatch() {
  const { can } = useAuth();
  const [start, setStart] = useState(() => weekStart(new Date()));
  const [days, setDays] = useState(7);
  const [picked, setPicked] = useState<string | null>(null);
  const from = ymd(start);
  const to = ymd(addDays(start, days - 1));
  const { data, error, loading, reload } = useLoad((s) => api.get<Cal>(`/dispatch/calendar${qs({ from, to })}`, s), [from, to]);

  const cols = useMemo(() => Array.from({ length: days }, (_, i) => ymd(addDays(start, i))), [start, days]);
  const today = ymd(new Date());

  // The week starts on Monday: on a phone, start at today's jobs instead of a day that has passed.
  const calRef = useRef<HTMLDivElement>(null);
  const ready = !!data;
  useEffect(() => {
    const cal = calRef.current;
    const col = cal?.querySelector('.cal-head .today')?.getBoundingClientRect();
    if (!cal || !col) return;
    const box = cal.getBoundingClientRect();
    if (col.right > box.right) cal.scrollLeft += col.left - box.left - (cal.querySelector('.cal-head > div')?.clientWidth ?? 0);
  }, [ready, from, days]);

  const cell = useMemo(() => {
    const m = new Map<string, Order[]>();
    for (const t of data?.trips ?? []) {
      const key = `${t.driver_id ?? 'none'}|${ymd(new Date(t.pickup_at))}`;
      m.set(key, [...(m.get(key) ?? []), t]);
    }
    return m;
  }, [data]);

  const rows: { id: string; label: React.ReactNode }[] = [
    {
      id: 'none',
      label: (
        <>
          <b className="red">ยังไม่มอบหมาย</b>
          <span className="xs mut">คลิกงานเพื่อเลือกคนขับ</span>
        </>
      ),
    },
    ...(data?.drivers ?? []).map((d) => ({
      id: String(d.id),
      label: (
        <>
          <b className="sm">{d.name}{d.nickname && <span className="mut"> ({d.nickname})</span>}</b>
          <span className="xs mut">{d.vehicle ?? '–'} {d.plate_no && `· ${d.plate_no}`}</span>
          {d.status !== 'active' && <span><Badge tone="warn">{DRIVER_STATUS[d.status]}</Badge></span>}
        </>
      ),
    })),
  ];

  return (
    <>
      <PageHeader
        title="Smart Dispatch"
        sub="ปฏิทินคิวรถรายสัปดาห์ · มอบหมายงานให้คนขับ ระบบแนะนำคนขับที่เหมาะสมและกันงานทับซ้อน"
        actions={
          <>
            <div className="seg">
              <button className={days === 7 ? 'on' : ''} onClick={() => setDays(7)}>7 วัน</button>
              <button className={days === 14 ? 'on' : ''} onClick={() => setDays(14)}>14 วัน</button>
            </div>
            <button className="ibtn" onClick={() => setStart(addDays(start, -days))} aria-label="ช่วงก่อนหน้า"><IChevL size={16} /></button>
            <button className="btn ghost sm" onClick={() => setStart(weekStart(new Date()))}>สัปดาห์นี้</button>
            <button className="ibtn" onClick={() => setStart(addDays(start, days))} aria-label="ช่วงถัดไป"><IChevR size={16} /></button>
            <button className="ibtn" onClick={reload} aria-label="รีเฟรช"><IRefresh size={16} /></button>
          </>
        }
      />

      {data && (
        <div className="row wrap" style={{ marginBottom: 12, gap: 8 }}>
          <Badge>งานในช่วงนี้ {data.summary.trips}</Badge>
          <Badge tone={data.summary.unassigned ? 'red' : 'good'} dot>ยังไม่มีคนขับ {data.summary.unassigned}</Badge>
          <Badge tone="info">คนขับพร้อมทำงาน {data.summary.drivers_active}</Badge>
          <span className="xs mut" style={{ marginLeft: 'auto' }}>
            <span style={{ borderLeft: '3px solid var(--info)', paddingLeft: 4 }}>มีคนขับ</span> ·{' '}
            <span style={{ borderLeft: '3px solid var(--red)', paddingLeft: 4 }}>ยังไม่มอบหมาย</span> ·{' '}
            <span style={{ borderLeft: '3px dashed var(--info)', paddingLeft: 4 }}>รอชำระเงิน</span>
          </span>
        </div>
      )}

      {error ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : !data ? (
        <Loading />
      ) : (
        <div ref={calRef} className="cal cal-scroll" style={{ ['--days' as string]: days, opacity: loading ? 0.6 : 1 }}>
          <div className="cal-head">
            <div>คนขับ</div>
            {cols.map((c) => {
              const d = new Date(c + 'T12:00:00+07:00');
              return (
                <div key={c} className={c === today ? 'today' : ''}>
                  {d.toLocaleDateString('th-TH', { weekday: 'short', timeZone: 'Asia/Bangkok' })}{' '}
                  <b>{d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' })}</b>
                </div>
              );
            })}
          </div>
          {rows.map((r) => (
            <div key={r.id} className={`cal-row ${r.id === 'none' ? 'unassigned' : ''}`}>
              <div>{r.label}</div>
              {cols.map((c) => (
                <div key={c} className={c === today ? 'is-today' : ''}>
                  {(cell.get(`${r.id}|${c}`) ?? []).map((t) => (
                    <button
                      key={t.code}
                      className={`job ${!t.driver_id ? 'unassigned' : ''} ${t.status === 'pending_payment' ? 'unpaid' : ''} ${t.status === 'completed' ? 'done' : ''} ${t.price_status === 'estimated' && t.status !== 'completed' ? 'estimated' : ''}`}
                      onClick={() => setPicked(t.code)}
                      title={`${t.code} · ${t.customer_name} · ${t.status_label}`}
                    >
                      <b>{fmtTime(t.pickup_at)}–{fmtTime(t.ends_at)}</b> {t.customer_tier === 'vip' && <span className="red b">VIP</span>}
                      <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.customer_name}</div>
                      {t.driver_response === 'pending' && <div className="xs" style={{ color: 'var(--warn)' }}>⏳ รอคนขับตอบรับ</div>}
                      {!t.driver_id && (t.driver_response === 'declined' || t.driver_response === 'expired') && <div className="xs red">{t.driver_response === 'declined' ? 'คนขับปฏิเสธ' : 'ไม่ตอบรับ'} · มอบหมายใหม่</div>}
                      {t.trip_status && t.trip_status !== 'closed' && <div className="xs good">● {({ started: 'กำลังไปรับ', arrived: 'ถึงจุดรับ', picked_up: 'รับผู้โดยสารแล้ว', dropped_off: 'ส่งถึงแล้ว' } as Record<string, string>)[t.trip_status]}</div>}
                      <div className="mut" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.vehicle}</div>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {picked && (
        <AssignDriver
          code={picked}
          canAssign={can('dispatch.assign')}
          onClose={() => setPicked(null)}
          onAssigned={() => reload()}
        />
      )}
      {picked && can('orders.view') && (
        <Link href={ap(`/orders/${picked}`)} className="sr">เปิดรายละเอียดคำสั่งจอง</Link>
      )}
    </>
  );
}
