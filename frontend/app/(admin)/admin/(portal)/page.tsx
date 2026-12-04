'use client';

import { ap } from '@/lib/admin/paths';

import Link from 'next/link';
import { api } from '@/lib/admin/api';
import { baht, bahtCompact, fmtDate, fmtTime, SERVICE, statusTone } from '@/lib/admin/format';
import type { Order } from '@/lib/admin/types';
import { BarList, ColumnChart, Donut, LineChart, Sparkline } from '@/components/admin/Charts';
import { IAlert, ICal, IClock, IMoney, IOrders, IWheel } from '@/components/admin/icons';
import { Badge, Empty, ErrorBox, Guard, Loading, PageHeader, useLoad } from '@/components/admin/ui';
import { useAuth } from '@/components/admin/auth';
import { vehicleThumb } from '@/lib/fleet';

interface Dash {
  show_money: boolean;
  show_orders: boolean;
  kpi: Record<string, number>;
  series: { date: string; bookings: number; revenue: number | null }[];
  by_vehicle: { slug: string; vehicle: string; bookings: number; value: number | null }[];
  by_status: { status: string; label: string; count: number }[];
  by_service: { service: string; bookings: number; value: number | null }[];
  monthly: { month: string; bookings: number; revenue: number | null; expenses: number | null }[];
  by_hour: { hour: number; bookings: number }[];
  upcoming: Order[];
  review_queue: Order[];
}

/* Booking status is a state, so it uses the status colors (each with a text label in the legend). */
/* Booking status donut: theme colours, no green. The five live/done states were checked for colour-blind
   separation (all pairs); cancelled/expired stay neutral grey. The legend carries every count. */
const STATUS_COLOR: Record<string, string> = {
  pending_payment: '#f59e0b',
  deposit_paid: '#f9a8d4',
  paid: '#60a5fa',
  confirmed: '#e11d48',
  completed: '#6d28d9',
  cancelled: '#71717a',
  expired: '#a1a1aa',
};
/* Service types: categorical slots 1–3 (validated; legend carries the values). */
const SERVICE_COLOR: Record<string, string> = { airport: '#e11d48', business: '#3d7bc4', private: '#e3a237' };

const monthLabel = (m: string, long = false) => new Date(m + '-15T12:00:00+07:00').toLocaleDateString('th-TH', long ? { month: 'long', year: 'numeric' } : { month: 'short' });

