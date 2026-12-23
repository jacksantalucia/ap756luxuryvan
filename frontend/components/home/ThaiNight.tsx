'use client';

// Thai Journey in the colours of the homepage hero: one night drive in black and red (styles: components/home/thaiNight.css).
// Shown at /lab/journey. The layout is that of ThaiJourney.tsx (big van right of centre, words on the left, a scene per
// province that fades into the next); the scenes are repainted as night views with the hero's palette (skyline.ts).
//
// The van and the motion are in JourneyVan.tsx. Each frame only moves finished layers (transform and opacity), never redraws them.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_STOPS, type JourneyStop } from '@/lib/journey';
import { JourneyVan, clamp, driveIn, ease, mix, runDrive, travelled } from './JourneyVan';
import { Palm, SPARK, canopy, pj as project, prangPath, ridge, ridgeAt as ridgeY, ridgeLine, rng, smooth, type P } from './journeyDraw';
import './thaiNight.css';


const INK = '#0a070a'; // nearest silhouettes
const WARM = '#ffdcae', AMBER = '#f0b565', RED = '#e02438', ROSE = '#ff5a68';

/* ---------------- drawing (viewBox 1600×520, the road begins at y=500) ---------------- */
/** The server and the browser differ in the last digits of sin and exp: round every number that lands in the markup. */
const f1 = (v: number) => Math.round(v * 10) / 10;
const pj = (x: number, y: number, z: number): P => { const [a, b] = project(x, y, z); return [f1(a), f1(b)]; };
const ridgeAt = (...a: Parameters<typeof ridgeY>) => f1(ridgeY(...a));
const box = (x: number, y: number, w: number, h: number) => `M${x.toFixed(1)} ${y.toFixed(1)}h${w.toFixed(1)}v${h.toFixed(1)}h${(-w).toFixed(1)}Z`;

/** A row of towers: bodies, lit windows (warm, a few red) and beacons, each as one path. No tower stands inside `gap`. */
function city(seed: number, base: number, count: number, low: number, high: number, lit: number, gap?: P) {
  let body = '', warm = '', red = '';
  const beacons: P[] = [];
  const step = 2440 / count;
  for (let k = 0; k < count; k++) {
    const r = rng(seed + k);
    const w = step * (0.5 + r() * 0.42), h = low + (high - low) * r() ** 1.8, x = -420 + k * step + r() * step * 0.2, y = base - h;
    if (gap && x + w > gap[0] && x < gap[1]) continue;
    body += box(x, y, w, h + 4);
    if (r() < 0.4) body += box(x + w * 0.22, y - h * 0.1, w * 0.56, h * 0.1 + 1);
    if (h > (low + high) * 0.5) { body += box(x + w / 2 - 0.8, y - h * 0.24, 1.6, h * 0.24); beacons.push([x + w / 2, y - h * 0.24]); }
    const cols = Math.max(2, Math.floor(w / 8)), cw = (w - 6) / cols;
    for (let cy = y + 7; cy < base - 6; cy += 8) for (let c = 0; c < cols; c++) {
      if (r() > lit) continue;
      const b = box(x + 3 + c * cw + 1, cy, cw - 2.6, 2.6);
      if (r() < 0.12) red += b; else warm += b;
    }
  }
  return { body, warm, red, beacons };
}
function City({ c, fill, glow = 0.7 }: { c: ReturnType<typeof city>; fill: string; glow?: number }) {
  return (
    <g>
      <path d={c.body} fill={fill} />
      <path d={c.warm} fill={WARM} opacity={glow} />
      <path d={c.red} fill={ROSE} opacity={glow} />
      {c.beacons.map(([x, y], k) => <g key={k} transform={`translate(${f1(x)} ${f1(y)})`}><circle r="7" fill="url(#nRed)" /><circle r="1.6" fill={ROSE} /></g>)}
    </g>
  );
}
/** Short strokes of light lying on water; wider and stronger towards the viewer. */
function Glints({ seed, y, h, x, spread, color, n = 26, op = 0.5 }: { seed: number; y: number; h: number; x: number; spread: number; color: string; n?: number; op?: number }) {
  return (
    <g stroke={color} strokeLinecap="round">
      {Array.from({ length: n }, (_, k) => {
        const r = rng(seed + k), t = r() ** 0.8, len = 8 + 46 * t * (0.4 + r());
        const cx = x + (r() - 0.5) * spread * (0.35 + t);
        const yy = f1(y + 3 + t * (h - 8));
        return <line key={k} x1={f1(cx - len / 2)} x2={f1(cx + len / 2)} y1={yy} y2={yy} strokeWidth={f1(0.8 + t * 1.5)} opacity={(op * (0.35 + r() * 0.65)).toFixed(2)} />;
      })}
    </g>
  );
}
const Sea = ({ y, h, id }: { y: number; h: number; id: string }) => <rect x="-420" y={y} width="2440" height={h} fill={`url(#${id})`} />;
const Glow = ({ x, y, rx, ry, id = 'nRed', op = 1 }: { x: number; y: number; rx: number; ry: number; id?: string; op?: number }) => <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={`url(#${id})`} opacity={op} />;

