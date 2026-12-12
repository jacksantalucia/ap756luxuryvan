'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { dapi, dfetch, getPosition, STEP_ORDER, tTime, type JobDetail, type TripStatus } from '@/lib/driver/api';
import CashCard, { UncollectedSheet } from '@/components/driver/CashCard';
import { preparePhoto } from '@/components/driver/media';
import { useToast } from '@/components/driver/Shell';
import { IBack, ICamera, ICheck, IVan, IX } from '@/components/driver/icons';

const STEPS: { key: TripStatus; label: string; cta: string }[] = [
  { key: 'arrived', label: 'ถึงจุดรับ', cta: 'ยืนยัน ถึงจุดรับแล้ว' },
  { key: 'picked_up', label: 'รับผู้โดยสาร', cta: 'ยืนยัน รับผู้โดยสารแล้ว' },
  { key: 'dropped_off', label: 'ส่งถึงปลายทาง', cta: 'ยืนยัน ส่งถึงปลายทางแล้ว' },
  { key: 'closed', label: 'ปิดงาน', cta: 'ปิดงาน' },
];
/** Photos to take before confirming each step (same list as TripMedia::STEP_PHOTOS on the server). */
const STEP_PHOTOS: Record<string, { kind: string; label: string; optional?: boolean }[]> = {
  arrived: [{ kind: 'fuel', label: 'เกจน้ำมัน' }, { kind: 'arrival', label: 'จุดรับ' }],
  picked_up: [{ kind: 'pickup', label: 'จุดรับ' }, { kind: 'luggage', label: 'กระเป๋า' }],
  dropped_off: [{ kind: 'dropoff', label: 'จุดดรอป' }, { kind: 'stopover', label: 'จุดแวะส่ง', optional: true }, { kind: 'destination', label: 'จุดส่ง' }],
  closed: [{ kind: 'closing', label: 'รูปปิดงาน' }],
};

