'use client';

// Homepage: pinned "road trip through Thailand" band (styles: .tj-* in globals.css).
// The van stays on the road while painted scenery slides past in parallax layers:
// Bangkok (Wat Arun) → Pattaya (City sign on Pratumnak Hill) → Hua Hin (beach) → Chiang Mai (Doi Suthep).
// All scenery is drawn in code: smooth noise ridgelines, tree-crown canopies, haze between layers,
// soft blur for depth, animated water and twinkling stars. No photos, no licensing.
// On phones the view is re-centred on each scene's landmark so it is never cropped away.
// Which provinces show, their order and their text come from the CMS (setting "thai_journey");
// the painted art for each province is fixed here, keyed by the scene key.
import { useEffect, useRef, useState } from 'react';
import { DEFAULT_STOPS, type JourneyStop } from '@/lib/journey';

const IMG = '/vehicles/toyota-alphard-40/side.png';
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));


/* ---------------- procedural drawing helpers ---------------- */
type P = [number, number];
type Peak = [number, number, number];
function rng(seed: number) {
  // Hash the seed first: neighbouring small seeds would otherwise give near-identical first values.
  let s = (Math.abs(Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b)) % 2147483646) + 1;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  next(); next();
  return next;
}
function noise(seed: number) {
  const r = rng(seed);
  const w = Array.from({ length: 5 }, (_, k) => ({ f: (0.0018 + r() * 0.0016) * Math.pow(2.15, k), a: Math.pow(0.52, k) * (0.7 + r() * 0.6), p: r() * 6.283 }));
  return (x: number) => w.reduce((s, q) => s + q.a * Math.sin(x * q.f + q.p), 0) / 1.9;
}
/** Catmull-Rom through the points → smooth cubic Bézier path. */
function smooth(pts: P[], close = false) {
  const f = (n: number) => n.toFixed(1);
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    d += ` C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return close ? d + ' Z' : d;
}
/** Height of a ridge at x (same formula ridge() draws). */
function ridgeAt(seed: number, base: number, amp: number, peaks: Peak[], x: number) {
  let y = base - amp * noise(seed)(x);
  for (const [px, ph, pw] of peaks) y -= ph * Math.exp(-((x - px) ** 2) / (2 * pw * pw));
  return y;
}
/** Mountain ridge: layered noise + optional named peaks, closed to the bottom. */
function ridge(seed: number, base: number, amp: number, peaks: Peak[] = [], step = 16, bottom = 520) {
  const pts: P[] = [];
  for (let x = -420; x <= 2020; x += step) pts.push([x, ridgeAt(seed, base, amp, peaks, x)]);
  return `${smooth(pts)} L2020 ${bottom} L-420 ${bottom} Z`;
}
/** Forest canopy: a run of rounded tree crowns of random width/height on top of a gentle ridge. */
function canopy(seed: number, base: number, crown: number, hill = 18, bottom = 520) {
  const r = rng(seed), n = noise(seed + 7);
  const pts: P[] = [];
  let x = -420;
  while (x < 2020) {
    const w = 18 + r() * 34, h = crown * (0.45 + r() * 0.75);
    for (let k = 0; k <= 4; k++) {
      const u = k / 4, xx = x + u * w;
      pts.push([xx, base - hill * n(xx) - h * Math.sin(Math.PI * u) ** 0.7]);
    }
    x += w * 0.92;
  }
  return `${smooth(pts)} L2020 ${bottom} L-420 ${bottom} Z`;
}
/**
 * Wat Arun prang, closer to the real one: a wide stepped terrace base, then a tall body that tapers
 * in straight facets (slightly convex), a crown ring and a fine spire. Clean silhouette, no tier lines.
 */
function prangPath(cx: number, base: number, h: number, w: number) {
  const f = (n: number) => n.toFixed(1);
  const b0 = base - h * 0.15, bt = base - h * 0.84; // body bottom / top
  const rb = w * 0.3, re = w * 0.04, L = b0 - bt;
  const half = (s: 1 | -1) => {
    const X = (k: number) => f(cx + s * w * k);
    const steps = [[X(0.5), f(base)], [X(0.5), f(base - h * 0.045)], [X(0.43), f(base - h * 0.045)], [X(0.43), f(base - h * 0.095)], [X(0.36), f(base - h * 0.095)], [X(0.36), f(base - h * 0.15)], [X(0.3), f(b0)]];
    // Straight facets: steep lower body, then two breaks toward the crown.
    const body = [[f(cx + s * rb * 0.9), f(b0 - L * 0.42)], [f(cx + s * rb * 0.55), f(b0 - L * 0.76)], [f(cx + s * re), f(bt)]];
    const spire = [[X(0.055), f(bt)], [X(0.055), f(bt - h * 0.018)], [X(0.016), f(bt - h * 0.04)], [X(0.012), f(base - h * 0.95)]];
    return { steps, body, spire };
  };
  const l = half(-1), r = half(1);
  const j = (pts: string[][]) => pts.map((p) => p.join(' ')).join(' L');
  return `M${j([...l.steps, ...l.body, ...l.spire])} L${f(cx)} ${f(base - h)}`
    + ` L${j([...r.steps, ...r.body, ...r.spire].reverse())} Z`;
}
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
/** Palm tree: curved tapered trunk + drooping leaf blades. */
function Palm({ x, y, h, lean, s = 1, fill }: { x: number; y: number; h: number; lean: number; s?: number; fill: string }) {
  const top: P = [x + lean, y - h];
  const trunk = `M${x - 7 * s} ${y} Q${x + lean * 0.35 - 4 * s} ${y - h * 0.55} ${top[0] - 2.5 * s} ${top[1]} L${top[0] + 2.5 * s} ${top[1]} Q${x + lean * 0.35 + 4 * s} ${y - h * 0.55} ${x + 7 * s} ${y} Z`;
  const leaves = [-168, -140, -115, -85, -62, -35, -10, 12].map((a, i) => {
    const rad = (a * Math.PI) / 180, len = (70 + (i % 3) * 18) * s;
    const tip: P = [top[0] + Math.cos(rad) * len, top[1] + Math.sin(rad) * len * 0.55 + len * 0.45];
    const mid: P = [top[0] + Math.cos(rad) * len * 0.55, top[1] + Math.sin(rad) * len * 0.5 - 8 * s];
    return `M${top[0]} ${top[1]} Q${mid[0]} ${mid[1] - 7 * s} ${tip[0]} ${tip[1]} Q${mid[0]} ${mid[1] + 7 * s} ${top[0]} ${top[1]} Z`;
  });
  return <g fill={fill}><path d={trunk} />{leaves.map((d, i) => <path key={i} d={d} />)}</g>;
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
/** Four-point sparkle star. */
const SPARK = 'M0 -1 C0.08 -0.25 0.25 -0.08 1 0 C0.25 0.08 0.08 0.25 0 1 C-0.08 0.25 -0.25 0.08 -1 0 C-0.25 -0.08 -0.08 -0.25 0 -1 Z';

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
/** The top edge of a ridge only (for rim light). */
function ridgeLine(seed: number, base: number, amp: number, peaks: Peak[], x0: number, x1: number) {
  const pts: P[] = [];
  for (let x = x0; x <= x1; x += 16) pts.push([x, ridgeAt(seed, base, amp, peaks, x)]);
  return smooth(pts);
}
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

/* Hua Hin by day: clear sky, cumulus clouds, deep-to-turquoise sea, white sand,
   and a minimal wooden pier that runs straight away from the viewer into the sea. */
const VP: P = [840, 300]; // vanishing point on the horizon
/** Project a point drawn at depth 1 (near) to depth z. */
const pj = (x: number, y: number, z: number): P => [VP[0] + (x - VP[0]) / z, VP[1] + (y - VP[1]) / z];
const pts = (a: P[]) => a.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L');
const PIER = { l: 260, r: 400, deck: 510, z1: 1, z2: 8 };
function Pier() {
  const { l, r, deck, z1, z2 } = PIER;
  const zs = (step: number) => Array.from({ length: Math.round((z2 - z1) / step) + 1 }, (_, k) => z1 + k * step);
  return (
    <g>
      {zs(1).flatMap((z) => [l + 8, r - 8].map((x) => {
        const [a, b] = [pj(x, deck + 8, z), pj(x, deck + 90, z)];
        return <path key={`p${x}${z}`} d={`M${a[0] - 3 / z} ${a[1]} L${a[0] + 3 / z} ${a[1]} L${b[0] + 3 / z} ${b[1]} L${b[0] - 3 / z} ${b[1]} Z`} fill="#5a4334" opacity=".8" />;
      }))}
      <path d={`M${pts([pj(r, deck, z1), pj(r, deck + 10, z1), pj(r, deck + 10, z2), pj(r, deck, z2)])} Z`} fill="#7a5c45" />
      <path d={`M${pts([pj(l, deck, z1), pj(r, deck, z1), pj(r, deck, z2), pj(l, deck, z2)])} Z`} fill="url(#gDeck)" />
      {[l, r].map((x) => (
        <g key={`rail${x}`} stroke="#f7f3ec" strokeLinecap="round">
          {zs(1).map((z) => <path key={z} d={`M${pts([pj(x, deck, z), pj(x, deck - 30, z)])}`} strokeWidth={Math.max(0.6, 2.2 / z)} />)}
          <path d={`M${pts([pj(x, deck - 30, z1), pj(x, deck - 30, z2)])}`} strokeWidth="1.8" />
        </g>
      ))}
    </g>
  );
}
function Cloud({ x, y, s }: { x: number; y: number; s: number }) {
  const blobs: [number, number, number][] = [[-62, 0, 34], [-22, -24, 44], [28, -16, 40], [66, 0, 28]];
  const shape = (dy: number, fill: string) => (
    <g fill={fill} transform={`translate(0 ${dy})`}>
      {blobs.map(([bx, by, br], k) => <circle key={k} cx={bx} cy={by} r={br} />)}
      <rect x="-96" y="-4" width="190" height="22" rx="11" />
    </g>
  );
  return <g transform={`translate(${x} ${y}) scale(${s})`}>{shape(8, '#c9dcec')}{shape(0, '#fff')}</g>;
}
/** Daytime sea: deep blue horizon to clear turquoise shallows, swell lines that widen with distance, sun glitter. */
const SWELLS = Array.from({ length: 12 }, (_, k) => {
  const t = (k + 1) / 12, r = rng(k + 611);
  return { y: 300 + 140 * t ** 1.7, t, ph: r() * 6, off: r() * 300 };
});
const GLITTER = Array.from({ length: 46 }, (_, k) => {
  const r = rng(k + 701), y = 304 + r() ** 1.4 * 120;
  return { x: 1280 + (r() - 0.5) * (40 + (y - 300) * 2.2), y, s: 2 + r() * 4 * ((y - 280) / 140), d: -r() * 3, t: 1.4 + r() * 1.8 };
});
function SeaDay() {
  return (
    <g>
      <rect x="-420" y="300" width="2440" height="150" fill="url(#gSeaDay)" />
      <rect x="-420" y="380" width="2440" height="70" fill="url(#gShallow)" />
      <rect x="-420" y="296" width="2440" height="8" fill="#e8f4fb" opacity=".45" filter="url(#fBlur2)" />
      <g className="tj-swell" fill="none" stroke="#fff" strokeLinecap="round">
        {SWELLS.map((s, k) => (
          <path key={k} d={smooth(Array.from({ length: 36 }, (_, j): P => [-420 + j * 72, s.y + Math.sin(j * 0.9 + s.ph) * (0.6 + s.t * 2.2)]))}
            strokeWidth={0.5 + s.t * 1.8} opacity={0.1 + s.t * 0.22} strokeDasharray={`${30 + s.t * 120} ${50 + s.t * 160}`} strokeDashoffset={s.off}
            style={{ animationDelay: `${-k * 0.7}s` }} />
        ))}
      </g>
      <g>
        {GLITTER.map((g, k) => (
          <g key={k} transform={`translate(${g.x.toFixed(1)} ${g.y.toFixed(1)})`}>
            <path className="tj-spark" d={SPARK} fill="#fff" style={{ ['--sz' as string]: g.s, animationDelay: `${g.d}s`, animationDuration: `${g.t}s` }} />
          </g>
        ))}
      </g>
    </g>
  );
}
const HH_CLOUDS: [number, number, number][] = [[260, 120, 1.1], [700, 70, 0.7], [1080, 150, 0.9], [1480, 100, 1.2], [-80, 60, 0.8], [1850, 140, 0.9]];
function HuaHin() {
  return (
    <>
      <circle cx="1280" cy="70" r="240" fill="url(#gSunDay)" />
      <circle cx="1280" cy="70" r="26" fill="#fffdf2" />
      <g className="tj-far tj-clouds" filter="url(#fBlur1)" opacity=".95">
        {HH_CLOUDS.map(([x, y, s], k) => <Cloud key={k} x={x} y={y} s={s} />)}
      </g>
      <SeaDay />
      <g className="tj-far">
        <path d="M1130 297 L1142 266 L1142 297 Z M1144 297 L1144 270 L1158 297 Z" fill="#fff" opacity=".9" />
        <path d="M1122 298 L1166 298 L1160 303 L1128 303 Z" fill="#2c3e50" opacity=".6" />
      </g>
      <g className="tj-gulls" stroke="#2b3440" strokeWidth="2" fill="none" strokeLinecap="round">
        <path d="M980 190 q8 -8 16 0 q8 -8 16 0" /><path d="M1040 166 q6 -6 12 0 q6 -6 12 0" /><path d="M930 214 q5 -5 10 0 q5 -5 10 0" />
      </g>
      <g className="tj-surf">
        {[0, 1, 2].map((k) => (
          <path key={k} d={`${smooth(Array.from({ length: 32 }, (_, j): P => [-420 + j * 80, 426 + k * 7 + Math.sin(j * 1.1 + k * 2) * 2.5]))} L2060 ${432 + k * 7} L-420 ${432 + k * 7} Z`} fill="#fff" opacity={0.6 - k * 0.17} style={{ animationDelay: `${k * -1.4}s` }} />
        ))}
      </g>
      <path d="M-420 444 C200 438 900 442 2020 446 L2020 520 L-420 520 Z" fill="url(#gSandDay)" />
      <path d="M-420 444 C200 438 900 442 2020 446 L2020 452 C900 448 200 444 -420 450 Z" fill="#b9c8bd" opacity=".55" />
      <g className="tj-mid"><Pier /></g>
      <g className="tj-near">
        <Palm x={1500} y={495} h={290} lean={-60} s={1.25} fill="#2f5a32" />
        <Palm x={1620} y={500} h={230} lean={-30} s={1.05} fill="#264a29" />
        <Palm x={60} y={495} h={250} lean={45} s={1.1} fill="#2a502c" />
      </g>
    </>
  );
}

/* Chiang Mai at night: twinkling sky, moon, misty ridges, Doi Suthep chedi glowing on the summit */
const CM_RIDGE: [number, number, number, Peak[]] = [113, 340, 40, [[1080, 110, 170]]];
const CM_TOP = ridgeAt(...CM_RIDGE, 1080);
const STARS = Array.from({ length: 160 }, (_, k) => { const r = rng(k + 91); return { x: -200 + r() * 2000, y: -300 + r() * 560, r: r() < 0.15 ? 2.6 : 1.1 + r() * 1.1, d: -r() * 5, t: 2 + r() * 3 }; });
const SPARKS = Array.from({ length: 22 }, (_, k) => { const r = rng(k + 401); return { x: -100 + r() * 1800, y: -260 + r() * 480, s: 9 + r() * 9, d: -r() * 4, t: 2.4 + r() * 2.2 }; });
function ChiangMai() {
  return (
    <>
      <g className="tj-far">
        {STARS.map((s, k) => <circle key={k} className="tj-star" cx={s.x} cy={s.y} r={s.r} fill="#fff" style={{ animationDelay: `${s.d}s`, animationDuration: `${s.t}s` }} />)}
        {SPARKS.map((s, k) => (
          <g key={k} transform={`translate(${s.x} ${s.y})`}>
            <path className="tj-spark" d={SPARK} fill="#fff" style={{ ['--sz' as string]: s.s, animationDelay: `${s.d}s`, animationDuration: `${s.t}s` }} />
          </g>
        ))}
        <path className="tj-shoot" d="M0 0 L140 46" stroke="url(#gShoot)" strokeWidth="2" strokeLinecap="round" />
        <path className="tj-shoot tj-shoot2" d="M0 0 L120 40" stroke="url(#gShoot)" strokeWidth="1.6" strokeLinecap="round" />
      </g>
      <circle cx="1240" cy="120" r="120" fill="url(#gMoon)" />
      <circle cx="1240" cy="120" r="22" fill="#f3f0e3" />
      <g className="tj-far" filter="url(#fBlur2)"><path d={ridge(101, 260, 70, [[500, 60, 180]])} fill="#2a3756" /></g>
      <rect x="-420" y="250" width="2440" height="110" fill="url(#gMistNight)" className="tj-mist" />
      <g className="tj-mid">
        <path d={ridge(...CM_RIDGE)} fill="#18213a" />
        <g transform={`translate(1080 ${CM_TOP + 4})`}>
          <circle r="70" fill="url(#gGold)" />
          <rect x="-30" y="-6" width="60" height="10" fill="#c9923a" />
          <path d="M-22 -6 C-24 -40 -10 -52 0 -54 C10 -52 24 -40 22 -6 Z" fill="#e2ad4c" />
          <path d="M-4 -54 C-2 -80 -1 -100 0 -116 C1 -100 2 -80 4 -54 Z" fill="#f0c463" />
        </g>
        {Array.from({ length: 40 }, (_, k) => { const r = rng(k + 131); return <circle key={k} cx={-100 + r() * 1800} cy={400 + r() * 30} r={1.2 + r() * 1.3} fill="#ffcf7a" opacity={0.5 + r() * 0.5} />; })}
      </g>
      <g className="tj-near"><path d={canopy(121, 440, 30, 10)} fill="#0b1020" /></g>
    </>
  );
}

/** Painted art per province. focus = x of the landmark (phones centre the view on it); night = headlights on; day = light vignette. */
type Art = { C: () => JSX.Element; focus: number; sky: string; night?: boolean; day?: boolean };
export const JOURNEY_ART: Record<string, Art> = {
  bangkok: { C: Bangkok, focus: 800, sky: 'linear-gradient(#24152c 0%, #6e3348 38%, #d77a5c 66%, #f6c08a 84%)' },
  pattaya: { C: Pattaya, focus: 960, sky: 'linear-gradient(#1b1736 0%, #5c3566 36%, #d3735e 64%, #f7b57d 82%)' },
  huahin: { C: HuaHin, focus: 640, sky: 'linear-gradient(#2a6db3 0%, #4f9bd6 35%, #9fd0ee 62%, #e3f3f8 80%)', day: true },
  chiangmai: { C: ChiangMai, focus: 1080, sky: 'linear-gradient(#03050c 0%, #0b1230 45%, #1d2a4a 72%, #33405f 86%)', night: true },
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
        {lg('gDeck', [[0, '#9c7652'], [1, '#c79d6f']])}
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
