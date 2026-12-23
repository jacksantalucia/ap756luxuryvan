// Hua Hin for the Thai Journey (JOURNEY_ART in ThaiJourney.tsx) by day: cumulus clouds, a sea from deep blue to clear turquoise, white
// sand, a planked pier that ends in a little pavilion after the one at Hua Hin's old railway station, feathered coconut palms and
// beach ponies, all in quiet colours. What has class jc-upright shows only on screens taller than wide (thaiClassic.css).
import { PALMS, Palm, Pony, palm, type Coat, type Leaf } from './journeyBeach';
import { SPARK, pj, rng, smooth, type P } from './journeyDraw';

const LEAF: Leaf = { back: '#2c5340', backRib: '#4d6f4c', front: '#43704a', frontRib: '#8a9d66', trunk: ['#5f4d3e', '#9c866a'], rings: '#4e3d30', nuts: ['#6f5334', '#8a6b42'] };
const BAY: Coat = { body: '#765643', far: '#523b2e', mane: '#35271f', cloth: '#cbbd9f', trim: '#a3906c', light: '#977660' };
const DUN: Coat = { body: '#937a62', far: '#6b5746', mane: '#4a3b30', cloth: '#b9ac92', trim: '#8f7f62', light: '#ad967e' };

/** Upright screens show the middle of the scene only, where none of the others stand (on wide ones the van would hide it). */
const MIDDLE_PALM = palm(373, 444, 508, 258, 44, 0.86);
/** Clear of the words, on phones too. */
const CLOUDS: [number, number, number][] = [[690, 236, 0.46], [1080, 150, 0.9], [1480, 100, 1.2], [1850, 140, 0.9]];

/* The pier runs straight out to sea. x and y as they are at depth z=1, drawn smaller the deeper they lie (pj). */
const L = 262, R = 398, DECK = 510, END = 4.7;
const p = (a: P[]) => a.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(' L');
const line = (...a: [number, number, number][]) => `M${p(a.map((q) => pj(...q)))}`;
const area = (...a: [number, number, number][]) => `${line(...a)} Z`;
const steps = (from: number, to: number, by: number) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, k) => Math.round((from + k * by) * 1000) / 1000);
const POSTS = steps(1, 4.6, 0.4);

