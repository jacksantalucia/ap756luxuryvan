'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { dapi, dfetch, getPosition, STEP_ORDER, tTime, type JobDetail, type TripStatus } from '@/lib/driver/api';
import { preparePhoto } from '@/components/driver/media';
import SignaturePad, { type SignatureHandle } from '@/components/driver/SignaturePad';
import { useToast } from '@/components/driver/Shell';
import { IBack, ICamera, ICheck, IVan, IX } from '@/components/driver/icons';

const STEPS: { key: TripStatus; label: string; cta: string }[] = [
  { key: 'arrived', label: 'ถึงจุดรับ', cta: 'ยืนยัน ถึงจุดรับแล้ว' },
  { key: 'picked_up', label: 'รับผู้โดยสาร', cta: 'ยืนยัน รับผู้โดยสารแล้ว' },
  { key: 'dropped_off', label: 'ส่งถึงปลายทาง', cta: 'ยืนยัน ส่งถึงปลายทางแล้ว' },
  { key: 'closed', label: 'ปิดงาน', cta: 'ปิดงาน' },
];
const PHOTO_SLOTS = [
  { kind: 'cabin', label: 'ห้องโดยสาร' },
  { kind: 'luggage', label: 'กระเป๋า' },
  { kind: 'dropoff', label: 'จุดส่ง' },
];

export default function StatusPage({ params }: { params: { code: string } }) {
  const code = decodeURIComponent(params.code);
  const router = useRouter();
  const toast = useToast();
  const [job, setJob] = useState<JobDetail | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [odo, setOdo] = useState('');
  const [signed, setSigned] = useState(false);
  const sig = useRef<SignatureHandle>(null);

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
  const photos = job.media.filter((m) => m.kind !== 'signature');
  const signature = job.media.find((m) => m.kind === 'signature');
  const needsOdo = nextKey === 'picked_up' || nextKey === 'dropped_off';

  const upload = async (kind: string, label: string, file: File | Blob, prepared = false) => {
    setUploading(kind);
    try {
      const fd = new FormData();
      fd.append('kind', kind);
      if (prepared) {
        fd.append('file', file, `${kind}.png`);
      } else {
        const p = await preparePhoto(file as File, `${job.code} · ${label}`);
        fd.append('file', p.blob, `${kind}.jpg`);
        if (p.lat !== null) fd.append('lat', String(p.lat));
        if (p.lng !== null) fd.append('lng', String(p.lng));
        fd.append('taken_at', p.takenAt);
      }
      await dfetch(`/jobs/${code}/media`, { method: 'POST', body: fd });
      await load();
      toast(kind === 'signature' ? 'บันทึกลายเซ็นแล้ว' : 'แนบรูปแล้ว');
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

  const confirm = async () => {
    if (!nextKey) return;
    // Same rules as the server: odometer at pick-up and drop-off, customer signature at pick-up.
    if (needsOdo && !odo.replace(/\D/g, '')) {
      toast('กรุณาใส่เลขไมล์ปัจจุบัน', true);
      return;
    }
    if (nextKey === 'picked_up' && !signature && !(signed && sig.current && !sig.current.isEmpty())) {
      toast('กรุณาให้ลูกค้าเซ็นรับก่อนยืนยันรับผู้โดยสาร', true);
      return;
    }
    setBusy(true);
    try {
      // A drawn signature is saved together with the step.
      if (signed && sig.current && !sig.current.isEmpty()) {
        const blob = await sig.current.toBlob();
        if (blob) await upload('signature', 'ลายเซ็น', blob, true);
        sig.current.clear();
        setSigned(false);
      }
      const pos = await getPosition();
      await dapi.post(`/jobs/${code}/status`, { status: nextKey, ...(pos ?? {}), ...(odo ? { odometer: Number(odo.replace(/\D/g, '')) } : {}) });
      setOdo('');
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

        <section className="card card-pad">
          <div className="row between"><h2 style={{ fontSize: 19 }}>รูปถ่ายหลักฐาน</h2><span className="mut">{photos.length} / 3 รูป</span></div>
          <div className="photos">
            {PHOTO_SLOTS.map((slot) => {
              const m = photos.find((p) => p.kind === slot.kind);
              return m ? (
                <div className="photo" key={slot.kind}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.url} alt={m.label} />
                  {job.trip_status !== 'closed' && <button className="x" onClick={() => removePhoto(m.id)} aria-label={`ลบรูป${m.label}`}><IX size={16} /></button>}
                </div>
              ) : (
                <label className="slot" key={slot.kind}>
                  {uploading === slot.kind ? <span className="spinner dark" /> : <ICamera size={28} />}
                  <span>{slot.label}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    disabled={!!uploading || job.driver_response !== 'accepted' || job.trip_status === 'closed'}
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
          <p className="sm mut" style={{ marginTop: 10 }}>ระบบแนบเวลาและพิกัด GPS ลงในรูปอัตโนมัติ</p>
        </section>

        <section className="card card-pad">
          <div className="row between">
            <h2 style={{ fontSize: 19 }}>ลายเซ็นลูกค้า</h2>
            {signed ? <button className="linkbtn" onClick={() => sig.current?.clear()}>ล้าง</button> : signature ? <span className="tag green">เซ็นแล้ว {tTime(signature.taken_at)}</span> : null}
          </div>
          {signature && !signed && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={signature.url} alt="ลายเซ็นลูกค้า" style={{ width: '100%', height: 120, objectFit: 'contain', marginTop: 10, background: '#fafafa', borderRadius: 14 }} />
          )}
          {job.trip_status !== 'closed' && <SignaturePad ref={sig} onChange={(empty) => setSigned(!empty)} />}
        </section>

        {needsOdo && (
          <section className="card card-pad row between">
            <div className="row"><IVan className="red" /> <span>เลขไมล์ปัจจุบัน</span></div>
            <input className="inp inp-right num" inputMode="numeric" placeholder={job.odometer_start ? String(job.odometer_start) : '0'} value={odo} onChange={(e) => setOdo(e.target.value.replace(/[^\d,]/g, ''))} aria-label="เลขไมล์ปัจจุบัน" />
          </section>
        )}
        {(job.odometer_start || job.odometer_end) && (
          <div className="sm mut">
            เลขไมล์: เริ่ม {job.odometer_start?.toLocaleString('th-TH') ?? '–'} · สิ้นสุด {job.odometer_end?.toLocaleString('th-TH') ?? '–'}
            {job.odometer_start && job.odometer_end ? ` · ระยะจริง ${(job.odometer_end - job.odometer_start).toLocaleString('th-TH')} กม.` : ''}
          </div>
        )}
      </div>

      {job.trip_status && job.trip_status !== 'closed' && nextStep && (
        <div className="sticky-cta">
          <button className="btn block lg" disabled={busy || !!uploading} onClick={confirm}>{busy ? <span className="spinner" /> : nextStep.cta}</button>
        </div>
      )}
      {job.trip_status === 'closed' && (
        <div className="sticky-cta"><div className="notice green" style={{ textAlign: 'center' }}>ปิดงานแล้ว · ขอบคุณครับ</div></div>
      )}
    </>
  );
}
