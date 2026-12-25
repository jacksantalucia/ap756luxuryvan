'use client';

import { ap } from '@/lib/admin/paths';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/admin/api';
import { baht, fmtDate, fmtDateTime, fmtTime, statusTone, TIER } from '@/lib/admin/format';
import type { Customer, Order } from '@/lib/admin/types';
import { useAuth } from '@/components/admin/auth';
import CustomerForm from '@/components/admin/CustomerForm';
import { IChevL, IEdit, IPhone } from '@/components/admin/icons';
import { Badge, Empty, ErrorBox, Guard, Loading, useAction, useConfirm, useLoad } from '@/components/admin/ui';

export default function CustomerPage({ params }: { params: { id: string } }) {
  return (
    <Guard perm="customers.view">
      <CustomerView id={params.id} />
    </Guard>
  );
}

function CustomerView({ id }: { id: string }) {
  const { can } = useAuth();
  const router = useRouter();
  const { data, error, loading, reload } = useLoad((s) => api.get<{ customer: Customer; bookings: Order[] }>(`/customers/${id}`, s), [id]);
  const [editing, setEditing] = useState(false);
  const { run } = useAction();
  const { confirm, dialog } = useConfirm();

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? 'ไม่พบลูกค้า'} onRetry={reload} />;
  const c = data.customer;

  const remove = async () => {
    if (!(await confirm(`ลบลูกค้า ${c.name}? ลบได้เฉพาะลูกค้าที่ไม่มีประวัติการจอง`, 'ลบ', true))) return;
    run(async () => { await api.del(`/customers/${c.id}`); router.push(ap('/customers')); }, 'ลบลูกค้าแล้ว').catch(() => {});
  };

  return (
    <>
      <div className="ph">
        <div>
          <Link href={ap('/customers')} className="row xs mut" style={{ gap: 4, marginBottom: 4 }}><IChevL size={14} /> ลูกค้าทั้งหมด</Link>
          <h2 className="row wrap" style={{ gap: 10 }}>{c.name} <Badge tone={c.tier === 'vip' ? 'red' : c.tier === 'corporate' ? 'info' : ''}>{TIER[c.tier]}</Badge></h2>
          <p className="mut">ลูกค้าตั้งแต่ {fmtDate(c.created_at)}</p>
        </div>
        {can('customers.manage') && (
          <div className="row">
            {c.bookings_count === 0 && <button className="btn danger" onClick={remove}>ลบ</button>}
            <button className="btn ghost" onClick={() => setEditing(true)}><IEdit size={16} /> แก้ไข</button>
          </div>
        )}
      </div>

      <div className="tiles">
        <div className="card tile"><span className="lbl">จำนวนการจอง</span><span className="val">{c.bookings_count}</span></div>
        <div className="card tile"><span className="lbl">ยอดใช้บริการ</span><span className="val">{baht(c.total_value)}</span></div>
        <div className="card tile"><span className="lbl">ชำระแล้ว</span><span className="val money">{baht(c.total_paid)}</span></div>
        <div className="card tile"><span className="lbl">ทริปล่าสุดที่จอง</span><span className="val" style={{ fontSize: 18 }}>{fmtDate(c.last_trip_at)}</span></div>
      </div>

      <div className="grid-dash" style={{ alignItems: 'start' }}>
        <section className="card">
          <div className="card-h"><h3>ประวัติการจอง</h3></div>
          <div className="tbl-wrap" style={{ marginTop: 10 }}>
            <table className="tbl">
              <thead><tr><th>เลขที่</th><th>วันเดินทาง</th><th>เส้นทาง</th><th>รถ</th><th className="num">ราคา</th><th>สถานะ</th></tr></thead>
              <tbody>
                {data.bookings.map((o) => (
                  <tr key={o.code} className={can('orders.view') ? 'click' : ''} onClick={() => can('orders.view') && router.push(ap(`/orders/${o.code}`))}>
                    <td className="b red">{o.code}</td>
                    <td className="sm nowrap">{fmtDate(o.pickup_at)} {fmtTime(o.pickup_at)}</td>
                    <td className="sm" style={{ maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.pickup_address} → {o.dropoff_address}</td>
                    <td className="sm">{o.vehicle}</td>
                    <td className="num">{baht(o.total)}</td>
                    <td><Badge tone={statusTone(o.status)} dot>{o.status_label}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!data.bookings.length && <Empty>ยังไม่มีการจอง</Empty>}
          </div>
        </section>

        <section className="card">
          <div className="card-h"><h3>ข้อมูลติดต่อ</h3></div>
          <div className="card-b">
            <dl className="kv">
              <dt>เบอร์โทร</dt><dd><a href={`tel:${c.phone}`} className="row red" style={{ gap: 4 }}><IPhone size={13} />{c.phone}</a></dd>
              <dt>อีเมล</dt><dd>{c.email ?? '–'}</dd>
              <dt>LINE</dt><dd>{c.line_id ?? '–'}</dd>
              <dt>บริษัท</dt><dd>{c.company ?? '–'}</dd>
              <dt>เลขผู้เสียภาษี</dt><dd className="num">{c.tax_id ?? '–'}</dd>
              <dt>ที่อยู่</dt><dd>{c.address ?? '–'}</dd>
              <dt>แท็ก</dt><dd>{c.tags.length ? <div className="row wrap" style={{ gap: 4 }}>{c.tags.map((t) => <Badge key={t}>{t}</Badge>)}</div> : '–'}</dd>
              <dt>บันทึก</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{c.notes ?? '–'}</dd>
            </dl>
            <p className="xs mut" style={{ marginTop: 12 }}>อัปเดตจากการจองล่าสุด {fmtDateTime(c.last_trip_at)}</p>
          </div>
        </section>
      </div>
      {editing && <CustomerForm customer={c} onClose={() => setEditing(false)} onSaved={() => reload()} />}
      {dialog}
    </>
  );
}
