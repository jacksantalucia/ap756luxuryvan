// A brighter Hua Hin for the Thai Journey, only at /lab/journey?v=bright (JourneyTrial.tsx); the one in use is JourneyHuaHin.tsx. A sunny day on a
// curved white beach. Towering clouds, Khao Takiab with its hilltop temple at the end of the bay, sails on clear turquoise water,
// red and white parasols, a beach pony and coconut palms. viewBox 1600×500, horizon at y=300; the road begins below y=500.
import { SPARK, ridge, rng, smooth, type P } from './journeyDraw';
import { PALMS, Palm, Pony } from './journeyBeach';

const Y = 300; // horizon
const f1 = (v: number) => v.toFixed(1);
const r1 = (v: number) => Math.round(v * 10) / 10;
const span = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, k) => from + k * step);
const soft = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
/** The water's edge: far down the beach on the right, close by on the left. */
const edge = (x: number) => 456 - 58 * soft((x - 700) / 760) - 6 * soft((420 - x) / 700);

/* ---------------- clouds ---------------- */
/** Billows piled up on a flat base; lit from the upper right. */
function cloud(seed: number, w: number, h: number) {
  const r = rng(seed), puffs: { x: number; y: number; r: number }[] = [];
  const rows = 3;
  for (let row = 0; row < rows; row++) {
    const n = 9 - row * 2, wide = w * (1 - row * 0.27);
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n, hump = Math.sin(Math.PI * u) ** 0.8;
      puffs.push({ x: r1((u - 0.5) * wide + (r() - 0.5) * 12), y: r1(-(row / rows) * h * hump - hump * 8), r: r1((w / 15) * (0.6 + hump * 0.75) * (0.8 + r() * 0.45)) });
    }
  }
  return puffs;
}
function Cloud({ x, y, s, seed, w = 230, h = 84 }: { x: number; y: number; s: number; seed: number; w?: number; h?: number }) {
  const puffs = cloud(seed, w, h);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g fill="url(#hCloud)">
        <ellipse cx="0" cy="2" rx={w * 0.52} ry="12" />
        {puffs.map((p, k) => <circle key={k} cx={p.x} cy={p.y} r={p.r} />)}
      </g>
      <g fill="#a9c6dd" opacity=".28">{puffs.filter((_, k) => k % 2 === 0).map((p, k) => <circle key={k} cx={r1(p.x - p.r * 0.2)} cy={r1(p.y + p.r * 0.34)} r={r1(p.r * 0.66)} />)}</g>
      <g fill="#fff">{puffs.map((p, k) => <circle key={k} cx={r1(p.x + p.r * 0.16)} cy={r1(p.y - p.r * 0.2)} r={r1(p.r * 0.72)} />)}</g>
    </g>
  );
}

/* ---------------- Khao Takiab, the hill at the south end of the bay ---------------- */
const HX = 1030;
const lump = (x: number, at: number, h: number, w: number) => h * Math.exp(-((x - at) ** 2) / (w * w));
/** Two humps, the taller with the temple, and a low rocky point on each side. */
const hillTop = (x: number) => Y - lump(x, HX, 80, 47) - lump(x, HX + 92, 55, 44) - lump(x, HX - 66, 25, 34) - lump(x, HX + 160, 13, 30) - 1.6 * Math.sin(x / 9) - 1.2 * Math.sin(x / 4.3);
const HILL = (() => {
  const r = rng(331), xs = span(HX - 150, HX + 200, 7);
  const bump = (x: number, y: number, s: number) => `M${f1(x - s)} ${f1(y)}a${f1(s)} ${f1(s)} 0 0 1 ${f1(2 * s)} 0Z`;
  const body = `${smooth(xs.map((x): P => [x, hillTop(x)]))} L${HX + 200} ${Y + 1} L${HX - 150} ${Y + 1} Z`;
  let trees = '', lit = '', rocks = '';
  xs.forEach((x) => { if (Y - hillTop(x) > 9) trees += bump(x, hillTop(x) + 2, 2.6 + r() * 2.6); });
  for (let k = 0; k < 170; k++) {
    const x = HX - 125 + r() * 300, top = hillTop(x), y = top + 6 + r() * (Y - 9 - top);
    if (Y - top > 16) lit += bump(x, y, 2.6 + r() * 3);
  }
  for (let x = HX - 128; x < HX + 178; x += 5 + r() * 7) rocks += bump(x, Y + 1.5, 3 + r() * 5);
  // Bare rock where the hill meets the open sea.
  const cliff = [[-84, 15, 13], [-62, 24, 17], [-38, 17, 14], [44, 13, 12], [128, 18, 15]].map(([dx, h, w]) => `M${HX + dx - w} ${Y + 1} L${HX + dx - w * 0.7} ${Y - h * 0.62} L${HX + dx - w * 0.1} ${Y - h} L${HX + dx + w * 0.5} ${Y - h * 0.7} L${HX + dx + w} ${Y + 1} Z`).join('');
  return { body, trees, lit, rocks, cliff };
})();
/** Tiered red roofs and a white and gold chedi. */
function Temple() {
  const y = hillTop(HX);
  return (
    <g transform={`translate(${HX} ${f1(y + 4)})`}>
      <path d="M-27 0 L-27 -9 L-4 -9 L-4 0 Z" fill="#fff8ea" />
      <path d="M-31 -8 L-24 -17 L-7 -17 L0 -8 Z" fill="#c8452f" /><path d="M-25 -15 L-20 -24 L-11 -24 L-6 -15 Z" fill="#dd5b3c" />
      <path d="M-31 -8 L0 -8 M-25 -16 L-6 -16" stroke="#f3c35a" strokeWidth="1.3" />
      <path d="M-15.500 -24 L-15.500 -30" stroke="#f3c35a" strokeWidth="1.2" />
      <path d="M4 0 L4 -5 L26 -5 L26 0 Z" fill="#f2e6cf" />
      <path d="M7 -5 C6 -16 10 -22 15 -23 C20 -22 24 -16 23 -5 Z" fill="#fffdf5" />
      <path d="M12.500 -22 L14.300 -36 L15 -45 L15.700 -36 L17.500 -22 Z" fill="#eab54a" />
    </g>
  );
}