/** One layer of a scene. d = how far it moves next to the landmark's layer (0 = stands still); fx = a CSS animation of the whole layer. */
type Layer = { d: number; fx?: string; node: ReactNode };

/* Bangkok: Wat Arun under floodlights, the river in front of the city */
const PRANGS: [number, number, number, number][] = [[575, 432, 122, 52], [1025, 432, 122, 52], [672, 434, 176, 73], [928, 434, 176, 73], [800, 436, 366, 156]];
function LitPrang({ cx, b, h, w }: { cx: number; b: number; h: number; w: number }) {
  const d = prangPath(cx, b, h, w), id = `np${cx}`, foot = b - h * 0.15, ny = foot - h * 0.18, nw = w * 0.09, nh = h * 0.07;
  return (
    <g>
      <clipPath id={id}><path d={d} /></clipPath>
      <path d={d} fill="url(#nPrang)" />
      <g clipPath={`url(#${id})`}>
        <rect x={cx - w / 2} y={b - h} width={w * 0.42} height={h} fill="url(#nShade)" />
        <ellipse cx={cx} cy={b} rx={w * 0.56} ry={h * 0.3} fill="url(#nWarm)" opacity=".85" />
        <ellipse cx={cx + w * 0.06} cy={b - h * 0.82} rx={w * 0.2} ry={h * 0.12} fill="url(#nWarm)" opacity=".45" />
      </g>
      <path d={d} fill="none" stroke="url(#nEdge)" strokeWidth="1.3" />
      <path d={`M${cx - nw / 2} ${ny} V${ny - nh * 0.6} Q${cx} ${ny - nh * 1.25} ${cx + nw / 2} ${ny - nh * 0.6} V${ny} Z`} fill="#1c080d" opacity=".8" />
    </g>
  );
}
const bangkok = (): Layer[] => {
  const back = city(900, 436, 40, 70, 250, 0), front = city(300, 436, 34, 40, 190, 0.42);
  return [
    { d: 0, node: <Glow x={800} y={430} rx={760} ry={330} op={0.62} /> },
    { d: 0.3, node: <path d={back.body} fill="#3d0f1a" opacity=".8" filter="url(#nBlur2)" /> },
    { d: 0.5, node: <City c={front} fill="#1a0b11" glow={0.62} /> },
    { d: 0, node: <Sea y={434} h={86} id="nRiver" /> },
    {
      d: 1, node: (
        <>
          <Glow x={800} y={424} rx={360} ry={170} id="nWarm" op={0.42} />
          {PRANGS.map(([cx, b, h, w]) => <LitPrang key={cx} cx={cx} b={b} h={h} w={w} />)}
          <rect x="490" y="431" width="620" height="7" rx="2" fill="#2a1013" />
          {Array.from({ length: 21 }, (_, k) => <circle key={k} cx={505 + k * 29.5} cy="433" r="1.8" fill={WARM} />)}
          <g transform="translate(0 874) scale(1 -1)" filter="url(#nBlur3)" opacity=".4">
            {PRANGS.map(([cx, b, h, w]) => <path key={cx} d={prangPath(cx, b, h, w)} fill="url(#nPrang)" />)}
          </g>
        </>
      ),
    },
    { d: 1, fx: 'shim', node: <><Glints seed={20} y={438} h={64} x={800} spread={620} color={AMBER} n={34} op={0.6} /><Glints seed={70} y={438} h={64} x={300} spread={1200} color={ROSE} n={26} op={0.35} /></> },
  ];
};

