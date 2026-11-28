'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { baht, dapi, durationText, getPosition, tDate, tTime, type JobDetail } from '@/lib/driver/api';
import { useToast } from '@/components/driver/Shell';
import { IBack, IChat, INav, IPhone } from '@/components/driver/icons';

const TripMap = dynamic(() => import('@/components/driver/TripMap'), { ssr: false });

const RENTAL: Record<string, string> = { transfer: 'เหมาเที่ยวเดียว', hourly: 'เหมาชั่วโมง', daily: 'เหมารายวัน' };

export default function JobDetailPage({ params }: { params: { code: string } }) {
  const code = decodeURIComponent(params.code);
  const router = useRouter();
  const toast = useToast();
  const [job, setJob] = useState<JobDetail | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => dapi.get<JobDetail>(`/jobs/${code}`).then(setJob).catch((e) => setError(e.message)), [code]);
  useEffect(() => {
    load();
  }, [load]);

  if (error) return <div className="pad" style={{ paddingTop: 24 }}><Link href="/driver" className="back" aria-label="กลับ"><IBack /></Link><div className="notice red" style={{ marginTop: 16 }}>{error}</div></div>;
  if (!job) return <div className="center"><span className="spinner dark" /></div>;

  const from: [number, number] | null = job.pickup_lat && job.pickup_lng ? [job.pickup_lat, job.pickup_lng] : null;
  const to: [number, number] | null = job.dropoff_lat && job.dropoff_lng ? [job.dropoff_lat, job.dropoff_lng] : null;
  const beforePickup = !job.trip_status || job.trip_status === 'started' || job.trip_status === 'arrived';
  const target = beforePickup ? { ll: from, addr: job.pickup_address } : { ll: to, addr: job.dropoff_address };
  const navUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(target.ll ? target.ll.join(',') : target.addr)}`;
  const arrive = new Date(new Date(job.pickup_at).getTime() + job.duration_min * 60000).toISOString();
  const isToday = tDate(job.pickup_at) === tDate(new Date().toISOString());
  const initials = job.customer_name.replace(/^(คุณ|Mr\.|Ms\.|Mrs\.)\s*/i, '').split(/\s+/).map((w) => w[0]).join('').slice(0, 2);

  const start = async () => {
    setBusy(true);
    try {
      const pos = await getPosition();
      await dapi.post(`/jobs/${code}/status`, { status: 'started', ...(pos ?? {}) });
      router.push(`/driver/jobs/${code}/status`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'เริ่มงานไม่สำเร็จ', true);
      setBusy(false);
    }
  };
  const respond = async (accept: boolean) => {
    setBusy(true);
    try {
      await dapi.post(`/jobs/${code}/respond`, { accept });
      if (accept) {
        toast('รับงานแล้ว');
        await load();
      } else {
        router.replace('/driver');
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'ทำรายการไม่สำเร็จ', true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="map-wrap">
        <TripMap from={from} to={to} />
        <button className="back" onClick={() => router.push('/driver')} aria-label="กลับ"><IBack /></button>
        <div className="eta">
          <b>{durationText(job.duration_min)}</b>
          <span className="mut sm">{job.distance_km ? `${Math.round(job.distance_km)} กม. · ` : ''}ถึง {tTime(arrive)}</span>
        </div>
      </div>

      <div className="sheet">
        <div className="row between">
          <span className="mut">{job.code} · {RENTAL[job.rental_type] ?? job.rental_type}</span>
          <span className="tag soft">{job.pickup_time} {isToday ? 'วันนี้' : tDate(job.pickup_at)}</span>
        </div>

        <div className="stops">
          <span className="dot" /><div><div className="lbl">จุดรับ</div><div className="addr">{job.pickup_address}</div></div>
          <span className="vline" /><span />
          <span className="sq" /><div><div className="lbl">ปลายทาง</div><div className="addr">{job.dropoff_address}</div></div>
        </div>

        <div className="cust">
          <span className="avatar">{initials}</span>
          <div className="grow">
            <div className="b ell" style={{ fontSize: 18 }}>{job.customer_name}</div>
            <div className="mut sm">{job.passengers} ผู้โดยสาร{job.vehicle ? ` · ${job.vehicle}` : ''}</div>
          </div>
          {job.phone && (
            <>
              <a className="circle" href={`sms:${job.phone}`} aria-label="ส่งข้อความหาลูกค้า"><IChat /></a>
              <a className="circle green" href={`tel:${job.phone}`} aria-label="โทรหาลูกค้า"><IPhone /></a>
            </>
          )}
        </div>

        {job.note && <div className="note"><b>หมายเหตุลูกค้า:</b> {job.note}</div>}
        {job.outstanding > 0 && job.driver_response === 'accepted' && (
          <div className="notice amber">ยอดค้างชำระ {baht(job.outstanding)} · หากลูกค้าชำระเงินสด แจ้งฝ่ายจัดคิว</div>
        )}
        {job.is_cancelled && <div className="notice red">งานนี้ถูกยกเลิกแล้ว</div>}

        <div className="btns" style={{ marginTop: 20 }}>
          {job.driver_response === 'pending' ? (
            <>
              <button className="btn ghost" disabled={busy} onClick={() => respond(false)}>ปฏิเสธ</button>
              <button className="btn" disabled={busy} onClick={() => respond(true)}>รับงาน</button>
            </>
          ) : (
            <>
              <a className="btn outline" href={navUrl} target="_blank" rel="noopener noreferrer"><INav size={20} /> นำทาง</a>
              {job.trip_status === 'closed' ? (
                <button className="btn" disabled>ปิดงานแล้ว</button>
              ) : job.trip_status ? (
                <Link className="btn" href={`/driver/jobs/${code}/status`}>อัปเดตสถานะ</Link>
              ) : (
                <button className="btn" disabled={busy || job.is_cancelled} onClick={start}>{busy ? <span className="spinner" /> : 'เริ่มงาน'}</button>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