function Pier() {
  const planks = steps(1, END, 0.075);
  return (
    <g>
      <defs>
        <linearGradient id="pDeck" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#cdb898" /><stop offset=".45" stopColor="#b39a79" /><stop offset="1" stopColor="#8f7558" /></linearGradient>
        <linearGradient id="pRoof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#a86a55" /><stop offset="1" stopColor="#7d4638" /></linearGradient>
        <radialGradient id="pLamp"><stop offset="0" stopColor="#fff3d2" stopOpacity=".75" /><stop offset="1" stopColor="#fff3d2" stopOpacity="0" /></radialGradient>
      </defs>
      {/* its shade on the water and the sand */}
      <path d={area([L + 40, 612, 1], [R + 60, 612, 1], [R + 60, 612, END], [L + 40, 612, END])} fill="#12405a" opacity=".22" filter="url(#fBlur3)" />
      {/* piles and braces */}
      {[...POSTS].reverse().map((z) => (
        <g key={z} stroke="#5b4a3d" strokeLinecap="round" fill="none">
          <path d={line([L + 12, DECK + 14, z], [R - 12, 596, z])} strokeWidth={2.6 / z} opacity=".55" /><path d={line([R - 12, DECK + 14, z], [L + 12, 596, z])} strokeWidth={2.6 / z} opacity=".55" />
          <path d={`${line([L + 10, DECK, z], [L + 10, 604, z])} ${line([R - 10, DECK, z], [R - 10, 604, z])}`} strokeWidth={7.5 / z} />
          <path d={line([R - 12, DECK + 4, z], [R - 12, 600, z])} stroke="#8d7862" strokeWidth={1.8 / z} opacity=".7" />
        </g>
      ))}
      {/* the head of the pier, then the walkway */}
      <path d={area([200, DECK, END], [460, DECK, END], [460, DECK, 5.6], [200, DECK, 5.6])} fill="#cdb898" /><path d={area([200, DECK, END], [460, DECK, END], [460, DECK + 14, END], [200, DECK + 14, END])} fill="#7a634d" />
      <path d={area([R, DECK, 1], [R, DECK + 14, 1], [R, DECK + 14, END], [R, DECK, END])} fill="#6e5843" />
      <path d={area([L, DECK, 1], [R, DECK, 1], [R, DECK, END], [L, DECK, END])} fill="url(#pDeck)" />
      {planks.slice(0, -1).map((z, k) => k % 3 === 0 && <path key={z} d={area([L, DECK, z], [R, DECK, z], [R, DECK, planks[k + 1]], [L, DECK, planks[k + 1]])} fill={k % 2 ? '#fff4dc' : '#4a382a'} opacity={k % 2 ? 0.16 : 0.1} />)}
      {planks.map((z) => <path key={z} d={line([L, DECK, z], [R, DECK, z])} stroke="#4f3d2e" strokeWidth={Math.max(0.35, 1.5 / z)} opacity=".42" />)}
      <path d={`${line([L + 3, DECK, 1], [L + 3, DECK, END])} ${line([R - 3, DECK, 1], [R - 3, DECK, END])}`} stroke="#e4d4b6" strokeWidth="1.3" opacity=".75" />
      <Pavilion />
      {/* rope railing and lanterns, far ones first */}
      {[...POSTS].reverse().map((z, k, all) => [L + 4, R - 4].map((x) => (
        <g key={`${x}${z}`} strokeLinecap="round" fill="none">
          {k > 0 && <path d={(() => { const a = pj(x, DECK - 40, z), b = pj(x, DECK - 40, all[k - 1]), m = pj(x, DECK - 22, (z + all[k - 1]) / 2); return `M${p([a])} Q${p([m])} ${p([b])}`; })()} stroke="#d9ccb2" strokeWidth={Math.max(0.6, 2.4 / z)} />}
          <path d={line([x, DECK, z], [x, DECK - 46, z])} stroke="#6a5645" strokeWidth={6 / z} /><path d={line([x - 1.6, DECK - 2, z], [x - 1.6, DECK - 44, z])} stroke="#b7a386" strokeWidth={1.8 / z} />
        </g>
      )))}
      {[4.2, 3, 2.2, 1.4].map((z) => {
        const [x, y] = pj(L + 4, DECK - 138, z);
        return (
          <g key={z}>
            <path d={line([L + 4, DECK, z], [L + 4, DECK - 132, z])} stroke="#4b433b" strokeWidth={4.4 / z} strokeLinecap="round" />
            <circle cx={x.toFixed(1)} cy={y.toFixed(1)} r={(26 / z).toFixed(1)} fill="url(#pLamp)" />
            <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(1 / z).toFixed(3)})`}><path d="M-7 7 L-9 -7 L9 -7 L7 7 Z" fill="#fbf0d2" /><path d="M-12 -7 L0 -17 L12 -7 Z M-8 7 L8 7 L6 11 L-6 11 Z" fill="#4b433b" /></g>
          </g>
        );
      })}
    </g>
  );
}
/** Two-tiered hipped roof on slim cream columns. */
function Pavilion() {
  const [x, y] = pj(330, DECK, 5.1);
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(.74)`}>
      <path d="M-34 -4 h3 V-46 h-3 Z M-10 -4 h3 V-46 h-3 Z M7 -4 h3 V-46 h-3 Z M31 -4 h3 V-46 h-3 Z" fill="#a99c86" />
      <path d="M-50 -5 L50 -5 L50 1 L-50 1 Z" fill="#d8cab0" /><path d="M-50 1 L50 1 L50 4 L-50 4 Z" fill="#7a634d" />
      <path d="M-45 -5 h4.500 V-48 h-4.500 Z M-19 -5 h4 V-48 h-4 Z M15 -5 h4 V-48 h-4 Z M40.500 -5 h4.500 V-48 h-4.500 Z" fill="#efe6d3" />
      <path d="M-44 -17 H-16 M16 -17 H44 M-44 -8 H-16 M16 -8 H44" stroke="#e4d8c0" strokeWidth="1.500" />
      <path d="M-39 -17 V-8 M-34 -17 V-8 M-29 -17 V-8 M-24 -17 V-8 M24 -17 V-8 M29 -17 V-8 M34 -17 V-8 M39 -17 V-8" stroke="#e4d8c0" strokeWidth="1" />
      <path d="M-41 -48 Q-30 -40 -19 -48 M-15 -48 Q0 -37 15 -48 M19 -48 Q30 -40 41 -48" stroke="#efe6d3" strokeWidth="2" fill="none" />
      <path d="M-48 -52 L48 -52 L48 -47 L-48 -47 Z" fill="#f3ebda" />
      <path d="M-61 -50 L-37 -71 L37 -71 L61 -50 Z" fill="url(#pRoof)" /><path d="M-61 -50 L61 -50" stroke="#efe6d3" strokeWidth="2" /><path d="M-61 -50 L-37 -71 M61 -50 L37 -71" stroke="#c79a86" strokeWidth="1.200" />
      <path d="M-27 -77 L27 -77 L27 -70 L-27 -70 Z" fill="#f3ebda" />
      <path d="M-37 -76 L-10 -99 L10 -99 L37 -76 Z" fill="url(#pRoof)" /><path d="M-37 -76 L37 -76" stroke="#efe6d3" strokeWidth="1.800" /><path d="M-37 -76 L-10 -99 L10 -99 L37 -76" stroke="#c79a86" strokeWidth="1.200" fill="none" />
      <path d="M-10 -99 V-105 M10 -99 V-105 M0 -99 V-112" stroke="#efe6d3" strokeWidth="1.800" strokeLinecap="round" />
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
function HuaHin() {
  return (
    <>
      <circle cx="1280" cy="70" r="240" fill="url(#gSunDay)" />
      <circle cx="1280" cy="70" r="26" fill="#fffdf2" />
      <g className="tj-far tj-clouds" filter="url(#fBlur1)" opacity=".95">
        {CLOUDS.map(([x, y, s], k) => <Cloud key={k} x={x} y={y} s={s} />)}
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
      <g className="tj-mid">
        <Pier />
        <g className="jc-upright" display="none"><Pony x={905} y={462} s={0.62} coat={DUN} /><Pony x={830} y={454} s={0.52} coat={BAY} /></g>
        <Pony x={1246} y={462} s={0.62} coat={DUN} />
        <Pony x={1150} y={476} s={0.86} coat={BAY} />
      </g>
      <g className="tj-near">
        {PALMS.map((q, k) => <Palm key={k} of={q} leaf={LEAF} />)}
        <g className="jc-upright" display="none"><Palm of={MIDDLE_PALM} leaf={LEAF} /></g>
      </g>
    </>
  );
}

/** Same shape as an entry of JOURNEY_ART. */
export const HUA_HIN = {
  C: HuaHin, focus: 700, sky: 'linear-gradient(#2a6db3 0%, #4f9bd6 35%, #9fd0ee 62%, #e3f3f8 80%)', day: true,
};