/* Pattaya at last light: the sun half sunk in the bay (its text promises the sunset), the sign on Pratumnak hill coming on */
type Peak = [number, number, number];
const BAY = 312; // the sea's horizon, high enough to stay in sight above the van's roof
const SUN = 676, SIGN = 975;
const PTY_HILL: [number, number, number, Peak[]] = [141, 384, 3, [[SIGN, 138, 130], [1290, 84, 150]]];
const pattaya = (): Layer[] => {
  const town = city(1500, BAY + 2, 50, 26, 132, 0.5, [SUN - 105, SUN + 130]), sign = ridgeAt(...PTY_HILL, SIGN) + 33;
  return [
    { d: 0.15, node: <><Glow x={SUN} y={BAY} rx={900} ry={330} op={0.85} /><Glow x={SUN} y={BAY} rx={430} ry={170} id="nLast" /><circle cx={SUN} cy={BAY - 8} r="52" fill="url(#nSun)" /></> },
    { d: 0.3, node: <g fill="#ff7a55" filter="url(#nBlur3)">{[[640, 232, 230, 4, 0.34], [860, 206, 250, 5, 0.26], [470, 188, 210, 4, 0.2], [1090, 244, 200, 4, 0.22], [700, 268, 170, 3, 0.42]].map(([x, y, rx, ry, op], k) => <ellipse key={k} cx={x} cy={y} rx={rx} ry={ry} opacity={op} />)}</g> },
    { d: 0.45, node: <City c={town} fill="#1f0c13" glow={0.7} /> },
    { d: 0, node: <Sea y={BAY} h={520 - BAY} id="nBay" /> },
    { d: 0.15, fx: 'shim', node: <><Glow x={SUN} y={BAY + 4} rx={300} ry={24} id="nLast" op={0.9} /><Glints seed={140} y={BAY} h={140} x={SUN} spread={190} color="#ffb27d" n={60} op={0.85} /><Glints seed={260} y={BAY + 2} h={140} x={700} spread={1900} color={ROSE} n={48} op={0.32} /></> },
    {
      d: 1, node: (
        <>
          <path d={ridge(...PTY_HILL, 14, 520)} fill="url(#nHill)" />
          <path d={ridgeLine(...PTY_HILL, 690, 1500)} stroke="url(#nRim)" strokeWidth="2" fill="none" />
          <Glow x={SIGN} y={sign - 8} rx={230} ry={90} op={0.75} />
          <g transform={`translate(${SIGN} ${f1(sign)}) rotate(-5)`} fontFamily="Arial, Helvetica, sans-serif" fontWeight="800" fontSize="30" letterSpacing="2.4" textAnchor="middle">
            <text fill={RED} stroke={RED} strokeWidth="5" filter="url(#nBlur6)">PATTAYA CITY</text>
            <text fill="#fff4ee">PATTAYA CITY</text>
          </g>
          {Array.from({ length: 13 }, (_, k) => { const x = 850 + k * 42, y = f1(ridgeAt(...PTY_HILL, x) + 46 + (k % 3) * 9); return <g key={k}><circle cx={x} cy={y} r="8" fill="url(#nWarm)" opacity=".6" /><circle cx={x} cy={y} r="1.7" fill={WARM} /></g>; })}
        </>
      ),
    },
    { d: 1.9, node: <><Palm x={150} y={510} h={300} lean={40} s={1.15} fill={INK} /><Palm x={1470} y={510} h={260} lean={-35} s={1.1} fill={INK} /><path d={canopy(171, 492, 13, 4)} fill={INK} /></> },
  ];
};