/* ---------------- water ---------------- */
const SWELLS = Array.from({ length: 11 }, (_, k) => {
  const t = (k + 1) / 11, r = rng(k + 641);
  return { d: smooth(span(-420, 2020, 74).map((x, j): P => [x, Y + 6 + 118 * t ** 1.7 + Math.sin(j * 0.9 + r() * 0.4 + k) * (0.6 + t * 2)])), t, off: Math.round(r() * 300) };
});
const GLITTER = Array.from({ length: 44 }, (_, k) => {
  const r = rng(k + 733), y = Y + 5 + r() ** 1.4 * 92;
  return { x: 1262 + (r() - 0.5) * (50 + (y - Y) * 3), y, s: r1(1.8 + r() * 4 * ((y - 280) / 120)), d: r1(-r() * 3), t: r1(1.4 + r() * 1.8) };
});
/** A line along the water's edge, `up` above it, gently scalloped like a spent wave. */
const along = (up: number, wave: number, ph: number): P[] => span(-420, 2060, 31).map((x) => [x, edge(x) - up + Math.sin(x / 57 + ph) * wave + Math.sin(x / 23 + ph * 2) * wave * 0.4]);
const band = (a: P[], b: P[]) => `${smooth(a)} L${b[b.length - 1].map(f1).join(' ')} ${smooth([...b].reverse()).replace(/^M/, 'L')} Z`;

function Sail({ x, y, s, colour }: { x: number; y: number; s: number; colour: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-13 2 L15 2 L11 9 L-9 9 Z" fill="#7fc4d4" opacity=".6" transform="translate(0 7)" />
      <path d="M0 0 L0 -52" stroke="#8a6a4a" strokeWidth="1.4" />
      <path d="M-2 -4 C-14 -12 -16 -26 -2 -48 Z" fill="#fff" />
      <path d="M2 -4 C24 -8 22 -28 2 -51 Z" fill={colour} />
      <path d="M2 -4 C24 -8 22 -28 2 -51 C10 -30 11 -14 2 -4 Z" fill="#fff" opacity=".18" />
      <path d="M-18 -2 L20 -2 C18 5 14 8 9 8 L-9 8 C-14 7 -17 3 -18 -2 Z" fill="#fdfaf2" /><path d="M-17 2 L19 2" stroke="#c22a3a" strokeWidth="1.6" />
    </g>
  );
}
/** Wooden squid boat with its row of lamps, as they lie off Hua Hin. */
function FishingBoat({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="0" cy="9" rx="42" ry="4" fill="#0f5f7d" opacity=".28" />
      <path d="M-46 -12 C-34 -4 28 -3 46 -14 C43 -2 36 7 26 9 L-28 9 C-38 6 -44 -3 -46 -12 Z" fill="#1f7c86" />
      <path d="M-46 -12 C-34 -4 28 -3 46 -14" stroke="#f6e7c8" strokeWidth="2.400" fill="none" /><path d="M-40 1 C-20 5 24 5 40 -1" stroke="#c22a3a" strokeWidth="1.8" fill="none" />
      <path d="M4 -8 L4 -24 L26 -24 L26 -9 Z" fill="#fbf4e4" /><path d="M1 -24 L29 -24 L27 -28 L3 -28 Z" fill="#c8452f" />
      <path d="M8 -20 h5 v6 h-5 Z M17 -20 h5 v6 h-5 Z" fill="#3a6a7c" />
      <path d="M-14 -7 L-14 -46 M-38 -12 L-14 -44 M-14 -44 L34 -26" stroke="#6b5138" strokeWidth="1.300" fill="none" />
      <g fill="#fff6d2">{[-32, -26, -20, -4, 6, 16].map((v, k) => <circle key={v} cx={v} cy={k < 3 ? -20 - k * 8 : -39 + (k - 3) * 4} r="1.800" />)}</g>
    </g>
  );
}