export default function StatusPage({ params }: { params: { code: string } }) {
  const code = decodeURIComponent(params.code);
  const router = useRouter();
  const toast = useToast();
  const [job, setJob] = useState<JobDetail | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [askReason, setAskReason] = useState(false);

  const load = useCallback(() => dapi.get<JobDetail>(`/jobs/${code}`).then((j) => { setJob(j); return j; }).catch((e) => { setError(e.message); return null; }), [code]);
  useEffect(() => {
    load();
  }, [load]);

  if (error) return <div className="pad" style={{ paddingTop: 24 }}><button className="back" onClick={() => router.back()} aria-label="กลับ"><IBack /></button><div className="notice red" style={{ marginTop: 16 }}>{error}</div></div>;
  if (!job) return <div className="center"><span className="spinner dark" /></div>;

  const idx = job.trip_status ? STEP_ORDER.indexOf(job.trip_status) : -1; // 0 = started
  const nextKey = STEP_ORDER[idx + 1] as TripStatus | undefined;
  const nextStep = STEPS.find((s) => s.key === nextKey);
  const doneCount = Math.max(0, idx); // arrived=1 … closed=4
  const eventAt = (k: TripStatus) => job.events.find((e) => e.status === k)?.at;
  const slots = (job.trip_status && nextKey && STEP_PHOTOS[nextKey]) || [];
  const missing = slots.filter((sl) => !sl.optional && !job.media.some((m) => m.kind === sl.kind));
  // Photos of steps already confirmed, shown read-only below.
  const doneKinds = STEPS.slice(0, doneCount).flatMap((s) => STEP_PHOTOS[s.key].map((sl) => sl.kind));
  const earlier = job.media.filter((m) => doneKinds.includes(m.kind));

  const upload = async (kind: string, label: string, file: File) => {
    setUploading(kind);
    try {
      const fd = new FormData();
      fd.append('kind', kind);
      const p = await preparePhoto(file, `${job.code} · ${label}`);
      fd.append('file', p.blob, `${kind}.jpg`);
      if (p.lat !== null) fd.append('lat', String(p.lat));
      if (p.lng !== null) fd.append('lng', String(p.lng));
      fd.append('taken_at', p.takenAt);
      await dfetch(`/jobs/${code}/media`, { method: 'POST', body: fd });
      await load();
      toast('แนบรูปแล้ว');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'อัปโหลดไม่สำเร็จ', true);
    } finally {
      setUploading(null);
    }
  };

  const removePhoto = async (id: number) => {
    try {
      await dapi.del(`/media/${id}`);
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'ลบไม่สำเร็จ', true);
    }
  };

  const confirm = async (uncollectedReason?: string) => {
    if (!nextKey) return;
    if (missing.length) {
      toast(`กรุณาถ่ายรูปก่อน: ${missing.map((m) => m.label).join(', ')}`, true);
      return;
    }
    // A trip with a balance is closed only with a reason (the server checks this too).
    if (nextKey === 'closed' && job.outstanding > 0 && !uncollectedReason) {
      setAskReason(true);
      return;
    }
    setBusy(true);
    try {
      const pos = await getPosition();
      await dapi.post(`/jobs/${code}/status`, { status: nextKey, ...(pos ?? {}), ...(uncollectedReason ? { uncollected_reason: uncollectedReason } : {}) });
      setAskReason(false);
      const j = await load();
      toast(nextKey === 'closed' ? 'ปิดงานเรียบร้อย ขอบคุณครับ' : `${nextStep?.label} ✓`);
      if (j?.trip_status === 'closed') setTimeout(() => router.push('/driver'), 1200);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ', true);
    } finally {
      setBusy(false);
    }
  };

  const startJob = async () => {
    setBusy(true);
    try {
      const pos = await getPosition();
      await dapi.post(`/jobs/${code}/status`, { status: 'started', ...(pos ?? {}) });
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'เริ่มงานไม่สำเร็จ', true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="status-head">
        <div className="page-head" style={{ paddingBottom: 6 }}>
          <button className="back" onClick={() => router.push(`/driver/jobs/${code}`)} aria-label="กลับ"><IBack /></button>
          <div className="grow">
            <div className="mut sm ell">{job.code} · {job.customer_name}</div>
            <h1>อัปเดตสถานะงาน</h1>
          </div>
        </div>
        <div className="pad">
          <div className="stepper">
            <div className="step-line"><i style={{ width: `${(Math.max(0, doneCount - 1) / 3) * 100}%` }} /></div>
            {STEPS.map((s, i) => {
              const done = i < doneCount;
              const cur = s.key === nextKey;
              return (
                <div key={s.key} className={`step ${done ? 'done' : ''} ${cur ? 'cur' : ''}`}>
                  <span className="n">{done ? <ICheck size={20} /> : i + 1}</span>
                  <span>{s.label}</span>
                  {done && eventAt(s.key) && <span className="xs mut">{tTime(eventAt(s.key))}</span>}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="pad stack" style={{ marginTop: 16, paddingBottom: 110 }}>
        {job.driver_response !== 'accepted' && <div className="notice amber">กรุณากดรับงานก่อนอัปเดตสถานะ</div>}
        {!job.trip_status && job.driver_response === 'accepted' && (
          <div className="card card-pad stack">
            <div className="row"><span className="ico-box"><IVan /></span><div><b>ยังไม่ได้เริ่มงาน</b><div className="sm mut">กดเริ่มงานเมื่อออกเดินทางไปจุดรับ</div></div></div>
            <button className="btn block" disabled={busy} onClick={startJob}>{busy ? <span className="spinner" /> : 'เริ่มงาน (ออกเดินทาง)'}</button>
          </div>
        )}

        {job.trip_status && job.trip_status !== 'started' && <CashCard job={job} onPaid={load} />}

        {slots.length > 0 && (
          <section className="card card-pad">
            <div className="row between">
              <h2 style={{ fontSize: 19 }}>รูปถ่าย · {nextStep?.label}</h2>
              <span className="mut">{slots.filter((sl) => job.media.some((m) => m.kind === sl.kind)).length} / {slots.length} รูป</span>
            </div>
            <div className="photos">
              {slots.map((slot) => {
                const m = job.media.find((p) => p.kind === slot.kind);
                return m ? (
                  <div className="photo" key={slot.kind}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.url} alt={m.label} />
                    <button className="x" onClick={() => removePhoto(m.id)} aria-label={`ลบรูป${slot.label}`}><IX size={16} /></button>
                  </div>
                ) : (
                  <label className="slot" key={slot.kind}>
                    {uploading === slot.kind ? <span className="spinner dark" /> : <ICamera size={28} />}
                    <span>{slot.label}</span>
                    {slot.optional && <span className="xs mut">(ถ้ามี)</span>}
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      disabled={!!uploading}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) upload(slot.kind, slot.label, f);
                      }}
                      aria-label={`ถ่ายรูป${slot.label}`}
                    />
                  </label>
                );
              })}
            </div>
            <p className="sm mut" style={{ marginTop: 10 }}>
              {missing.length ? `ถ่ายให้ครบก่อนกดยืนยัน: ${missing.map((m) => m.label).join(', ')}` : 'ครบแล้ว กดยืนยันด้านล่างได้เลย'} · ระบบแนบเวลาและพิกัด GPS ลงในรูปอัตโนมัติ
            </p>
          </section>
        )}

        {earlier.length > 0 && (
          <section className="card card-pad">
            <h2 style={{ fontSize: 19 }}>รูปที่ถ่ายแล้ว</h2>
            <div className="photos">
              {earlier.map((m) => (
                <div className="photo" key={m.id} title={`${m.label} · ${tTime(m.taken_at)}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.url} alt={m.label} />
                </div>
              ))}
            </div>
          </section>
        )}

      </div>

      {job.trip_status && job.trip_status !== 'closed' && nextStep && (
        <div className="sticky-cta">
          <button className="btn block lg" disabled={busy || !!uploading || missing.length > 0} onClick={() => confirm()}>{busy ? <span className="spinner" /> : nextStep.cta}</button>
        </div>
      )}
      {askReason && <UncollectedSheet amount={job.outstanding} busy={busy} onClose={() => setAskReason(false)} onSubmit={confirm} />}
      {job.trip_status === 'closed' && (
        <div className="sticky-cta"><div className="notice green" style={{ textAlign: 'center' }}>ปิดงานแล้ว · ขอบคุณครับ</div></div>
      )}
    </>
  );
}