/* Hua Hin: a lamp-lit pier that leads to the moon over the sea */
const pts = (a: P[]) => a.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L');
function NightPier() {
  const l = 250, r = 400, deck = 512, zs = [1, 1.6, 2.4, 3.4, 4.8, 6.6, 9];
  return (
    <g>
      {zs.flatMap((z) => [l + 8, r - 8].map((x) => { const a = pj(x, deck + 6, z), b = pj(x, deck + 96, z), w = f1(3.4 / z); return <path key={`${x}${z}`} d={`M${a[0] - w} ${a[1]}H${a[0] + w}V${b[1]}H${a[0] - w}Z`} fill="#120a0d" />; }))}
      <path d={`M${pts([pj(r, deck, 1), pj(r, deck + 11, 1), pj(r, deck + 11, 9), pj(r, deck, 9)])}Z`} fill="#1a0d10" />
      <path d={`M${pts([pj(l, deck, 1), pj(r, deck, 1), pj(r, deck, 9), pj(l, deck, 9)])}Z`} fill="url(#nDeck)" />
      {[l, r].map((x) => <path key={x} d={`M${pts([pj(x, deck - 30, 1), pj(x, deck - 30, 9)])}`} stroke="#a8604a" strokeWidth="1.4" opacity=".8" />)}
      {[...zs].reverse().flatMap((z) => [l, r].map((x) => {
        const a = pj(x, deck, z), b = pj(x, deck - 74, z);
        return (
          <g key={`l${x}${z}`}>
            <ellipse cx={a[0]} cy={a[1]} rx={62 / z} ry={17 / z} fill="url(#nWarm)" opacity=".75" />
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#4a231f" strokeWidth={2.6 / z} />
            <circle cx={b[0]} cy={b[1]} r={34 / z} fill="url(#nWarm)" />
            <circle cx={b[0]} cy={b[1]} r={4.6 / z + 0.5} fill="#fff0d8" />
          </g>
        );
      }))}
    </g>
  );
}
const MOON: P = [905, 158];
const huahin = (): Layer[] => [
  { d: 0.15, node: <><Glow x={MOON[0]} y={MOON[1]} rx={520} ry={360} op={0.72} /><Glow x={MOON[0]} y={MOON[1]} rx={150} ry={150} id="nWarm" op={0.55} /><circle cx={MOON[0]} cy={MOON[1]} r="46" fill="url(#nMoon)" /></> },
  { d: 0.3, node: <g fill="#1a0a10" filter="url(#nBlur3)">{[[760, 196, 250, 9], [1010, 178, 190, 6], [1240, 122, 230, 8], [420, 118, 220, 7], [980, 224, 340, 8]].map(([x, y, rx, ry], k) => <ellipse key={k} cx={x} cy={y} rx={rx} ry={ry} opacity={0.62} />)}</g> },
  { d: 0, node: <Sea y={300} h={220} id="nSea" /> },
  { d: 0.15, fx: 'shim', node: <><Glow x={MOON[0]} y={304} rx={260} ry={26} op={0.8} /><Glints seed={210} y={301} h={150} x={MOON[0]} spread={230} color="#ffc3a4" n={64} op={0.8} /><Glints seed={320} y={304} h={150} x={800} spread={1900} color={ROSE} n={46} op={0.22} /></> },
  { d: 0.45, node: <path d="M1196 298l11-34v34zM1209 298v-29l13 29zM1186 299h46l-6 6h-32z" fill={INK} /> },
  { d: 0, node: <><path d="M-420 452 C200 445 900 449 2020 454 L2020 520 L-420 520 Z" fill="url(#nBeach)" /><path d={smooth(Array.from({ length: 32 }, (_, j): P => [-420 + j * 80, 450 + Math.sin(j * 1.1) * 2.4]))} stroke="#ffb9a0" strokeWidth="1.6" fill="none" opacity=".34" /></> },
  { d: 1, node: <NightPier /> },
  { d: 1.9, node: <><Palm x={1480} y={512} h={300} lean={-60} s={1.25} fill={INK} /><Palm x={1610} y={512} h={240} lean={-30} s={1.05} fill={INK} /><Palm x={60} y={512} h={260} lean={45} s={1.1} fill={INK} /><path d={canopy(191, 494, 11, 3)} fill={INK} /></> },
];

