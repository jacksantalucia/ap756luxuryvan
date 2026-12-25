'use client';

import { ap } from '@/lib/admin/paths';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, qs } from '@/lib/admin/api';
import { baht, fmtDate, TIER } from '@/lib/admin/format';
import type { Customer, Paged } from '@/lib/admin/types';
import { useAuth } from '@/components/admin/auth';
import CustomerForm from '@/components/admin/CustomerForm';
import { IPlus, ISearch } from '@/components/admin/icons';
import { Badge, Empty, ErrorBox, Guard, Loading, PageHeader, Pager, useDebounced, useLoad } from '@/components/admin/ui';

export default function CustomersPage() {
  return (
    <Guard perm="customers.view">
      <Customers />
    </Guard>
  );
}

function Customers() {
  const { can } = useAuth();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [tier, setTier] = useState('');
  const [sort, setSort] = useState('recent');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const dq = useDebounced(q);
  const { data, error, loading, reload } = useLoad(
    (s) => api.get<Paged<Customer> & { summary: Record<string, number> }>(`/customers${qs({ q: dq, tier, sort, page })}`, s),
    [dq, tier, sort, page],
  );

  return (
    <>
      <PageHeader
        title="ลูกค้า"
        sub="ข้อมูลลูกค้า ประวัติการเดินทาง และยอดใช้บริการ"
        actions={can('customers.manage') && <button className="btn" onClick={() => setCreating(true)}><IPlus size={16} /> เพิ่มลูกค้า</button>}
      />
      {data && (
        <div className="tiles">
          <div className="card tile"><span className="lbl">ลูกค้าทั้งหมด</span><span className="val">{data.summary.total}</span></div>
          <div className="card tile"><span className="lbl">VIP</span><span className="val">{data.summary.vip}</span></div>
          <div className="card tile"><span className="lbl">องค์กร</span><span className="val">{data.summary.corporate}</span></div>
          <div className="card tile"><span className="lbl">ลูกค้าใหม่ 30 วัน</span><span className="val">{data.summary.new_30d}</span></div>
        </div>
      )}
      <div className="card">
        <div className="card-b" style={{ paddingBottom: 0 }}>
          <div className="toolbar">
            <div className="search">
              <ISearch size={16} />
              <input className="inp" placeholder="ค้นหาชื่อ บริษัท อีเมล เบอร์โทร" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="ค้นหา" />
            </div>
            <select className="inp" value={tier} onChange={(e) => { setTier(e.target.value); setPage(1); }} aria-label="ระดับลูกค้า">
              <option value="">ทุกระดับ</option>
              {Object.entries(TIER).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select className="inp" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="เรียงตาม">
              <option value="recent">วันเดินทางล่าสุด</option>
              <option value="value">ยอดใช้บริการสูงสุด</option>
              <option value="new">ลูกค้าใหม่ล่าสุด</option>
            </select>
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
                    <th>ลูกค้า</th>
                    <th>ติดต่อ</th>
                    <th>ระดับ</th>
                    <th className="num">จำนวนจอง</th>
                    <th className="num">ยอดใช้บริการ</th>
                    <th>ทริปล่าสุดที่จอง</th>
                  </tr>
                </thead>
                <tbody style={{ opacity: loading ? 0.5 : 1 }}>
                  {data?.data.map((c) => (
                    <tr key={c.id} className="click" onClick={() => router.push(ap(`/customers/${c.id}`))}>
                      <td>
                        <b>{c.name}</b>
                        {c.company && <div className="xs mut">{c.company}</div>}
                        {c.tags.length > 0 && <div className="row wrap" style={{ gap: 4, marginTop: 2 }}>{c.tags.map((t) => <Badge key={t}>{t}</Badge>)}</div>}
                      </td>
                      <td className="sm">{c.phone}<div className="xs mut">{c.email ?? c.line_id ?? ''}</div></td>
                      <td><Badge tone={c.tier === 'vip' ? 'red' : c.tier === 'corporate' ? 'info' : ''}>{TIER[c.tier]}</Badge></td>
                      <td className="num">{c.bookings_count}</td>
                      <td className="num">{baht(c.total_value)}</td>
                      <td className="sm nowrap">{fmtDate(c.last_trip_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {data && !data.data.length && <Empty>ไม่พบลูกค้า</Empty>}
            </div>
            {data && <Pager page={data.meta.page} last={data.meta.last_page} total={data.meta.total} onPage={setPage} />}
          </>
        )}
      </div>
      {creating && <CustomerForm customer={null} onClose={() => setCreating(false)} onSaved={(c) => router.push(ap(`/customers/${c.id}`))} />}
    </>
  );
}
