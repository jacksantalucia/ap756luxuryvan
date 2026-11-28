'use client';

import { ap } from '@/lib/admin/paths';

import Link from 'next/link';
import { api } from '@/lib/admin/api';
import { baht, bahtCompact, fmtDate, fmtTime, statusTone } from '@/lib/admin/format';
import type { Order } from '@/lib/admin/types';
import { BarList, ColumnChart } from '@/components/admin/Charts';
import { IAlert, ICal, IClock, IMoney, IOrders, IWheel } from '@/components/admin/icons';
import { Badge, Empty, ErrorBox, Guard, Loading, PageHeader, useLoad } from '@/components/admin/ui';
import { useAuth } from '@/components/admin/auth';

interface Dash {
  show_money: boolean;
  show_orders: boolean;
  kpi: Record<string, number>;
  series: { date: string; bookings: number; revenue: number | null }[];
  by_vehicle: { vehicle: string; bookings: number; value: number | null }[];
  by_status: { status: string; label: string; count: number }[];
  upcoming: Order[];
  review_queue: Order[];
}

function Delta({ now, prev }: { now: number; prev: number }) {
  if (!prev) return <span className="sub">เทียบช่วงเดียวกันเดือนก่อน: –</span>;
  const pct = ((now - prev) / prev) * 100;
  return (
    <span className={`delta ${pct >= 0 ? 'up' : 'down'}`}>
      {pct >= 0 ? '▲' : '▼'} {Math.abs(pct).toFixed(0)}% <span style={{ fontWeight: 400, opacity: 0.85 }}>เทียบช่วงเดียวกันเดือนก่อน</span>
    </span>
  );
}

export default function DashboardPage() {
  return (
    <Guard perm="dashboard.view">
      <Dashboard />
    </Guard>
  );
}