function Delta({ now, prev }: { now: number; prev: number }) {
  if (!prev) return <span className="sub">เทียบช่วงเดียวกันเดือนก่อน: –</span>;
  const pct = ((now - prev) / prev) * 100;
  return (
    <span className={`delta ${pct >= 0 ? 'up' : 'down'}`}>
      <b>{pct >= 0 ? '▲' : '▼'} {Math.abs(pct).toFixed(0)}%</b> <span>เทียบเดือนก่อน</span>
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
  const m = data.show_money;
  const hour = new Date().getHours();
  const profit = m ? k.revenue_month - k.expenses_month : 0;
  const dayLabel = (d: string) => fmtDate(d + 'T12:00:00+07:00', { year: undefined });
  const dayTip = (d: string) => fmtDate(d + 'T12:00:00+07:00', { weekday: 'short' });
  const statusTotal = data.by_status.reduce((s, x) => s + x.count, 0);

  return (
    <>
      <PageHeader
        title={`${hour < 12 ? 'สวัสดีตอนเช้า' : hour < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น'}, ${session?.user.name}`}
        sub={new Date().toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Bangkok' })}
        actions={
          data.show_orders ? (
            <>
              <Link href={ap('/dispatch')} className="btn ghost"><ICal size={16} /> ปฏิทินคิวรถ</Link>
              <Link href={ap('/orders?view=review')} className="btn"><IOrders size={16} /> งานรอยืนยันราคา</Link>
            </>
          ) : undefined
        }
      />

      <div className="tiles">
        {m ? (
          <div className="card tile hero money-in">
            <span className="lbl"><span className="ico"><IMoney size={17} /></span>รายรับเดือนนี้</span>
            <span className="val">{baht(k.revenue_month)}</span>
            <Delta now={k.revenue_month} prev={k.revenue_prev} />
            <Sparkline values={data.series.map((s) => s.revenue ?? 0)} color="#ffffff" label="แนวโน้มรายรับ 30 วัน" />
          </div>
        ) : (
          <div className="card tile hero">
            <span className="lbl"><span className="ico"><IOrders size={17} /></span>การจองเดือนนี้</span>
            <span className="val">{k.bookings_month}</span>
            <Delta now={k.bookings_month} prev={k.bookings_prev} />
            <Sparkline values={data.series.map((s) => s.bookings)} color="#ffffff" label="แนวโน้มการจอง 30 วัน" />
          </div>
        )}
        <Link href={ap('/dispatch')} className="card tile">
          <span className="lbl"><span className="ico blue"><ICal size={17} /></span>งานวันนี้</span>
          <span className="val">{k.trips_today}</span>
          <span className="sub">พรุ่งนี้ {k.trips_tomorrow} งาน</span>
        </Link>
        <Link href={ap('/orders?view=review')} className="card tile">
          <span className="lbl"><span className="ico amber"><IAlert size={17} /></span>รอยืนยันราคา</span>
          <span className="val">{k.pending_review}</span>
          <span className="sub">รอชำระเงิน {k.unpaid} รายการ</span>
        </Link>
        <Link href={ap('/dispatch')} className="card tile">
          <span className="lbl"><span className="ico"><IWheel size={17} /></span>ยังไม่มีคนขับ</span>
          <span className="val">{k.unassigned}</span>
          <span className="sub">งานที่กำลังจะถึง</span>
        </Link>
      </div>

      {m && (
        <div className="tiles">
          <div className="card tile">
            <span className="lbl"><span className="ico blue"><IOrders size={17} /></span>การจองเดือนนี้</span>
            <span className="val">{k.bookings_month}</span>
            <Delta now={k.bookings_month} prev={k.bookings_prev} />
          </div>
          <div className="card tile">
            <span className="lbl"><span className="ico violet"><IMoney size={17} /></span>ค่าใช้จ่ายเดือนนี้</span>
            <span className="val">{bahtCompact(k.expenses_month)}</span>
            <span className="sub">กำไรเบื้องต้น <b className={profit >= 0 ? 'money' : 'red'}>{bahtCompact(profit)}</b></span>
          </div>
          <div className="card tile">
            <span className="lbl"><span className="ico rose"><IMoney size={17} /></span>เงินมัดจำ/รับล่วงหน้า</span>
            <span className="val money">{bahtCompact(k.deposits_held)}</span>
            <span className="sub">งานที่ยังไม่ให้บริการ</span>
          </div>
          <div className="card tile">
            <span className="lbl"><span className="ico amber"><IClock size={17} /></span>ยอดค้างรับ</span>
            <span className="val">{bahtCompact(k.outstanding)}</span>
            <span className="sub">จากงานที่จ่ายมัดจำแล้ว</span>
          </div>
        </div>
      )}

      <div className="grid-dash">
        <section className="card">
          <div className="card-h">
            <h2>{m ? 'รายรับรายวัน' : 'การจองรายวัน'}<span className="sub">30 วันล่าสุด · {m ? 'ตามวันที่รับเงิน' : 'ตามวันที่จอง'}</span></h2>
          </div>
          <div className="card-b">
            <LineChart
              title={m ? 'รายรับรายวัน 30 วันล่าสุด' : 'การจองรายวัน 30 วันล่าสุด'}
              data={data.series as unknown as Record<string, number | string>[]}
              labelKey="date"
              money={m}
              series={[m ? { key: 'revenue', label: 'รายรับ', color: 'var(--rev)' } : { key: 'bookings', label: 'การจอง', color: 'var(--bk)' }]}
              formatLabel={dayLabel}
              formatTip={dayTip}
            />
          </div>
        </section>
        <section className="card">
          <div className="card-h"><h2>สถานะการจอง<span className="sub">การจองที่สร้างเดือนนี้</span></h2></div>
          <div className="card-b">
            {statusTotal ? (
              <Donut
                title="สถานะการจองเดือนนี้"
                centerLabel="การจองทั้งหมด"
                format={(n) => n.toLocaleString('th-TH')}
                rows={data.by_status.map((s) => ({ key: s.status, label: s.label, value: s.count, color: STATUS_COLOR[s.status] ?? '#8a8a93' }))}
              />
            ) : <Empty>ยังไม่มีการจองเดือนนี้</Empty>}
          </div>
        </section>
      </div>

      <div className="grid-dash">
        <section className="card">
          <div className="card-h">
            <h2>{m ? 'รายรับเทียบค่าใช้จ่าย' : 'การจองรายเดือน'}<span className="sub">6 เดือนล่าสุด</span></h2>
            {m && <Link href={ap('/finance')} className="btn sm ghost">รายงานการเงิน</Link>}
          </div>
          <div className="card-b">
            <ColumnChart
              title={m ? 'รายรับเทียบค่าใช้จ่าย 6 เดือน' : 'การจองรายเดือน 6 เดือน'}
              data={data.monthly as unknown as Record<string, number | string>[]}
              labelKey="month"
              money={m}
              series={m ? [{ key: 'revenue', label: 'รายรับ', color: 'var(--rev)' }, { key: 'expenses', label: 'ค่าใช้จ่าย', color: 'var(--exp)' }] : [{ key: 'bookings', label: 'การจอง', color: 'var(--bk)' }]}
              formatLabel={(v) => monthLabel(v)}
              formatTip={(v) => monthLabel(v, true)}
            />
          </div>
        </section>
        <section className="card">
          <div className="card-h"><h2>ประเภทบริการ<span className="sub">เดือนนี้ · {m ? 'มูลค่างาน' : 'จำนวนงาน'}</span></h2></div>
          <div className="card-b">
            {data.by_service.length ? (
              <Donut
                title="สัดส่วนประเภทบริการเดือนนี้"
                centerLabel={m ? 'มูลค่ารวม' : 'งานทั้งหมด'}
                format={(n) => (m ? bahtCompact(n) : `${n} งาน`)}
                rows={data.by_service.map((s) => ({ key: s.service, label: SERVICE[s.service] ?? s.service, value: m ? (s.value ?? 0) : s.bookings, color: SERVICE_COLOR[s.service] ?? '#8a8a93' }))}
              />
            ) : <Empty>ยังไม่มีการจองเดือนนี้</Empty>}
          </div>
        </section>
      </div>

      <div className="grid-dash">
        <section className="card">
          <div className="card-h"><h2>ช่วงเวลารับลูกค้า<span className="sub">จำนวนงานตามชั่วโมงที่รับ · 90 วันล่าสุด</span></h2></div>
          <div className="card-b">
            <ColumnChart
              title="จำนวนงานตามชั่วโมงที่รับ 90 วันล่าสุด"
              data={data.by_hour as unknown as Record<string, number | string>[]}
              labelKey="hour"
              money={false}
              height={200}
              series={[{ key: 'bookings', label: 'งาน', color: 'var(--bk)' }]}
              formatLabel={(h) => `${String(h).padStart(2, '0')}:00`}
              formatTip={(h) => `${String(h).padStart(2, '0')}:00–${String(h).padStart(2, '0')}:59 น.`}
            />
          </div>
        </section>
        <section className="card">
          <div className="card-h"><h2>รถที่ถูกจองเดือนนี้</h2></div>
          <div className="card-b">
            {data.by_vehicle.length ? (
              <BarList
                rows={data.by_vehicle.map((v) => ({ label: v.vehicle, img: vehicleThumb(v.slug), value: v.bookings, sub: v.value !== null ? bahtCompact(v.value) : undefined }))}
                format={(n) => `${n} งาน`}
              />
            ) : (
              <Empty>ยังไม่มีการจองเดือนนี้</Empty>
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
              {data.upcoming.length ? data.upcoming.map((o) => <TripRow key={o.code} o={o} />) : <Empty>ไม่มีงานใน 48 ชั่วโมงข้างหน้า</Empty>}
            </div>
          </section>
          <section className="card">
            <div className="card-h">
              <h2>รอยืนยันราคา</h2>
              <Link href={ap('/orders?view=review')} className="btn sm ghost">ดูทั้งหมด</Link>
            </div>
            <div className="card-b tight list">
              {data.review_queue.length ? data.review_queue.map((o) => <TripRow key={o.code} o={o} showPrice />) : <Empty>ยืนยันราคาครบทุกรายการแล้ว</Empty>}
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
        {showPrice ? <b className="sm num">{baht(o.total)}</b> : o.driver ? <span className="xs ink2">{o.driver}</span> : <Badge tone="red">ยังไม่มีคนขับ</Badge>}
        <div><Badge tone={statusTone(o.status)}>{o.status_label}</Badge></div>
      </div>
    </Link>
  );
}
