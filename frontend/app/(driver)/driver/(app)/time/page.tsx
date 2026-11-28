'use client';

import { useCallback, useEffect, useState } from 'react';
import { baht, dapi, hm, tTime } from '@/lib/driver/api';
import { useToast } from '@/components/driver/Shell';
import { IClock } from '@/components/driver/icons';

type Day = { regular: number; ot: number; date: string; is_today: boolean };
type Data = {
  today: null | { clock_in: string | null; clock_out: string | null; worked_minutes: number; regular_minutes: number; ot_minutes: number; ot_amount: number; allowance: number; status: string; reject_reason: string | null };
  rules: { regular_hours: number; ot_rate: number; allowance: number; allowance_min_km: number };
  week: Day[];
  week_total: number;
  week_ot: number;
};

const DAYS = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];
const STATUS: Record<string, [string, string]> = {
  open: ['กำลังทำงาน · คำนวณจริงเมื่อลงเวลาออก', 'amber'],
  pending: ['รอแอดมินอนุมัติ · ตามกติกา OT ของบริษัท', 'amber'],
  approved: ['อนุมัติแล้ว', 'green'],
  rejected: ['ไม่อนุมัติ', 'red'],
};

export default function TimePage() {
  const toast = useToast();
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => dapi.get<Data>('/time').then(setData).catch((e) => toast(e.message, true)), [toast]);
  useEffect(() => {
    load();
    const t = setInterval(load, 60000); // keep the live counter moving
    return () => clearInterval(t);
  }, [load]);

  const clock = async (a: 'in' | 'out') => {
    setBusy(true);
    try {
      setData(await dapi.post<Data>(`/time/clock-${a}`));
      toast(a === 'in' ? 'ลงเวลาเข้างานแล้ว' : 'ลงเวลาออกงานแล้ว');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ', true);
    } finally {
      setBusy(false);
    }
  };

  if (!data) return <div className="center"><span className="spinner dark" /></div>;
  const t = data.today;
  const cap = data.rules.regular_hours * 60;
  const worked = t?.worked_minutes ?? 0;
  const working = !!t?.clock_in && !t?.clock_out;
  const R = 62;
  const C = 2 * Math.PI * R;
  const frac = Math.min(1, worked / cap);
  const total = (t?.ot_amount ?? 0) + (t?.allowance ?? 0);
  const date = new Date().toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <>
      <div className="page-head" style={{ display: 'block' }}>
        <div className="mut">{date}</div>
        <h1 style={{ fontSize: 28 }}>เวลาทำงาน / OT</h1>
      </div>
      <div className="pad stack">
        <section className="card card-pad ring-card">
          <div className="ring">
            <svg width="150" height="150" viewBox="0 0 150 150" aria-hidden="true">
              <circle cx="75" cy="75" r={R} fill="none" stroke="#f6dce1" strokeWidth="12" />
              <circle cx="75" cy="75" r={R} fill="none" stroke="var(--red)" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${C * frac} ${C}`} />
            </svg>
            <div className="c"><b className="num">{hm(worked)}</b><span className="sm mut">ชม. วันนี้</span></div>
          </div>
          <div className="kv sm">
            <span className="mut">เข้างาน</span><span className="num">{t?.clock_in ? tTime(t.clock_in) : '–'}</span>
            <span className="mut">ออกงาน</span><span>{t?.clock_out ? tTime(t.clock_out) : working ? 'กำลังทำงาน' : '–'}</span>
            <span className="mut">เวลาปกติ</span><span className="num">{hm(Math.min(worked, cap))} ชม.</span>
            <span className="red">OT</span><span className="red num">{hm(Math.max(0, worked - cap))} ชม.</span>
          </div>
        </section>

        {!t?.clock_out && (
          <button className="btn block lg" disabled={busy} onClick={() => clock(working ? 'out' : 'in')}>
            {busy ? <span className="spinner" /> : <><IClock /> {working ? 'บันทึกเวลาออกงาน' : 'บันทึกเวลาเข้างาน'}</>}
          </button>
        )}

        {t && (t.clock_in) && (
          <section className="card card-pad calc">
            <h2 style={{ fontSize: 19, marginBottom: 8 }}>คำนวณ OT วันนี้</h2>
            <div className="ln"><span>OT {(t.ot_minutes / 60).toFixed(2)} ชม. × {baht(data.rules.ot_rate)}</span><b className="num">{baht(t.ot_amount)}</b></div>
            <div className="ln"><span>เบี้ยเลี้ยงงานต่างจังหวัด</span><b className="num">{baht(t.allowance)}</b></div>
            <div className="ln tot"><span>รวม</span><span className="red num">{baht(total)}</span></div>
            <div className={`notice ${STATUS[t.status]?.[1] ?? 'amber'}`}>
              สถานะ: {STATUS[t.status]?.[0] ?? t.status}
              {t.status === 'rejected' && t.reject_reason ? ` · ${t.reject_reason}` : ''}
            </div>
            <p className="xs mut" style={{ marginTop: 8 }}>เบี้ยเลี้ยงได้เมื่อวันนั้นมีงานระยะ ≥ {data.rules.allowance_min_km} กม. หรือเหมารายวัน</p>
          </section>
        )}

        <WeekChart week={data.week} cap={cap} total={data.week_total} ot={data.week_ot} />
      </div>
    </>
  );
}

/** Stacked weekly bars: regular hours + OT, dashed line at the regular-hours cap. */
function WeekChart({ week, cap, total, ot }: { week: Day[]; cap: number; total: number; ot: number }) {
  const W = 320;
  const H = 170;
  const pad = { t: 10, b: 24, l: 4, r: 4 };
  const max = Math.max(cap * 1.3, ...week.map((d) => d.regular + d.ot), 1);
  const band = (W - pad.l - pad.r) / 7;
  const bw = Math.min(24, band * 0.6);
  const y = (m: number) => pad.t + (H - pad.t - pad.b) * (1 - m / max);
  const capY = y(cap);
  const top = (x: number, yy: number, w: number, h: number, round: boolean) => {
    if (h <= 0) return '';
    const r = round ? Math.min(4, h, w / 2) : 0;
    return `M${x},${yy + h}V${yy + r}Q${x},${yy} ${x + r},${yy}H${x + w - r}Q${x + w},${yy} ${x + w},${yy + r}V${yy + h}Z`;
  };
  return (
    <section className="card card-pad">
      <div className="row between" style={{ marginBottom: 8 }}>
        <h2 style={{ fontSize: 19 }}>สัปดาห์นี้</h2>
        <span className="sm">รวม <b>{hm(total)} ชม.</b> · OT <b className="red">{hm(ot)} ชม.</b></span>
      </div>
      <div className="legend" style={{ marginBottom: 6 }}>
        <span><i style={{ background: 'var(--bar)' }} />เวลาปกติ</span>
        <span><i style={{ background: 'var(--bar-ot)' }} />OT</span>
        <span className="mut">เส้นประ = {cap / 60} ชม.</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`ชั่วโมงทำงานสัปดาห์นี้ รวม ${hm(total)} ชั่วโมง`}>
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="#e1dde0" />
        {week.map((d, i) => {
          const x = pad.l + i * band + (band - bw) / 2;
          const regH = H - pad.b - y(d.regular);
          const otH = y(d.regular) - y(d.regular + d.ot);
          return (
            <g key={d.date}>
              <title>{`${DAYS[i]}: ปกติ ${hm(d.regular)} · OT ${hm(d.ot)} ชม.`}</title>
              <path d={top(x, y(d.regular), bw, regH, d.ot === 0)} fill="var(--bar)" />
              {d.ot > 0 && <path d={top(x, y(d.regular + d.ot), bw, Math.max(0, otH - 2), true)} fill="var(--bar-ot)" />}
              <text x={x + bw / 2} y={H - 6} textAnchor="middle" fontSize="12" fill={d.is_today ? 'var(--red)' : '#8d8b93'} fontWeight={d.is_today ? 700 : 400}>{DAYS[i]}</text>
            </g>
          );
        })}
        <line x1={pad.l} x2={W - pad.r} y1={capY} y2={capY} stroke="#bdb8bb" strokeDasharray="5 5" />
      </svg>
    </section>
  );
}
