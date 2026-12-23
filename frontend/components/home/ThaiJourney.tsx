'use client';

// The painted provinces of the homepage's Thai Journey (JOURNEY_ART, also previewed in the back office), and the band as it was
// before the van really drove (ThaiClassic.tsx is the homepage's now); this one still shows in the lab. Styles: .tj-* in globals.css.
// The van stays on the road while painted scenery slides past in parallax layers:
// Bangkok (Wat Arun) → Pattaya (City sign on Pratumnak Hill) → Khao Yai (JourneyKhaoYai.tsx) → Hua Hin (JourneyHuaHin.tsx) → Chiang Mai (JourneyDoiSuthep.tsx).
// All scenery is drawn in code: smooth noise ridgelines, tree-crown canopies, haze between layers,
// soft blur for depth, animated water and twinkling stars. No photos, no licensing.
// On phones the view is re-centred on each scene's landmark so it is never cropped away.
// Which provinces show, their order and their text come from the CMS (setting "thai_journey");
// the painted art for each province is fixed here, keyed by the scene key.
import { useEffect, useRef, useState } from 'react';
import { DEFAULT_STOPS, type JourneyStop } from '@/lib/journey';
import { CHIANG_MAI } from './JourneyDoiSuthep';
import { HUA_HIN } from './JourneyHuaHin';
import { KHAO_YAI } from './JourneyKhaoYai';
import { Palm, prangPath, ridge, ridgeAt, ridgeLine, rng, type Peak } from './journeyDraw';

const IMG = '/vehicles/toyota-alphard-40/side.png';
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** A prang with dawn light from the right and the small niche on its face. */
function Prang({ cx, base, h, w }: { cx: number; base: number; h: number; w: number }) {
  const d = prangPath(cx, base, h, w);
  const id = `pr${cx}`;
  const b0 = base - h * 0.15, bt = base - h * 0.84;
  const ny = b0 - (b0 - bt) * 0.26, nw = w * 0.09, nh = h * 0.07;
  return (
    <g>
      <clipPath id={id}><path d={d} /></clipPath>
      <path d={d} fill="url(#gPrang)" />
      <g clipPath={`url(#${id})`}>
        <rect x={cx} y={base - h} width={w / 2} height={h} fill="url(#gPrangLit)" />
      </g>
      <path d={`M${cx - nw / 2} ${ny} L${cx - nw / 2} ${ny - nh * 0.6} Q${cx} ${ny - nh * 1.25} ${cx + nw / 2} ${ny - nh * 0.6} L${cx + nw / 2} ${ny} Z`} fill="#1a0b13" opacity=".55" />
    </g>
  );
}
const Water = ({ y, h, id, glints = [] }: { y: number; h: number; id: string; glints?: [number, number][] }) => (
  <g>
    <rect x="-420" y={y} width="2440" height={h} fill={`url(#${id})`} />
    <g className="tj-shimmer" stroke="#fff" strokeLinecap="round">
      {Array.from({ length: 26 }, (_, k) => {
        const r = rng(k + 3);
        const yy = y + 6 + r() * (h - 12), xx = -200 + r() * 2000, len = 20 + (r() * 60 * (yy - y)) / h;
        return <line key={k} x1={xx} y1={yy} x2={xx + len} y2={yy} strokeWidth={0.8 + (yy - y) / h} opacity={0.08 + r() * 0.12} />;
      })}
      {glints.map(([gx, gw], k) => Array.from({ length: 7 }, (_, j) => (
        <line key={`${k}-${j}`} x1={gx - gw * (0.3 + j * 0.12)} x2={gx + gw * (0.3 + j * 0.12)} y1={y + 5 + j * (h / 8)} y2={y + 5 + j * (h / 8)} strokeWidth={1.6} opacity={0.5 - j * 0.06} />
      )))}
    </g>
  </g>
);
/* ---------------- scenes (viewBox 1600×500; road begins below y=500) ---------------- */
const BKK_PRANGS: [number, number, number, number][] = [[575, 426, 120, 50], [1025, 426, 120, 50], [672, 428, 170, 70], [928, 428, 170, 70], [800, 430, 350, 150]];
const BKK_FAR = Array.from({ length: 34 }, (_, k) => { const r = rng(k + 11); return { x: -300 + k * 68 + r() * 20, w: 30 + r() * 40, h: 60 + r() * 170 }; });
function Bangkok() {
  return (
    <>
      <circle cx="1180" cy="330" r="190" fill="url(#gSunWarm)" />
      <circle cx="1180" cy="330" r="34" fill="#ffe2b4" />
      <g className="tj-far" filter="url(#fBlur2)" fill="#8a4a5a" opacity=".55">
        {BKK_FAR.map((b, k) => <rect key={k} x={b.x} y={420 - b.h} width={b.w} height={b.h + 10} rx="2" />)}
      </g>
      <rect x="-420" y="330" width="2440" height="100" fill="url(#gHazeWarm)" />
      <g className="tj-mid">
        <rect x="500" y="424" width="600" height="8" rx="2" fill="url(#gPrang)" />
        {BKK_PRANGS.map(([cx, b, h, w]) => <Prang key={cx} cx={cx} base={b} h={h} w={w} />)}
      </g>
      <Water y={430} h={70} id="gRiverWarm" glints={[[1180, 90]]} />
      <g className="tj-mid" transform="translate(0 860) scale(1 -1)" opacity=".18" filter="url(#fBlur2)" fill="#2a1420">
        {BKK_PRANGS.map(([cx, b, h, w]) => <path key={cx} d={prangPath(cx, b, h, w)} />)}
      </g>
    </>
  );
}