function Dashboard() {
  const { session } = useAuth();
  const { data, error, loading, reload } = useLoad((s) => api.get<Dash>('/dashboard', s), []);

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? 'โหลดไม่สำเร็จ'} onRetry={reload} />;
  const k = data.kpi;
  const hour = new Date().getHours();

  return (
    <>
      <PageHeader
        title={`${hour < 12 ? 'สวัสดีตอนเช้า' : hour < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น'}, ${session?.user.name}`}
        sub={new Date().toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Bangkok' })}
      />

      <div className="tiles">
        {data.show_money ? (
          <div className="card tile hero">
            <span className="lbl">
              <span className="ico"><IMoney size={16} /></span>รายรับเดือนนี้
            </span>
            <span className="val">{baht(k.revenue_month)}</span>
            <Delta now={k.revenue_month} prev={k.revenue_prev} />
          </div>
        ) : (
          <div className="card tile hero">
            <span className="lbl">
              <span className="ico"><IOrders size={16} /></span>การจองเดือนนี้
            </span>
            <span className="val">{k.bookings_month}</span>
            <Delta now={k.bookings_month} prev={k.bookings_prev} />
          </div>
        )}
        <Link href={ap('/dispatch')} className="card tile">
          <span className="lbl">
            <span className="ico"><ICal size={16} /></span>งานวันนี้
          </span>
          <span className="val">{k.trips_today}</span>
          <span className="sub">พรุ่งนี้ {k.trips_tomorrow} งาน</span>
        </Link>
        <Link href={ap('/orders?view=review')} className="card tile">
          <span className="lbl">
            <span className="ico"><IAlert size={16} /></span>รอยืนยันราคา
          </span>
          <span className="val">{k.pending_review}</span>
          <span className="sub">รอชำระเงิน {k.unpaid} รายการ</span>
        </Link>
        <Link href={ap('/dispatch')} className="card tile">
          <span className="lbl">
            <span className="ico"><IWheel size={16} /></span>ยังไม่มีคนขับ
          </span>
          <span className="val">{k.unassigned}</span>
          <span className="sub">งานที่กำลังจะถึง</span>
        </Link>
      </div>

      {data.show_money && (
        <div className="tiles">
          <div className="card tile">
            <span className="lbl">การจองเดือนนี้</span>
            <span className="val">{k.bookings_month}</span>
            <Delta now={k.bookings_month} prev={k.bookings_prev} />
          </div>
          <div className="card tile">
            <span className="lbl">ค่าใช้จ่ายเดือนนี้</span>
            <span className="val">{bahtCompact(k.expenses_month)}</span>
            <span className="sub">กำไรเบื้องต้น {bahtCompact(k.revenue_month - k.expenses_month)}</span>
          </div>
          <div className="card tile">
            <span className="lbl">เงินมัดจำ/รับล่วงหน้า</span>
            <span className="val">{bahtCompact(k.deposits_held)}</span>
            <span className="sub">งานที่ยังไม่ให้บริการ</span>
          </div>
          <div className="card tile">
            <span className="lbl">ยอดค้างรับ</span>
            <span className="val">{bahtCompact(k.outstanding)}</span>
            <span className="sub">จากงานที่จ่ายมัดจำแล้ว</span>
          </div>
        </div>
      )}

      <div className="grid-dash">
        <section className="card">
          <div className="card-h">
            <h2>{data.show_money ? 'รายรับรายวัน (30 วันล่าสุด)' : 'การจองรายวัน (30 วันล่าสุด)'}</h2>
            <span className="mut xs">ตามวันที่รับเงิน</span>
          </div>
          <div className="card-b">
            <ColumnChart
              title={data.show_money ? 'รายรับรายวัน 30 วันล่าสุด' : 'การจองรายวัน 30 วันล่าสุด'}
              data={data.series as unknown as Record<string, number | string>[]}
              labelKey="date"
              money={data.show_money}
              series={[data.show_money ? { key: 'revenue', label: 'รายรับ', color: 'var(--red)' } : { key: 'bookings', label: 'การจอง', color: 'var(--red)' }]}
              formatLabel={(d) => fmtDate(d + 'T12:00:00+07:00', { year: undefined })}
              formatTip={(d) => fmtDate(d + 'T12:00:00+07:00', { weekday: 'short' })}
            />
          </div>
        </section>
        <section className="card">
          <div className="card-h">
            <h2>รถที่ถูกจองเดือนนี้</h2>
          </div>
          <div className="card-b">
            {data.by_vehicle.length ? (
              <BarList
                rows={data.by_vehicle.map((v) => ({ label: v.vehicle, value: v.bookings, sub: v.value !== null ? bahtCompact(v.value) : undefined }))}
                format={(n) => `${n} งาน`}
              />
            ) : (
              <Empty>ยังไม่มีการจองเดือนนี้</Empty>
            )}
            {data.by_status.length > 0 && (
              <>
                <div className="divider" />
                <div className="row wrap" style={{ gap: 6 }}>
                  {data.by_status.map((s) => (
                    <Badge key={s.status} tone={statusTone(s.status)} dot>
                      {s.label} {s.count}
                    </Badge>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      {data.show_orders && (
        <div className="grid-dash" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))' }}>
          <section className="card">
            <div className="card-h">
              <h2>งานใน 48 ชั่วโมง</h2>
              <Link href={ap('/dispatch')} className="btn sm ghost">ปฏิทินคิวรถ</Link>
            </div>
            <div className="card-b tight list">
              {data.upcoming.length ? (
                data.upcoming.map((o) => <TripRow key={o.code} o={o} />)
              ) : (
                <Empty>ไม่มีงานใน 48 ชั่วโมงข้างหน้า</Empty>
              )}
            </div>
          </section>
          <section className="card">
            <div className="card-h">
              <h2>รอยืนยันราคา</h2>
              <Link href={ap('/orders?view=review')} className="btn sm ghost">ดูทั้งหมด</Link>
            </div>
            <div className="card-b tight list">
              {data.review_queue.length ? (
                data.review_queue.map((o) => <TripRow key={o.code} o={o} showPrice />)
              ) : (
                <Empty>ยืนยันราคาครบทุกรายการแล้ว</Empty>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}

function TripRow({ o, showPrice }: { o: Order; showPrice?: boolean }) {
  const d = new Date(o.pickup_at);
  return (
    <Link href={ap(`/orders/${o.code}`)} className="li">
      <div className="when">
        <b>{d.toLocaleDateString('th-TH', { day: 'numeric', timeZone: 'Asia/Bangkok' })}</b>
        <span>{d.toLocaleDateString('th-TH', { month: 'short', timeZone: 'Asia/Bangkok' })}</span>
      </div>
      <div className="grow">
        <div className="row" style={{ gap: 6 }}>
          <b className="sm">{o.customer_name}</b>
          {o.customer_tier === 'vip' && <Badge tone="red">VIP</Badge>}
        </div>
        <div className="xs mut" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          <IClock size={12} style={{ verticalAlign: -2 }} /> {fmtTime(o.pickup_at)} · {o.vehicle} · {o.pickup_address} → {o.dropoff_address}
        </div>
      </div>
      <div className="right">
        {showPrice ? (
          <b className="sm num">{baht(o.total)}</b>
        ) : o.driver ? (
          <span className="xs ink2">{o.driver}</span>
        ) : (
          <Badge tone="red">ยังไม่มีคนขับ</Badge>
        )}
        <div>
          <Badge tone={statusTone(o.status)}>{o.status_label}</Badge>
        </div>
      </div>
    </Link>
  );
}
