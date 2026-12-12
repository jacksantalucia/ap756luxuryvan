'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { dapi, STEP_ORDER, type JobCard } from '@/lib/driver/api';
import { ICheckSq } from '@/components/driver/icons';

const LABEL: Record<string, string> = { started: 'กำลังไปจุดรับ', arrived: 'ถึงจุดรับแล้ว', picked_up: 'รับผู้โดยสารแล้ว', dropped_off: 'ส่งถึงปลายทางแล้ว', closed: 'ปิดงานแล้ว' };
const isDone = (j: JobCard) => j.trip_status === 'closed' || j.status === 'completed'; // staff can also close a job
const place = (a: string) => a.split(/[,(]/)[0].trim();

/** "สถานะ" tab: pick a job of today to update (the one in progress first). */
export default function StatusTab() {
  const [jobs, setJobs] = useState<JobCard[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    dapi.get<{ today: JobCard[] }>('/home').then((h) => setJobs(h.today.filter((j) => !j.is_cancelled))).catch((e) => setError(e.message));
  }, []);

  const active = jobs?.filter((j) => j.trip_status && !isDone(j)) ?? [];
  const waiting = jobs?.filter((j) => !j.trip_status && !isDone(j)) ?? [];
  const done = jobs?.filter(isDone) ?? [];

  return (
    <>
      <div className="page-head"><h1>อัปเดตสถานะงาน</h1></div>
      <div className="pad stack">
        {error && <div className="notice red">{error}</div>}
        {!jobs && !error && <div className="center"><span className="spinner dark" /></div>}
        {jobs && jobs.length === 0 && <div className="card empty">วันนี้ยังไม่มีงานที่รับไว้</div>}
        {[
          { title: 'กำลังทำงาน', list: active },
          { title: 'รอเริ่มงาน', list: waiting },
          { title: 'เสร็จแล้ววันนี้', list: done },
        ].map((g) =>
          g.list.length ? (
            <section key={g.title} className="stack" style={{ gap: 10 }}>
              <h2 style={{ fontSize: 17, margin: '6px 2px 0' }}>{g.title}</h2>
              {g.list.map((j) => {
                const step = j.trip_status ? STEP_ORDER.indexOf(j.trip_status) : -1;
                return (
                  <Link key={j.code} href={`/driver/jobs/${j.code}/status`} className={`card job ${g.title === 'กำลังทำงาน' ? 'next' : ''} ${isDone(j) ? 'done' : ''}`}>
                    <div className="row between">
                      <h3 className="grow ell">{j.pickup_time} · {place(j.pickup_address)} → {place(j.dropoff_address)}</h3>
                      <ICheckSq size={20} className={step >= 0 ? 'red' : 'mut'} />
                    </div>
                    <div className="mut sm" style={{ marginTop: 4 }}>{j.code} · {j.customer_name}</div>
                    <div className="chips">
                      <span className={`tag ${isDone(j) ? 'green' : j.trip_status ? 'red' : 'grey'}`}>{isDone(j) ? LABEL.closed : j.trip_status ? LABEL[j.trip_status] : 'ยังไม่เริ่มงาน'}</span>
                      {step >= 0 && !isDone(j) && <span className="chip">ขั้นที่ {Math.min(4, step + 1)}/4</span>}
                    </div>
                  </Link>
                );
              })}
            </section>
          ) : null,
        )}
      </div>
    </>
  );
}