/* Pattaya at dusk: bay skyline with lit windows across the water, Pratumnak Hill with the PATTAYA CITY sign */
const PTY_TOWERS = Array.from({ length: 30 }, (_, k) => {
  const r = rng(k + 71);
  const w = 18 + r() * 26, h = 40 + r() * (k % 5 === 0 ? 170 : 110);
  const x = -260 + k * 40 + r() * 10;
  const lit = Array.from({ length: Math.floor(h / 9) * 3 }, () => r() < 0.45);
  return { x, w, h, lit };
});
const PTY_HILL: [number, number, number, Peak[]] = [141, 380, 3, [[960, 132, 170], [1230, 70, 150], [700, 26, 120]]];
const PTY_SIGN_Y = ridgeAt(...PTY_HILL, 960);
const PTY_BACK: [number, number, number, Peak[]] = [147, 372, 4, [[1380, 96, 210], [640, 52, 200]]];
function Pattaya() {
  return (
    <>
      <circle cx="430" cy="350" r="260" fill="url(#gSunWarm)" />
      <circle cx="430" cy="352" r="30" fill="#ffe7c2" />
      <g className="tj-far" filter="url(#fBlur1)">
        {PTY_TOWERS.map((t, k) => (
          <g key={k}>
            <rect x={t.x} y={362 - t.h} width={t.w} height={t.h} fill="#3c2a4a" opacity=".92" />
            {t.lit.map((on, j) => on && <rect key={j} x={t.x + 3 + (j % 3) * ((t.w - 6) / 3)} y={362 - t.h + 5 + Math.floor(j / 3) * 9} width={(t.w - 12) / 3} height="3" fill="#ffd28a" opacity=".75" />)}
          </g>
        ))}
      </g>
      <Water y={362} h={80} id="gSeaDusk" glints={[[430, 120]]} />
      <g className="tj-far" filter="url(#fBlur2)">
        <path d={ridge(...PTY_BACK, 18, 445)} fill="#6a4466" opacity=".75" />
      </g>
      <g className="tj-mid">
        <path d={ridge(...PTY_HILL, 14, 445)} fill="url(#gHill)" />
        <path d={ridgeLine(...PTY_HILL, 640, 1420)} stroke="url(#gHillRim)" strokeWidth="2.4" fill="none" opacity=".75" />
        <g transform={`translate(960 ${PTY_SIGN_Y + 30}) rotate(-6)`}>
          <text textAnchor="middle" fontFamily="Arial, Helvetica, sans-serif" fontWeight="800" fontSize="34" letterSpacing="3" fill="#fff" filter="url(#fGlow)">PATTAYA CITY</text>
          <text textAnchor="middle" fontFamily="Arial, Helvetica, sans-serif" fontWeight="800" fontSize="34" letterSpacing="3" fill="#fff">PATTAYA CITY</text>
        </g>
        {Array.from({ length: 12 }, (_, k) => <circle key={k} cx={820 + k * 40} cy={ridgeAt(...PTY_HILL, 820 + k * 40) + 40 + (k % 3) * 8} r="2" fill="#ffcf7a" />)}
      </g>
      <path d="M-420 440 C200 432 900 436 2020 444 L2020 520 L-420 520 Z" fill="url(#gSand)" />
      <g className="tj-near">
        <Palm x={90} y={480} h={250} lean={40} s={1.15} fill="#1d1320" />
        <Palm x={1500} y={480} h={230} lean={-35} s={1.1} fill="#1d1320" />
      </g>
    </>
  );
}