/* ---------------- on the beach ---------------- */
/** Parasol in ivory and AP756 red with two loungers. */
function Parasol({ x, y, s }: { x: number; y: number; s: number }) {
  const xs = [-48, -32, -16, 0, 16, 32, 48];
  const side = (v: number) => `Q${f1(v * 0.86)} -122 ${v} -84`;
  const bed = (dx: number) => (
    <g transform={`translate(${dx} 0)`}>
      <path d="M-26 -9 L18 -9 M-22 -9 L-22 0 M14 -9 L14 0" stroke="#a5794f" strokeWidth="3" strokeLinecap="round" />
      <path d="M-27 -14 L10 -14 C15 -14 19 -20 25 -29 L31 -26 C25 -15 20 -9 13 -9 L-27 -9 Z" fill="#fffaf0" /><path d="M20 -22 L25 -29 L31 -26 L26 -18 Z" fill="#d7263d" />
    </g>
  );
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="-14" cy="1" rx="74" ry="6" fill="#a97e50" opacity=".32" />
      {bed(-40)}
      <path d="M0 0 L0 -126" stroke="#a5794f" strokeWidth="3.200" strokeLinecap="round" />
      {xs.slice(1).map((v, k) => <path key={v} d={`M0 -128 ${side(xs[k])} Q${xs[k] + 8} -92 ${v} -84 Q${f1(v * 0.86)} -122 0 -128 Z`} fill={k % 2 ? '#fffaf0' : '#d7263d'} />)}
      <path d="M0 -128 Q41.300 -122 48 -84 Q40 -92 32 -84 Q27.500 -118 0 -128 Z" fill="#fff" opacity=".2" />
      <path d="M-48 -84 Q-41.300 -122 0 -128 Q-22 -112 -30 -88 Z" fill="#7d1220" opacity=".16" />
      <circle cx="0" cy="-129" r="2.600" fill="#f3c35a" />
      {bed(42)}
    </g>
  );
}
function HuaHin() {
  return (
    <>
      <defs>
        <linearGradient id="hCloud" gradientUnits="userSpaceOnUse" x1="0" y1="-90" x2="0" y2="16"><stop offset="0" stopColor="#fff" /><stop offset=".55" stopColor="#f1f7fb" /><stop offset="1" stopColor="#bcd6e8" /></linearGradient>
        <linearGradient id="hSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1c78b4" /><stop offset=".16" stopColor="#2494c6" /><stop offset=".45" stopColor="#37b5cf" /><stop offset=".78" stopColor="#7cdad4" /><stop offset="1" stopColor="#c4f0e2" /></linearGradient>
        <linearGradient id="hSand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fdf1d6" /><stop offset="1" stopColor="#e9cb98" /></linearGradient>
        <linearGradient id="hHill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8cbd6a" /><stop offset="1" stopColor="#3f8763" /></linearGradient>
        <linearGradient id="hGlow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff3d6" stopOpacity="0" /><stop offset="1" stopColor="#fff3d6" stopOpacity=".85" /></linearGradient>
      </defs>
      <circle cx="1262" cy="66" r="260" fill="url(#gSunDay)" />
      <circle cx="1262" cy="66" r="25" fill="#fffef4" />
      <g filter="url(#fBlur8)" fill="#fff" opacity=".42">
        <path d="M700 -20 C820 -64 960 -70 1120 -58 C980 -52 860 -38 700 -20 Z" /><path d="M860 18 C960 -8 1070 -12 1180 -2 C1070 0 960 6 860 18 Z" /><path d="M1290 -40 C1400 -84 1540 -92 1660 -84 C1540 -74 1420 -60 1290 -40 Z" />
      </g>
      <rect x="-420" y="180" width="2440" height="122" fill="url(#hGlow)" />
      <g className="tj-far">
        <g filter="url(#fBlur1)" opacity=".8"><Cloud x={300} y={286} s={0.62} seed={371} w={330} h={50} /><Cloud x={640} y={290} s={0.5} seed={373} w={300} h={44} /><Cloud x={1420} y={288} s={0.7} seed={379} w={330} h={56} /></g>
        <path d={ridge(383, 297, 3, [[360, 30, 110], [560, 20, 80], [180, 22, 90]], 18, 302)} fill="#9fc6d6" />
        <Cloud x={1078} y={228} s={1.16} seed={389} h={104} /><Cloud x={828} y={196} s={0.6} seed={397} /><Cloud x={1392} y={176} s={0.92} seed={401} />
      </g>
      <rect x="-420" y={Y} width="2440" height="170" fill="url(#hSea)" />
      <rect x="-420" y={Y - 2} width="2440" height="5" fill="#fff" opacity=".5" filter="url(#fBlur2)" />
      <ellipse cx="1262" cy="330" rx="150" ry="34" fill="#fffbe2" opacity=".34" filter="url(#fBlur8)" />
      <g className="tj-swell" fill="none" stroke="#fff" strokeLinecap="round">
        {SWELLS.map((w, k) => <path key={k} d={w.d} strokeWidth={r1(0.5 + w.t * 1.5)} opacity={r1(1 + w.t * 1.8) / 10} strokeDasharray={`${Math.round(30 + w.t * 120)} ${Math.round(60 + w.t * 170)}`} strokeDashoffset={w.off} style={{ animationDelay: `${-k * 0.7}s` }} />)}
      </g>
      <g>
        {GLITTER.map((g, k) => <g key={k} transform={`translate(${f1(g.x)} ${f1(g.y)})`}><path className="tj-spark" d={SPARK} fill="#fff" style={{ ['--sz' as string]: g.s, animationDelay: `${g.d}s`, animationDuration: `${g.t}s` }} /></g>)}
      </g>
      <g className="tj-far">
        <g transform={`translate(0 ${r1(Y * 1.42 + 1)}) scale(1 -.42)`} opacity=".3" filter="url(#fBlur3)"><path d={HILL.body} fill="#0f5a6a" /></g>
        <path d={HILL.trees} fill="#8fbf66" /><path d={HILL.body} fill="url(#hHill)" /><path d={HILL.lit} fill="#cfe68a" opacity=".3" />
        <path d={HILL.cliff} fill="#c2ae90" /><path d={HILL.rocks} fill="#9c8b74" />
        <path d={`M${HX - 126} ${Y + 2} L${HX + 178} ${Y + 2}`} stroke="#fff" strokeWidth="1.6" opacity=".7" />
        <Temple />
        <Sail x={842} y={322} s={0.82} colour="#d7263d" /><Sail x={1300} y={309} s={0.46} colour="#fff" /><Sail x={664} y={307} s={0.4} colour="#f3a53a" />
        <FishingBoat x={524} y={338} s={0.92} />
      </g>
      <g className="tj-gulls" stroke="#fff" strokeWidth="2.200" fill="none" strokeLinecap="round">
        <path d="M900 246 q8 -8 16 0 q8 -8 16 0" /><path d="M948 268 q6 -6 12 0 q6 -6 12 0" /><path d="M868 274 q5 -5 10 0 q5 -5 10 0" />
      </g>
      <path d={band(along(34, 3, 1), along(-6, 0, 0))} fill="#e2faf0" opacity=".5" />
      <path d={band(along(3, 2, 0.4), [[2060, 540], [-420, 540]].reverse() as P[])} fill="url(#hSand)" />
      <path d={band(along(3, 2, 0.4), along(-13, 2.4, 0.9))} fill="#c9a877" opacity=".55" />
      <path d={band(along(1, 2, 0.4), along(-8, 2, 0.7))} fill="#d8f1f2" opacity=".5" />
      <g className="tj-surf">
        {[0, 1, 2].map((k) => <path key={k} d={band(along(5 + k * 12, 3 - k * 0.5, k * 1.7), along(0.5 + k * 13, 2.2, k * 1.7 + 0.5))} fill="#fff" opacity={0.95 - k * 0.25} style={{ animationDelay: `${k * -1.4}s` }} />)}
      </g>
      <g className="tj-mid">
        <Pony x={452} y={484} s={0.86} />
        <Parasol x={1168} y={446} s={0.6} /><Parasol x={1276} y={472} s={0.76} />
      </g>
      <g className="tj-near">{PALMS.map((p, k) => <Palm key={k} of={p} />)}</g>
    </>
  );
}

/** Same shape as an entry of JOURNEY_ART. */
export const HUA_HIN_BRIGHT = { C: HuaHin, focus: 1010, sky: 'linear-gradient(#2a7cc0 0%, #57aae0 30%, #a4d8f0 52%, #fdf3dc 65%)', day: true, veil: '12, 58, 96' };