/* Chiang Mai: Doi Suthep's golden chedi on the summit, mist between the ridges */
const CM_RIDGE: [number, number, number, Peak[]] = [113, 346, 40, [[1080, 118, 170]]];
const starsAt = (seed: number, n: number) => Array.from({ length: n }, (_, k) => { const r = rng(seed + k); return <circle key={k} cx={(-300 + r() * 2200).toFixed(1)} cy={(-240 + r() * 520).toFixed(1)} r={(0.7 + r() ** 3 * 1.7).toFixed(2)} fill={r() < 0.25 ? '#ffc3a4' : '#fff1e8'} opacity={(0.35 + r() * 0.6).toFixed(2)} />; });
const sparksAt = (seed: number, n: number) => Array.from({ length: n }, (_, k) => { const r = rng(seed + k); return <path key={k} d={SPARK} fill="#fff6ee" transform={`translate(${(-100 + r() * 1800).toFixed(1)} ${(-200 + r() * 400).toFixed(1)}) scale(${(5 + r() * 6).toFixed(1)})`} />; });
const chiangmai = (): Layer[] => {
  const top = ridgeAt(...CM_RIDGE, 1080);
  return [
    { d: 0, node: <Glow x={1080} y={360} rx={780} ry={280} op={0.5} /> },
    { d: 0.08, node: <>{starsAt(500, 90)}</> },
    { d: 0.08, fx: 'tw', node: <>{starsAt(700, 60)}{sparksAt(810, 9)}</> },
    { d: 0.08, fx: 'tw2', node: <>{starsAt(1100, 60)}{sparksAt(860, 9)}</> },
    { d: 0.3, node: <path d={ridge(101, 268, 70, [[500, 60, 180]])} fill="#3a101b" filter="url(#nBlur2)" /> },
    { d: 0.5, fx: 'mist', node: <rect x="-420" y="250" width="2440" height="150" fill="url(#nMist)" /> },
    {
      d: 1, node: (
        <>
          <path d={ridge(...CM_RIDGE)} fill="url(#nHill)" />
          <path d={ridgeLine(...CM_RIDGE, 700, 1460)} stroke="url(#nRim)" strokeWidth="1.8" fill="none" opacity=".8" />
          <g transform={`translate(1080 ${f1(top + 5)}) scale(1.3)`}>
            <circle cy="-30" r="150" fill="url(#nWarm)" opacity=".6" />
            <path d="M-40 6 H40 V0 H-40 Z M-32 0 H32 V-7 H-32 Z" fill="#a8682f" />
            <path d="M-23 -7 C-25 -40 -10 -52 0 -54 C10 -52 25 -40 23 -7 Z" fill="url(#nGold)" />
            <path d="M-4.5 -53 C-2.2 -80 -1 -100 0 -118 C1 -100 2.2 -80 4.5 -53 Z" fill="#ffd894" />
          </g>
          <path d={smooth(Array.from({ length: 22 }, (_, k): P => { const x = 1080 - k * 17; return [x + Math.sin(k * 0.9) * 16, ridgeAt(...CM_RIDGE, x) + 16 + k * 4.4]; }))} stroke={AMBER} strokeWidth="1.8" strokeDasharray="1 11" strokeLinecap="round" fill="none" opacity=".85" />
          {Array.from({ length: 56 }, (_, k) => { const r = rng(k + 131); return <circle key={k} cx={(-100 + r() * 1800).toFixed(1)} cy={(418 + r() * 34).toFixed(1)} r={(1 + r() * 1.3).toFixed(2)} fill={r() < 0.2 ? ROSE : WARM} opacity={(0.4 + r() * 0.6).toFixed(2)} />; })}
        </>
      ),
    },
    { d: 1.9, node: <path d={canopy(121, 470, 34, 12)} fill={INK} /> },
  ];
};

/** focus = x of the landmark. Every sky starts in the page's own black, so the band has no hard edge on the homepage. */
const night = (deep: number, low: string) => `linear-gradient(180deg, var(--bg) 0%, #11080c 34%, #270a12 ${deep}%, ${low} ${deep + 16}%)`;
const SCENES: Record<string, { layers: () => Layer[]; focus: number; sky: string }> = {
  bangkok: { layers: bangkok, focus: 800, sky: night(62, '#4a0f1a') },
  pattaya: { layers: pattaya, focus: 890, sky: 'linear-gradient(180deg, var(--bg) 0%, #13080c 28%, #35101a 50%, #741d22 67%, #a23a2b 76%)' },
  huahin: { layers: huahin, focus: 800, sky: night(48, '#430e18') },
  chiangmai: { layers: chiangmai, focus: 1080, sky: night(58, '#3a0d17') },
};