/** Painted art per province. focus = x of the landmark (phones centre the view on it); night = headlights on; day = light vignette. */
export type Art = { C: () => JSX.Element; focus: number; sky: string; night?: boolean; day?: boolean; /** r, g, b of a soft shade behind the words, in place of the dark edges (ThaiClassic.tsx) */ veil?: string; /** how strong the dark edges are, 0…1 (else 1, by day .6) */ edges?: number };
export const JOURNEY_ART: Record<string, Art> = {
  bangkok: { C: Bangkok, focus: 800, sky: 'linear-gradient(#24152c 0%, #6e3348 38%, #d77a5c 66%, #f6c08a 84%)' },
  pattaya: { C: Pattaya, focus: 960, sky: 'linear-gradient(#1b1736 0%, #5c3566 36%, #d3735e 64%, #f7b57d 82%)' },
  khaoyai: KHAO_YAI,
  huahin: HUA_HIN,
  chiangmai: CHIANG_MAI,
};

/** Gradients and filters the scenes use; render once per page. */
export function JourneyDefs() {
  const lg = (id: string, stops: [number, string, number?][], x2 = '0', y2 = '1') => (
    <linearGradient id={id} x1="0" y1="0" x2={x2} y2={y2}>
      {stops.map(([o, c, a], k) => <stop key={k} offset={o} stopColor={c} stopOpacity={a ?? 1} />)}
    </linearGradient>
  );
  const rg = (id: string, c: string, a: number) => (
    <radialGradient id={id}><stop offset="0" stopColor={c} stopOpacity={a} /><stop offset="1" stopColor={c} stopOpacity="0" /></radialGradient>
  );
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        {[1, 2, 3, 8].map((s) => <filter key={s} id={`fBlur${s}`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation={s} /></filter>)}
        <filter id="fGlow" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="6" /><feColorMatrix values="0 0 0 0 1  0 0 0 0 .85  0 0 0 0 .6  0 0 0 1 0" /></filter>
        {rg('gSunWarm', '#ffd39a', 0.75)}
        {rg('gMoon', '#dfe6ff', 0.35)}
        {rg('gGold', '#ffc766', 0.45)}
        {lg('gHazeWarm', [[0, '#f2a47a', 0], [1, '#f2a47a', 0.55]])}
        {lg('gMistNight', [[0, '#9fb0d6', 0], [0.55, '#9fb0d6', 0.22], [1, '#9fb0d6', 0]])}
        {lg('gPrang', [[0, '#4a2632'], [1, '#22101a']])}
        {lg('gRiverWarm', [[0, '#c9745e'], [0.4, '#6b3442'], [1, '#2a141e']])}
        {lg('gSeaDusk', [[0, '#c77a72'], [0.35, '#6a4a72'], [1, '#26223f']])}
        {lg('gHill', [[0, '#463049'], [0.5, '#2a1c30'], [1, '#160f1a']])}
        {lg('gPrangLit', [[0, '#ffb47a', 0], [1, '#ffc58f', 0.32]], '1', '0')}
        {lg('gSeaDay', [[0, '#0d3f7a'], [0.2, '#1462a3'], [0.55, '#1b8fbf'], [1, '#2bb5c6']])}
        {lg('gShallow', [[0, '#5fe0d4', 0], [0.6, '#6fe6d6', 0.55], [1, '#bff3e4', 0.85]])}
        {lg('gSandDay', [[0, '#efdcb6'], [1, '#c9a77a']])}
        {rg('gSunDay', '#fffbe6', 0.85)}
        {lg('gHillRim', [[0, '#ffb98a', 0], [0.3, '#ffb98a', 0.9], [0.7, '#ffb98a', 0.5], [1, '#ffb98a', 0]], '1', '0')}
        {lg('gSeaEve', [[0, '#e9a07c'], [0.3, '#9a5872'], [1, '#2c2142']])}
        {lg('gWetEve', [[0, '#8e5a64'], [1, '#4a3238']])}
        {lg('gSand', [[0, '#b58f6c'], [1, '#4a3528']])}
        {lg('gShoot', [[0, '#fff', 0], [1, '#fff', 0.95]], '1', '0')}
      </defs>
    </svg>
  );
}

