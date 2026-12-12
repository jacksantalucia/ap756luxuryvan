'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { baht, dapi, durationText, tDate, type JobCard } from '@/lib/driver/api';
import Van3D from '@/components/Van3D';
import { vehicleThumb } from '@/lib/fleet';
import { useToast } from '@/components/driver/Shell';
import { IBell, IUser, IVan, IX } from '@/components/driver/icons';

type Home = {
  cash_held: number;
  driver: { name: string; nickname: string | null; is_available: boolean };
  vehicle_today: { vehicle_id: number | null; vehicle: string | null; slug: string | null; plate_no: string | null; color: string | null; body_style: 'van' | 'mpv' | 'sedan' | null };
  offers: JobCard[];
  today: JobCard[];
  upcoming: JobCard[];
  vehicles: { id: number; name: string; slug: string }[];
};

const greeting = () => {
  const h = Number(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', hour12: false }));
  return h < 12 ? 'สวัสดีตอนเช้า' : h < 17 ? 'สวัสดี' : 'สวัสดีตอนเย็น';
};

function Countdown({ until, onDone }: { until: string; onDone: () => void }) {
  const [left, setLeft] = useState(() => new Date(until).getTime() - Date.now());
  useEffect(() => {
    const t = setInterval(() => {
      const l = new Date(until).getTime() - Date.now();
      setLeft(l);
      if (l <= 0) {
        clearInterval(t);
        onDone();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [until, onDone]);
  const s = Math.max(0, Math.floor(left / 1000));
  return <span className="num">{String(Math.floor(s / 60)).padStart(2, '0')}:{String(s % 60).padStart(2, '0')}</span>;
}

const place = (a: string) => a.split(/[,(]/)[0].trim();

export default function JobsPage() {
  const toast = useToast();
  const [data, setData] = useState<Home | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [vehicleOpen, setVehicleOpen] = useState(false);
  const offersRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => dapi.get<Home>('/home').then(setData).catch((e) => setError(e.message)), []);
  useEffect(() => {
    load();
    const t = setInterval(load, 30000); // new offers appear without reloading
    return () => clearInterval(t);
  }, [load]);

  const respond = async (code: string, accept: boolean) => {
    setBusy(code + accept);
    try {
      await dapi.post(`/jobs/${code}/respond`, { accept });
      toast(accept ? 'รับงานแล้ว' : 'ปฏิเสธงานแล้ว');
      load();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'ทำรายการไม่สำเร็จ', true);
      load();
    } finally {
      setBusy(null);
    }
  };

  const toggle = async (on: boolean) => {
    setData((d) => (d ? { ...d, driver: { ...d.driver, is_available: on } } : d));
    try {
      await dapi.post('/availability', { is_available: on });
      toast(on ? 'เปิดรับงานแล้ว' : 'ปิดรับงานแล้ว');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ', true);
      load();
    }
  };

  if (error && !data) return <div className="center"><div className="notice red">{error}</div></div>;
  if (!data) return <div className="center"><span className="spinner dark" /></div>;

  const today = new Date().toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const done = data.today.filter((j) => j.trip_status === 'closed' || j.status === 'completed').length;
  const nextIdx = data.today.findIndex((j) => j.trip_status !== 'closed' && j.status !== 'completed' && !j.is_cancelled);

  return (
    <>
      <header className="hero">
        <div className="hero-top">
          <div>
            <div className="date">{today}</div>
            <h1>{greeting()} คุณ{data.driver.nickname || data.driver.name.split(' ')[0]}</h1>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <ThemeButton />
            <Link href="/driver/account" className="bell" aria-label="บัญชีของฉัน"><IUser /></Link>
            <button className="bell" aria-label={`งานใหม่ ${data.offers.length} งาน`} onClick={() => offersRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
              <IBell />
              {data.offers.length > 0 && <i />}
            </button>
          </div>
        </div>
        <label className="avail">
          <span>สถานะ: {data.driver.is_available ? 'พร้อมรับงาน' : 'ปิดรับงาน'}</span>
          <span className="switch">
            <input type="checkbox" role="switch" checked={data.driver.is_available} onChange={(e) => toggle(e.target.checked)} aria-label="พร้อมรับงาน" />
            <span />
          </span>
        </label>
      </header>

      <div className="pad stack">
        <VehicleToday v={data.vehicle_today} onChange={() => setVehicleOpen(true)} />
        {data.cash_held > 0 && (
          <Link href="/driver/cash" className="card card-pad row between">
            <span><span className="mut sm">เงินสดที่ต้องส่งบริษัท</span><b className="num red" style={{ display: 'block', fontSize: 24 }}>{baht(data.cash_held)}</b></span>
            <span className="tag red">ส่งเงิน</span>
          </Link>
        )}

        {data.offers.map((o) => (
          <div className="offer-wrap" key={o.code} ref={offersRef}>
            <div className="offer">
              <div className="row between">
                <span className="tag red">งานใหม่</span>
                {o.offer_expires_at && (
                  <span className="red b sm">
                    ตอบรับภายใน <Countdown until={o.offer_expires_at} onDone={load} />
                  </span>
                )}
              </div>
              <div className="route">{place(o.pickup_address)} → {place(o.dropoff_address)}</div>
              <div className="ink2 sm" style={{ marginTop: 4 }}>
                {o.code} · {tDate(o.pickup_at)} {o.pickup_time} · {o.passengers} คน · {o.vehicle}
              </div>
              <div className="btns">
                <button className="btn ghost" disabled={!!busy} onClick={() => respond(o.code, false)}>{busy === o.code + 'false' ? <span className="spinner dark" /> : 'ปฏิเสธ'}</button>
                <button className="btn" disabled={!!busy} onClick={() => respond(o.code, true)}>{busy === o.code + 'true' ? <span className="spinner" /> : 'รับงาน'}</button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <section className="pad">
        <div className="sec-title">
          <h2>งานวันนี้</h2>
          <span className="mut">{data.today.length} งาน · เสร็จ {done}</span>
        </div>
        {data.today.length === 0 ? (
          <div className="card empty">วันนี้ยังไม่มีงาน</div>
        ) : (
          <div className="tl">
            {data.today.map((j, i) => {
              const isDone = j.trip_status === 'closed' || j.status === 'completed';
              const isNext = i === nextIdx;
              const mins = Math.round((new Date(j.pickup_at).getTime() - Date.now()) / 60000);
              return [
                <div key={j.code + 't'} className={`tl-time ${isNext ? 'next' : ''}`}>{j.pickup_time}</div>,
                <Link key={j.code} href={`/driver/jobs/${j.code}`} className={`card job ${isNext ? 'next' : ''} ${isDone || j.is_cancelled ? 'done' : ''}`}>
                  <div className="row between" style={{ alignItems: 'flex-start' }}>
                    <h3 className="grow">{place(j.pickup_address)} → {place(j.dropoff_address)}</h3>
                    {j.is_cancelled ? <span className="tag grey">ยกเลิก</span> : isDone ? <span className="tag green">เสร็จแล้ว</span> : j.trip_status ? <span className="tag red">กำลังทำงาน</span> : isNext ? <span className="tag soft">ถัดไป</span> : <span className="tag grey">รอ</span>}
                  </div>
                  <div className="mut sm" style={{ marginTop: 4 }}>
                    {j.code} · {j.customer_name}
                    {tDate(j.pickup_at) !== tDate(new Date().toISOString()) && <> · เริ่ม {tDate(j.pickup_at)}</>}
                    {isNext && !j.trip_status && mins > 0 && <> · อีก {mins >= 60 ? durationText(mins) : `${mins} นาที`}</>}
                  </div>
                  {j.outstanding > 0 && !j.is_cancelled && <div className="chips"><span className="tag amber">{isDone ? 'ยังไม่ได้เก็บ' : 'เก็บเงิน'} {baht(j.outstanding)}</span></div>}
                  {isNext && (
                    <div className="chips">
                      {j.distance_km ? <span className="chip">{Math.round(j.distance_km)} กม.</span> : null}
                      <span className="chip">~{durationText(j.duration_min)}</span>
                      <span className="chip">{j.passengers} คน</span>
                    </div>
                  )}
                </Link>,
              ];
            })}
          </div>
        )}

        {data.upcoming.length > 0 && (
          <>
            <div className="sec-title"><h2>งานถัดไป</h2><span className="mut">7 วันข้างหน้า</span></div>
            {data.upcoming.map((j) => (
              <Link key={j.code} href={`/driver/jobs/${j.code}`} className="card job">
                <div className="row between">
                  <h3 className="grow ell">{place(j.pickup_address)} → {place(j.dropoff_address)}</h3>
                  <span className="tag grey">{tDate(j.pickup_at)} {j.pickup_time}</span>
                </div>
                <div className="mut sm" style={{ marginTop: 4 }}>{j.code} · {j.customer_name} · {j.passengers} คน</div>
                {j.outstanding > 0 && <div className="chips"><span className="tag amber">เก็บเงิน {baht(j.outstanding)}</span></div>}
              </Link>
            ))}
          </>
        )}
      </section>

      {vehicleOpen && <VehicleSheet data={data} onClose={() => setVehicleOpen(false)} onSaved={(d) => { setData(d); setVehicleOpen(false); toast('เปลี่ยนรถวันนี้แล้ว'); }} />}
    </>
  );
}

/** "Today's vehicle" hero card: real photo (or the 3D model), model name and a licence-plate badge. */
function VehicleToday({ v, onChange }: { v: Home['vehicle_today']; onChange: () => void }) {
  const photo = vehicleThumb(v.slug);
  const m = v.vehicle?.match(/^(Toyota|Mercedes-Benz)\s+(.*)$/);
  const brand = m ? m[1] : null;
  const model = m ? m[2] : v.vehicle;
  return (
    <section className="card vehicle-card lift" aria-label="รถที่ใช้วันนี้">
      <div className="vc-info">
        <span className="vc-eyebrow"><IVan size={15} /> รถที่ใช้วันนี้</span>
        <div className="vc-model">{model ?? 'ยังไม่ได้เลือกรถ'}</div>
        {brand && <div className="vc-brand">{brand}</div>}
        <div className="vc-actions">
          {v.plate_no ? (
            <span className="vc-plate" aria-label={`ทะเบียน ${v.plate_no}`}>{v.plate_no}</span>
          ) : (
            <span className="vc-plate empty">ยังไม่ระบุทะเบียน</span>
          )}
          <button className="vc-change" onClick={onChange}>เปลี่ยนรถ</button>
        </div>
      </div>
      <div className="vc-photo" aria-hidden="true">
        <i className="vc-glow" />
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" />
        ) : v.slug ? (
          <Van3D key={v.slug} slug={v.slug} body={v.body_style} color={v.color ?? '#f2f2f5'} height={110} autoRotate={false} interactive={false} hint={false} initialAngle={-28} />
        ) : (
          <IVan size={44} />
        )}
      </div>
    </section>
  );
}

function VehicleSheet({ data, onClose, onSaved }: { data: Home; onClose: () => void; onSaved: (d: Home) => void }) {
  const [vehicleId, setVehicleId] = useState(String(data.vehicle_today.vehicle_id ?? data.vehicles[0]?.id ?? ''));
  const [plate, setPlate] = useState(data.vehicle_today.plate_no ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      onSaved(await dapi.post<Home>('/vehicle-today', { vehicle_id: Number(vehicleId), plate_no: plate.trim() }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ');
      setBusy(false);
    }
  };
  return (
    <div className="ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal stack" role="dialog" aria-modal="true" aria-label="เปลี่ยนรถวันนี้">
        <div className="row between"><h2 style={{ fontSize: 20 }}>รถที่ใช้วันนี้</h2><button className="back" style={{ width: 40, height: 40 }} onClick={onClose} aria-label="ปิด"><IX size={18} /></button></div>
        <div className="fld"><label>รุ่นรถ</label><select className="inp" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>{data.vehicles.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></div>
        <div className="fld"><label>ทะเบียนรถ</label><input className="inp" value={plate} onChange={(e) => setPlate(e.target.value)} placeholder="เช่น กข 1234" /></div>
        {err && <div className="err">{err}</div>}
        <button className="btn block" disabled={busy || !plate.trim()} onClick={save}>{busy ? <span className="spinner" /> : 'บันทึก'}</button>
      </div>
    </div>
  );
}

/** Dark / light glass theme for this phone (remembered in this browser). */
function ThemeButton() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  useEffect(() => {
    setTheme(document.documentElement.dataset.drvTheme === 'light' ? 'light' : 'dark');
  }, []);
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.drvTheme = next;
    try {
      localStorage.setItem('ap756-drv-theme', next);
    } catch {
      /* private mode: switches for this visit only */
    }
    setTheme(next);
  };
  return (
    <button className="theme-btn" onClick={toggle} aria-label={theme === 'dark' ? 'เปลี่ยนเป็นธีมสว่าง' : 'เปลี่ยนเป็นธีมมืด'}>
      {theme === 'dark' ? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /></svg>
      ) : (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="currentColor" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
      )}
    </button>
  );
}