function NightDefs() {
  const lg = (id: string, stops: [number, string, number?][], flat = false) => (
    <linearGradient id={id} x1="0" y1="0" x2={flat ? 1 : 0} y2={flat ? 0 : 1}>{stops.map(([o, c, a], k) => <stop key={k} offset={o} stopColor={c} stopOpacity={a ?? 1} />)}</linearGradient>
  );
  const rg = (id: string, c: string, a: number) => (
    <radialGradient id={id}><stop offset="0" stopColor={c} stopOpacity={a} /><stop offset=".45" stopColor={c} stopOpacity={a * 0.36} /><stop offset="1" stopColor={c} stopOpacity="0" /></radialGradient>
  );
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        {[2, 3, 6].map((s) => <filter key={s} id={`nBlur${s}`} x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation={s} /></filter>)}
        {rg('nRed', RED, 0.7)}
        {rg('nWarm', '#ffb769', 0.7)}
        {rg('nLast', '#ff8a4c', 0.8)}
        {lg('nPrang', [[0, '#5a2422'], [0.35, '#3a161a'], [0.62, '#5e2a24'], [0.84, '#b06a3e'], [1, '#f3bd79']])}
        {lg('nEdge', [[0, '#ffb98a', 0], [0.55, '#ffb98a', 0.05], [1, '#ffcf9f', 0.75]], true)}
        {lg('nShade', [[0, '#1c070d', 0.78], [1, '#1c070d', 0]], true)}
        {lg('nGold', [[0, '#ffdf9f'], [0.6, AMBER], [1, '#b8742f']])}
        {lg('nRiver', [[0, '#5a1420'], [0.3, '#2b0c14'], [1, '#0e090c']])}
        {lg('nBay', [[0, '#a03428'], [0.08, '#6a1c22'], [0.35, '#2f0e17'], [1, '#0e090c']])}
        {lg('nSun', [[0, '#ffe0a8'], [0.45, '#ffa25e'], [0.62, '#ff5f45']])}
        {lg('nSea', [[0, '#5e1522'], [0.1, '#3a0e18'], [0.45, '#1d0a10'], [1, '#0e090c']])}
        {lg('nHill', [[0, '#2a0f17'], [0.4, '#160a0f'], [1, '#0c080b']])}
        {lg('nBeach', [[0, '#2a1416'], [1, '#0d090b']])}
        {lg('nDeck', [[0, '#8a4634'], [1, '#3a1d18']])}
        {lg('nMist', [[0, ROSE, 0], [0.55, ROSE, 0.17], [1, ROSE, 0]])}
        {lg('nMoon', [[0, '#fff8f0'], [0.6, '#ffe3cf'], [1, '#f7b9a4']])}
        {lg('nRim', [[0, ROSE, 0], [0.35, ROSE, 0.9], [0.65, ROSE, 0.6], [1, ROSE, 0]], true)}
      </defs>
    </svg>
  );
}

/* ---------------- the drive ---------------- */
const FADE = 0.15; // half a crossfade, in scenes