/** A still picture of one province scene (for the CMS). Needs <JourneyDefs /> once on the page. */
export function JourneyScenePreview({ sceneKey }: { sceneKey: string }) {
  const art = JOURNEY_ART[sceneKey];
  if (!art) return null;
  return (
    <div style={{ background: art.sky, aspectRatio: '16 / 6', position: 'relative', overflow: 'hidden', borderRadius: 10 }}>
      <svg viewBox="0 0 1600 500" preserveAspectRatio="xMidYMax slice" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} aria-hidden="true">
        <art.C />
      </svg>
    </div>
  );
}

export default function ThaiJourney({ stops: given = DEFAULT_STOPS }: { stops?: JourneyStop[] }) {
  const STOPS = given.filter((s) => JOURNEY_ART[s.key]);
  const ref = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(0);
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    let raf = 0;
    const mq = matchMedia('(max-width: 600px)');
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (!ref.current) return; // band hidden (no scenes)
        const r = ref.current.getBoundingClientRect();
        setP(clamp(-r.top / (r.height - innerHeight)));
        setPhone(mq.matches);
      });
    };
    on();
    addEventListener('scroll', on, { passive: true });
    addEventListener('resize', on);
    return () => { removeEventListener('scroll', on); removeEventListener('resize', on); };
  }, []);

  const n = STOPS.length;
  if (!n) return null;
  const i = Math.min(n - 1, Math.floor(p * n));
  const local = clamp(p * n - i);
  const enter = clamp((p * n) / 0.35); // van drives in during the first part

  return (
    <section className="tj" ref={ref} style={{ height: `${60 + n * 100}vh` }}>
      <JourneyDefs />
      <div className="tj-stage">
        {STOPS.map((stop, k) => {
          const { C, sky, focus } = JOURNEY_ART[stop.key];
          const shift = k === i ? local : k < i ? 1 : 0; // parallax progress inside the scene
          // Phones: centre the landmark, and move the scenery less so it stays in view.
          const vbX = phone ? focus - 800 : 0;
          return (
            <div key={stop.key} className="tj-scene" style={{ opacity: k === i ? 1 : 0, background: sky }}>
              {Math.abs(k - i) <= 1 && (
                <svg viewBox={`${vbX} 0 1600 500`} preserveAspectRatio="xMidYMax slice" style={{ ['--s' as string]: phone ? shift * 0.35 : shift }}>
                  <C />
                </svg>
              )}
            </div>
          );
        })}
        <div className={`tj-vignette${JOURNEY_ART[STOPS[i].key].day ? ' day' : ''}`} />

        <div className="container tj-in">
          <div className="tj-copy">
            {STOPS.map((s, k) => (
              <div key={s.key} className={`tj-text ${k === i ? 'on' : ''}`}>
                {s.eyebrow && <span className="eyebrow"><i /> {s.eyebrow}</span>}
                <h2>{s.title}</h2>
                {s.desc && <p>{s.desc}</p>}
                {s.perks.length > 0 && <ul className="tj-perks">{s.perks.map((x) => <li key={x}>{x}</li>)}</ul>}
              </div>
            ))}
          </div>
        </div>

        <div className="tj-road" style={{ backgroundPositionX: `${p * 4000}px` }} />
        <div className="tj-van" style={{ transform: `translateX(calc(-50% + ${(1 - enter) * 70}vw))` }}>
          <span className="tj-beam" style={{ opacity: JOURNEY_ART[STOPS[i].key].night ? 1 : 0.12 }} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={IMG} alt="Toyota Alphard 40" />
        </div>

        <div className="tj-route">
          <div className="tj-line"><i style={{ width: `${p * 100}%` }} /><b style={{ left: `${p * 100}%` }} /></div>
          <div className="tj-stops">
            {STOPS.map((s, k) => (
              <span key={s.key} className={k <= i ? 'on' : ''}><em>{s.city}</em>{s.km && <small>{s.km}</small>}</span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
