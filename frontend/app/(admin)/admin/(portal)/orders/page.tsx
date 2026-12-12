'use client';

import { ap } from '@/lib/admin/paths';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { api, qs } from '@/lib/admin/api';
import { baht, fmtDate, fmtTime, RENTAL, SERVICE, statusTone } from '@/lib/admin/format';
import type { Order, Paged } from '@/lib/admin/types';
import { ISearch } from '@/components/admin/icons';
import { Badge, Empty, ErrorBox, Guard, Loading, PageHeader, Pager, useDebounced, useLoad } from '@/components/admin/ui';

const VIEWS = [
  { key: 'review', label: 'รอยืนยันราคา', count: 'review' },
  { key: 'upcoming', label: 'งานที่กำลังจะถึง' },
  { key: 'unpaid', label: 'รอชำระเงิน', count: 'unpaid' },
  { key: 'all', label: 'ทั้งหมด' },
] as const;

const STATUSES: [string, string][] = [
  ['', 'ทุกสถานะ'],
  ['pending_payment', 'รอชำระเงิน'],
  ['deposit_paid', 'ชำระมัดจำแล้ว'],
  ['paid', 'ชำระครบแล้ว'],
  ['confirmed', 'ยืนยันงานแล้ว'],
  ['completed', 'เสร็จสิ้น'],
  ['cancelled', 'ยกเลิก'],
  ['expired', 'หมดเวลาชำระ'],
];

export default function OrdersPage() {
  return (
    <Guard perm="orders.view">
      <Suspense fallback={<Loading />}>
        <Orders />
      </Suspense>
    </Guard>
  );
}

function Orders() {
  const params = useSearchParams();
  const router = useRouter();
  const view = (params.get('view') as (typeof VIEWS)[number]['key']) || 'review';
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const filtered = !!(dq.trim() || status || from || to);

  const { data, error, loading, reload } = useLoad(
    (s) => api.get<Paged<Order> & { counts: Record<string, number> }>(`/orders${qs({ view: view === 'all' ? '' : view, q: dq, status, from, to, page })}`, s),
    [view, dq, status, from, to, page],
  );

  const setView = (v: string) => {
    setPage(1);
    router.replace(ap(`/orders?view=${v}`));
  };

  return (
    <>
      <PageHeader title="คำสั่งจอง" sub="ตรวจสอบราคาที่ระบบประเมิน ยืนยันราคา และติดตามสถานะงาน" />

      <div className="card">
        <div className="tabs" style={{ padding: '0 10px' }} role="tablist">
          {VIEWS.map((v) => (
            <button key={v.key} role="tab" aria-selected={view === v.key} className={`tab ${view === v.key ? 'on' : ''}`} onClick={() => setView(v.key)}>
              {v.label}
              {'count' in v && data?.counts?.[v.count] ? <Badge tone={v.key === 'review' ? 'red' : 'warn'}>{data.counts[v.count]}</Badge> : null}
            </button>
          ))}
        </div>
        <div className="card-b" style={{ paddingBottom: 0 }}>
          <div className="toolbar">
            <div className="search">
              <ISearch size={16} />
              <input className="inp" placeholder="ค้นหาเลขที่จอง ชื่อ หรือเบอร์โทร" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="ค้นหา" />
            </div>
            <select className="inp" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="สถานะ">
              {STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <input className="inp" type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} style={{ width: 'auto' }} aria-label="วันเดินทางตั้งแต่" />
            <span className="mut">ถึง</span>
            <input className="inp" type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} style={{ width: 'auto' }} aria-label="วันเดินทางถึง" />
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
                    <th>เลขที่ / ลูกค้า</th>
                    <th>วันเดินทาง</th>
                    <th>เส้นทาง</th>
                    <th>รถ / คนขับ</th>
                    <th className="num">ราคา</th>
                    <th className="num">ชำระแล้ว</th>
                    <th>สถานะ</th>
                  </tr>
                </thead>
                <tbody style={{ opacity: loading ? 0.5 : 1 }}>
                  {data?.data.map((o) => (
                    <tr key={o.code} className="click" onClick={() => router.push(ap(`/orders/${o.code}`))}>
                      <td>
                        <Link href={ap(`/orders/${o.code}`)} className="b red" onClick={(e) => e.stopPropagation()}>{o.code}</Link>
                        <div className="sm">{o.customer_name} {o.customer_tier === 'vip' && <Badge tone="red">VIP</Badge>} {o.customer_tier === 'corporate' && <Badge tone="info">องค์กร</Badge>}</div>
                        <div className="xs mut">{o.phone}</div>
                      </td>
                      <td className="nowrap">
                        <div>{fmtDate(o.pickup_at)}</div>
                        <div className="xs mut">{fmtTime(o.pickup_at)} · {RENTAL[o.rental_type]}</div>
                      </td>
                      <td style={{ maxWidth: 260 }}>
                        <div className="sm" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.pickup_address}</div>
                        <div className="xs mut" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>→ {o.dropoff_address}</div>
                        <div className="xs mut">{SERVICE[o.service_type]} · {o.passengers} ท่าน</div>
                      </td>
                      <td>
                        <div className="sm">{o.vehicle}</div>
                        <div className="xs">{o.driver ? <span className="ink2">{o.driver}</span> : <span className="red">ยังไม่มีคนขับ</span>}</div>
                      </td>
                      <td className="num">
                        <b>{baht(o.total)}</b>
                        <div className="xs">{o.price_status === 'confirmed' ? <span className="good">ยืนยันแล้ว</span> : <span style={{ color: 'var(--warn)' }}>ราคาประเมิน</span>}</div>
                      </td>
                      <td className="num">
                        <span className={o.paid_amount > 0 ? "money" : "mut"}>{baht(o.paid_amount)}</span>
                        {o.outstanding > 0 && o.paid_amount > 0 && <div className="xs mut">ค้าง {baht(o.outstanding)}</div>}
                      </td>
                      <td><Badge tone={statusTone(o.status)} dot>{o.status_label}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {data && !data.data.length && (
                <Empty>
                  {!filtered ? (view === 'review' ? 'ไม่มีรายการรอยืนยันราคา 🎉' : 'ไม่พบรายการ') : view === 'all' ? 'ไม่พบรายการที่ตรงกับการค้นหา' : (
                    <>
                      <p>ไม่พบในแท็บ “{VIEWS.find((v) => v.key === view)?.label}”</p>
                      <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => setView('all')}>ค้นหาในทั้งหมด</button>
                    </>
                  )}
                </Empty>
              )}
            </div>
            {data && <Pager page={data.meta.page} last={data.meta.last_page} total={data.meta.total} onPage={setPage} />}
          </>
        )}
      </div>
    </>
  );
}