export default function ThaiNight({ stops: given = DEFAULT_STOPS }: { stops?: JourneyStop[] }) {
  const STOPS = given.filter((s) => SCENES[s.key]);
  const n = STOPS.length;
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0); // the stop whose words show; n.5 = between two

  useEffect(() => {
    const el = root.current, st = stage.current;
    if (!el || !st || n < 1) return;
    const all = (q: string, from: Element = st) => Array.from(from.querySelectorAll<HTMLElement>(q));
    const one = (q: string) => st.querySelector<HTMLElement>(q)!;
    const scenes = all('.tn-scene').map((s) => ({ el: s, layers: all('.tn-layer', s).map((l) => ({ el: l, d: +l.dataset.d! })) }));
    const rolls = all('.tn-roll').map((r) => ({ el: r, tile: +r.dataset.tile!, k: +r.dataset.k! }));
    const trails = one('.tn-trails'), dot = one('.tn-line b'), bar = one('.tn-line i');

    let W = 0, D = 0, lineW = 0, wide = false, shown = 0;
    const size = () => {
      W = st.clientWidth;
      if (!W) return; // not laid out yet: measured again once it is
      wide = W >= 900;
      const unit = Math.max(one('.tn-art').clientHeight / 500, W / 1600);
      D = Math.max(1.6 * W, 1000); // road that passes per province
      lineW = one('.tn-line').clientWidth;
      scenes.forEach((s, k) => {
        // Only as wide as this screen can ever show: keeps the layers small on phones.
        const f = SCENES[STOPS[k].key].focus, half = W / unit + 60, x0 = Math.max(-420, f - half), x1 = Math.min(2020, f + half);
        s.layers.forEach(({ el: l }) => {
          l.style.width = `${(x1 - x0) * unit}px`;
          l.style.height = `${520 * unit}px`;
          l.style.bottom = `${-20 * unit}px`;
          l.style.left = `${(x0 - f) * unit + W * (wide ? 0.6 : 0.5)}px`;
          l.firstElementChild!.setAttribute('viewBox', `${x0} 0 ${x1 - x0} 520`);
        });
      });
    };

    const place: Parameters<typeof runDrive>[2]['place'] = (p, van, calm) => {
      let t = travelled(clamp(p)) * n;
      if (calm) t = Math.min(n - 1, Math.floor(t)) + 0.5;
      // The van drives in while the band scrolls into view, then gains a little ground all the way to the last stop.
      const cam = t * D, x = W * mix(-0.35, wide ? mix(0.54, 0.66, t / n) : mix(0.47, 0.53, t / n), calm ? 1 : driveIn(p));
      const fast = van({ x, cam, stop: ease((t - n + 0.14) / 0.12) });
      trails.style.opacity = (0.34 + 0.66 * fast).toFixed(3);
      rolls.forEach((r) => { r.el.style.transform = `translate3d(${-((((cam * r.k) % r.tile) + r.tile) % r.tile)}px,0,0)`; });

      scenes.forEach((s, k) => {
        const on = k === 0 ? 1 : ease((t - k + FADE) / (2 * FADE));
        const show = on > 0 && (k === n - 1 || t < k + 1 + FADE);
        s.el.style.visibility = show ? 'visible' : 'hidden';
        if (!show) return;
        s.el.style.opacity = on.toFixed(3);
        const off = (k + 0.5 - t) * W * (wide ? 0.2 : 0.16);
        s.layers.forEach((l) => { if (l.d) l.el.style.transform = `translate3d(${off * l.d}px,0,0)`; });
      });

      bar.style.transform = `scaleX(${t / n})`;
      dot.style.transform = `translate3d(${(t / n) * lineW}px,0,0)`;
      const edge = Math.round(t), say = edge > 0 && edge < n && Math.abs(t - edge) < 0.09 ? edge - 0.5 : Math.min(n - 1, Math.floor(t));
      if (say !== shown) { shown = say; setAt(say); }
    };

    return runDrive(el, st, { size, place });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);

  if (!n) return null;

  return (
    <section className="tn" ref={root} style={{ height: `${60 + n * 62}vh` }}>
      <NightDefs />
      <div className="tn-stage" ref={stage}>
        {STOPS.map((s) => (
          <div key={s.key} className="tn-scene" style={{ background: SCENES[s.key].sky }}>
            <div className="tn-art">
              {SCENES[s.key].layers().map((l, j) => (
                <div key={j} className="tn-layer" data-d={l.d}>
                  <svg className={l.fx && `tn-${l.fx}`} viewBox="-420 0 2440 520" preserveAspectRatio="none" aria-hidden="true">{l.node}</svg>
                </div>
              ))}
            </div>
          </div>
        ))}
        <div className="tn-vig" />

        <div className="tn-road">
          <div className="tn-trails">
            <div className="tn-roll tn-trail red" data-tile="1700" data-k="0.62"><i /><i /></div>
            <div className="tn-roll tn-trail red b" data-tile="1300" data-k="0.8"><i /><i /></div>
            <div className="tn-roll tn-trail warm" data-tile="1900" data-k="1.5"><i /><i /></div>
          </div>
          <div className="tn-roll tn-dash" data-tile="340" data-k="1.12" />
        </div>

        <JourneyVan>
          <span className="tn-halo" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="tn-mirror" src="/journey/body.webp" alt="" width={1300} height={511} />
        </JourneyVan>

        <div className="container tn-in">
          {STOPS.map((s, k) => (
            <div key={s.key} className={`tn-text ${at === k ? 'on' : at > k ? 'past' : ''}`} aria-hidden={at !== k}>
              {s.eyebrow && <span className="eyebrow"><i /> {s.eyebrow}</span>}
              <h2>{s.title}</h2>
              {s.desc && <p>{s.desc}</p>}
              {s.perks.length > 0 && <ul>{s.perks.map((x) => <li key={x}>{x}</li>)}</ul>}
            </div>
          ))}
        </div>

        <div className="tn-route">
          <div className="tn-line"><i /><b /></div>
          {STOPS.map((s, k) => (
            <span key={s.key} className={k <= at + 0.5 ? 'on' : ''} style={{ left: `${n > 1 ? (k / (n - 1)) * 100 : 0}%` }}><em>{s.city}</em>{s.km && <small>{s.km}</small>}</span>
          ))}
        </div>
      </div>
    </section>
  );
}
