// Khao Yai, one of the Thai Journey's provinces (the others are in ThaiJourney.tsx): a golden late
// afternoon between Pattaya's dusk and Hua Hin's midday. Forest ridges in haze, a waterfall down the escarpment, wild elephants on the
// grassland and hornbills on their way home. viewBox 1600×500; the road begins below y=500.
import { canopy, ridge, ridgeAt, rng, smooth, type P } from './journeyDraw';

/** The scene's colours. Lists run from the lit top to the shade below. */
type Colours = { far: [string, string]; back: [string, string]; cliff: [string, string, string]; wood: [string, string, string]; grass: [string, string, string]; line: string; lit: [string, number]; banks: string[]; trunk: string; crowns: [string, string, string]; blades: string; elephant: [string, string, string] };
const EVENING: Colours = {
  far: ['#8fa39a', '#d8bd8d'], back: ['#55786c', '#a39e72'], cliff: ['#4d6d45', '#2f5140', '#1c3329'], wood: ['#5f7a3e', '#2f5133', '#1a3024'], grass: ['#c2a852', '#7f8440', '#36431f'],
  line: '#6d8448', lit: ['#8fa556', 0.17], banks: ['#33563f', '#3f6243', '#284a38'], trunk: '#1a2016', crowns: ['#1d3020', '#2a4527', '#486330'], blades: '#25331c', elephant: ['#1b2218', '#2b3426', '#1f281c'],
};
/** The sun still high: brighter greens, nothing close to black. */
const AFTERNOON: Colours = {
  far: ['#a9c4bd', '#ecd3a2'], back: ['#7ba394', '#c3c08c'], cliff: ['#7fa054', '#4f8355', '#3a6b50'], wood: ['#9ab558', '#5b8a4c', '#3f6e44'], grass: ['#e6cd72', '#b3b557', '#75893d'],
  line: '#94b05a', lit: ['#c6d975', 0.2], banks: ['#4f7f52', '#628f56', '#417049'], trunk: '#5a5138', crowns: ['#47733f', '#66934a', '#98b65a'], blades: '#67843a', elephant: ['#3d4540', '#5a635b', '#464e48'],
};

/** Evening → afternoon, 0…1. */
function lighter(t: number): Colours {
  const mix = (a: string, b: string) => `#${[1, 3, 5].map((i) => { const p = parseInt(a.slice(i, i + 2), 16), q = parseInt(b.slice(i, i + 2), 16); return Math.round(p + (q - p) * t).toString(16).padStart(2, '0'); }).join('')}`;
  const blend = (a: unknown, b: unknown): unknown => (Array.isArray(a) ? a.map((v, k) => blend(v, (b as unknown[])[k])) : typeof a === 'number' ? a + ((b as number) - a) * t : mix(a as string, b as string));
  return Object.fromEntries(Object.entries(EVENING).map(([k, v]) => [k, blend(v, AFTERNOON[k as keyof Colours])])) as Colours;
}

type Ridge = [number, number, number, [number, number, number][]];
const FAR: Ridge = [211, 292, 26, [[360, 70, 170], [1420, 84, 200]]];
const BACK: Ridge = [223, 330, 18, [[620, 64, 150], [1290, 50, 190]]];
const CLIFF: Ridge = [239, 374, 9, [[950, 104, 230], [866, 104, 54], [1040, 142, 62], [1190, 74, 58], [700, 62, 74], [560, 34, 60], [1345, 52, 70]]];
const FALL = 948; // x of the waterfall: the saddle between the two summits
const TOP = Math.round(ridgeAt(...CLIFF, FALL));
const r1 = (v: number) => Math.round(v * 10) / 10;

/** A clump of round tree crowns. */
const clump = (seed: number, x: number, y: number, w: number, size: number, count: number) => {
  const r = rng(seed);
  return Array.from({ length: count }, () => ({ x: r1(x + (r() - 0.5) * w), y: r1(y + (r() - 0.5) * size * 1.1), r: r1(size * (0.55 + r() * 0.5)) }));
};
const Clump = ({ of, fill }: { of: ReturnType<typeof clump>; fill: string }) => <g fill={fill}>{of.map((c, k) => <circle key={k} cx={c.x} cy={c.y} r={c.r} />)}</g>;

/** The bare rock the water falls over, its edges uneven and softened by trees. */
const ROCK = (() => {
  const r = rng(251), L: P[] = [], R: P[] = [];
  for (let k = 0; k <= 7; k++) {
    const y = TOP + 4 + k * 24;
    const half = 13 + 34 * (1 - Math.exp(-k * 0.55)); // narrow where the water leaves the forest
    L.push([FALL - half - r() * 10, y]);
    R.push([FALL + half + r() * 10, y]);
  }
  return `${smooth([...L, ...R.reverse()])} Z`;
})();
/** Trees down both edges of the rock, smaller higher up. */
const BANKS = (() => {
  const r = rng(257);
  return Array.from({ length: 76 }, (_, k) => {
    const u = r(), side = k % 2 ? 1 : -1;
    return { x: r1(FALL + side * (17 + 36 * (1 - Math.exp(-u * 4)) + r() * 20)), y: r1(TOP + 6 + u * 178), r: r1((6 + u * 7) * (0.75 + r() * 0.5)), tone: k % 3 };
  });
})();
/** The forest on the mountain: crowns along the skyline and, inside, their lit tops and the shade under them. */
const dot = (x: number, y: number, r: number) => `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${(2 * r).toFixed(1)} 0Z`;
const FOREST = (() => {
  const r = rng(263);
  let sky = '', lit = '', shade = '';
  for (let x = 420; x < 1500; x += 7 + r() * 6) sky += dot(x, ridgeAt(...CLIFF, x) + 4, 5 + r() * 5);
  for (let k = 0; k < 520; k++) {
    const x = 430 + r() * 1060, top = ridgeAt(...CLIFF, x), y = top + 14 + r() * (404 - top), size = 5 + ((y - 120) / 290) * 8 * (0.7 + r() * 0.6);
    if (Math.abs(x - FALL) < 44 && y < TOP + 190) continue;
    lit += dot(x, y, size);
    shade += dot(x + size * 0.5, y + size * 0.8, size);
  }
  return { sky, lit, shade };
})();
/** Two drops with a ledge between them; the lower one is wider. */
function Waterfall() {
  const a = TOP + 7, b = a + 66, c = b + 84;
  const streaks: [number, number, number][] = [[-5, a + 2, b], [2, a + 4, b - 2], [7, a + 3, b], [-15, b + 5, c], [-7, b + 4, c], [1, b + 6, c], [10, b + 4, c], [18, b + 7, c]];
  return (
    <g>
      <path d={ROCK} fill="url(#kRock)" />
      <g stroke="#1f2a22" strokeWidth="2" opacity=".3" fill="none">
        {[-30, -20, 22, 32].map((x, k) => <path key={x} d={`M${FALL + x} ${TOP + 60 + k * 6} l${k % 2 ? 4 : -4} 44 l${k % 2 ? -3 : 5} 46`} />)}
      </g>
      <path d={`M${FALL - 8} ${a} C${FALL - 10} ${a + 22} ${FALL - 11} ${b - 18} ${FALL - 13} ${b} L${FALL + 14} ${b} C${FALL + 12} ${b - 20} ${FALL + 10} ${a + 20} ${FALL + 9} ${a} Z`} fill="url(#kFall)" />
      <path d={`M${FALL - 21} ${b + 1} C${FALL - 23} ${b + 26} ${FALL - 26} ${c - 20} ${FALL - 29} ${c} L${FALL + 33} ${c} C${FALL + 30} ${c - 22} ${FALL + 25} ${b + 24} ${FALL + 23} ${b + 1} Z`} fill="url(#kFall)" />
      <g className="jk-fall" stroke="#fff" strokeLinecap="round" fill="none">
        {streaks.map(([x, y0, y1], k) => <line key={k} x1={FALL + x} x2={r1(FALL + x * 1.25)} y1={y0} y2={y1} strokeWidth={k % 2 ? 1.6 : 2.4} strokeDasharray={['16 8', '26 14', '20 10', '40 20'][k % 4]} opacity=".85" style={{ animationDuration: `${1.1 + (k % 3) * 0.25}s` }} />)}
      </g>
      <ellipse cx={FALL} cy={b + 1} rx="26" ry="5" fill="#fff" opacity=".55" filter="url(#fBlur2)" />
      <ellipse cx={FALL} cy={c - 4} rx="62" ry="15" fill="#fff7e2" opacity=".6" filter="url(#fBlur8)" />
    </g>
  );
}

/** Asian elephant walking left; feet at y=0, about 118 wide and 90 high at scale 1. */
function Elephant({ x, y, s, of: [behind, skin, ear], tusk = false }: { x: number; y: number; s: number; of: Colours['elephant']; tusk?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g fill={behind}>
        <path d="M44 -36 L62 -36 C63 -24 62 -12 63 0 L50 0 C50 -14 47 -24 44 -36 Z M82 -36 L100 -36 C98 -24 97 -14 98 0 L85 0 C86 -12 84 -24 82 -36 Z" />
      </g>
      <g fill={skin}>
        <path d="M9 -3 C4 -4 2 -12 4 -22 C6 -34 7 -44 11 -54 C12 -67 19 -77 29 -79 C36 -82 43 -80 47 -75 C55 -82 66 -88 80 -88 C99 -88 113 -78 117 -62 C121 -44 117 -22 118 0 L103 0 C103 -14 101 -24 96 -34 C84 -28 66 -27 52 -32 C49 -22 48 -12 48 0 L34 0 C35 -14 34 -28 31 -42 C28 -45 24 -46 21 -44 C16 -36 13 -28 12 -18 C12 -13 14 -10 16 -8 C16 -4 12 -2 9 -3 Z" />
        <path d="M116 -66 C122 -56 121 -44 121 -34" stroke={skin} strokeWidth="2" fill="none" />
        <path d="M119.500 -36 L123 -36 L122.500 -27 L119 -28 Z" />
      </g>
      <path d="M34 -72 C44 -74 52 -66 51 -56 C50 -47 45 -40 40 -38 C35 -44 31 -56 34 -72 Z" fill={ear} />
      <path d="M52 -79 C62 -87 74 -88 82 -87.500 C99 -87 112 -78 116.500 -62" stroke="#e8b968" strokeWidth="2" opacity=".7" fill="none" strokeLinecap="round" />
      {tusk && <path d="M19 -44 C15 -38 10 -34 5 -33" stroke="#efe3c4" strokeWidth="2.600" fill="none" strokeLinecap="round" />}
      <circle cx="21" cy="-60" r="1.300" fill="#0d110b" />
    </g>
  );
}

/** Great hornbill flying left: heavy bill with its casque, long tail, broad wings with a pale band. */
function Hornbill({ x, y, s, up = true }: { x: number; y: number; s: number; up?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d={up ? 'M-2 -3 C-6 -18 -2 -31 6 -40 C13 -29 15 -14 11 -2 Z' : 'M0 0 C-2 14 4 25 12 32 C17 22 17 9 12 0 Z'} fill="#38423a" />
      <path d="M-13 -5 C-4 -8 8 -6 16 -3 L42 -5 L44 3 L16 4 C6 7 -6 6 -13 2 Z" fill="#1d2420" />
      <path d="M30 -4.200 L36 -4.600 L37 3.200 L31 3.500 Z" fill="#efe4c8" />
      <path d="M-12 -5 C-16 -10 -23 -10 -27 -7 C-31 -5 -35 -1 -37 4 C-30 2 -20 3 -12 2 Z" fill="#e9ae3e" />
      <path d={up ? 'M2 -4 C4 -22 14 -36 30 -44 C31 -29 26 -13 15 -2 Z' : 'M3 0 C5 16 15 28 31 35 C31 21 26 8 15 0 Z'} fill="#1d2420" />
      <path d={up ? 'M9 -22 C13 -21 21 -22 28 -26 L26 -20 C20 -17 13 -16 8 -17 Z' : 'M9 17 C14 15 22 15 29 18 L27 13 C20 11 13 11 8 12 Z'} fill="#efe4c8" opacity=".85" />
    </g>
  );
}

/** A tall forest tree that frames the view. */
function Tree({ x, y, h, s, seed, of: { trunk, crowns } }: { x: number; y: number; h: number; s: number; seed: number; of: Colours }) {
  const t = y - h;
  return (
    <g>
      <path d={`M${x - 12 * s} ${y} C${x - 5 * s} ${y - h * 0.3} ${x - 6 * s} ${y - h * 0.6} ${x - 34 * s} ${t} L${x - 26 * s} ${t} C${x - 6 * s} ${y - h * 0.72} ${x + 2 * s} ${y - h * 0.72} ${x + 30 * s} ${t - 8} L${x + 38 * s} ${t - 4} C${x + 8 * s} ${y - h * 0.6} ${x + 6 * s} ${y - h * 0.3} ${x + 15 * s} ${y} Z`} fill={trunk} />
      <Clump of={clump(seed, x, t - 4, 190 * s, 44 * s, 15)} fill={crowns[0]} />
      <Clump of={clump(seed + 5, x + 10 * s, t - 24 * s, 150 * s, 32 * s, 11)} fill={crowns[1]} />
      <Clump of={clump(seed + 9, x + 26 * s, t - 44 * s, 100 * s, 17 * s, 8)} fill={crowns[2]} />
    </g>
  );
}

/** Tall grass along the roadside. */
const BLADES = (() => {
  const r = rng(271);
  let d = '';
  for (let x = -420; x < 2020; x += 7) {
    const h = 16 + r() * 30 * (0.5 + 0.5 * Math.sin(x / 90) ** 2), lean = (r() - 0.5) * 16, w = 2 + r() * 2;
    d += `M${x} 506 Q${(x + lean * 0.2).toFixed(1)} ${(506 - h * 0.6).toFixed(1)} ${(x + lean).toFixed(1)} ${(506 - h).toFixed(1)} Q${(x + lean * 0.2 + w).toFixed(1)} ${(506 - h * 0.5).toFixed(1)} ${(x + w * 1.6).toFixed(1)} 506 Z`;
  }
  return d;
})();

function scene(c: Colours) {
  return (
    <>
      <defs>
        <linearGradient id="kFar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.far[0]} /><stop offset=".6" stopColor={c.far[1]} /></linearGradient>
        <linearGradient id="kBack" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.back[0]} /><stop offset=".55" stopColor={c.back[1]} /></linearGradient>
        <linearGradient id="kCliff" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.cliff[0]} /><stop offset=".35" stopColor={c.cliff[1]} /><stop offset="1" stopColor={c.cliff[2]} /></linearGradient>
        <linearGradient id="kRock" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6f6a4e" /><stop offset=".5" stopColor="#54553f" /><stop offset="1" stopColor="#39463a" /></linearGradient>
        <linearGradient id="kFall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fffaf0" stopOpacity=".95" /><stop offset="1" stopColor="#e9f1ee" stopOpacity=".8" /></linearGradient>
        <linearGradient id="kWood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.wood[0]} /><stop offset=".22" stopColor={c.wood[1]} /><stop offset="1" stopColor={c.wood[2]} /></linearGradient>
        <linearGradient id="kGrass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.grass[0]} /><stop offset=".35" stopColor={c.grass[1]} /><stop offset="1" stopColor={c.grass[2]} /></linearGradient>
        <linearGradient id="kHaze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe2ab" stopOpacity="0" /><stop offset=".6" stopColor="#ffe2ab" stopOpacity=".5" /><stop offset="1" stopColor="#ffe2ab" stopOpacity="0" /></linearGradient>
      </defs>
      <circle cx="1270" cy="205" r="230" fill="url(#gSunWarm)" />
      <circle cx="1270" cy="205" r="27" fill="#fff1cf" />
      <g className="tj-far" filter="url(#fBlur2)"><path d={ridge(...FAR)} fill="url(#kFar)" opacity=".9" /></g>
      <rect x="-420" y="250" width="2440" height="110" fill="url(#kHaze)" />
      <g className="tj-far" filter="url(#fBlur1)"><path d={ridge(...BACK)} fill="url(#kBack)" /></g>
      <g className="tj-gulls"><Hornbill x={1128} y={118} s={0.92} /><Hornbill x={1206} y={92} s={0.72} up={false} /><Hornbill x={1066} y={78} s={0.6} /></g>
      <g className="tj-mid">
        <path d={FOREST.sky} fill={c.line} />
        <path d={ridge(...CLIFF)} fill="url(#kCliff)" />
        <path d={FOREST.shade} fill="#142a22" opacity=".2" />
        <path d={FOREST.lit} fill={c.lit[0]} opacity={c.lit[1]} />
        <Waterfall />
        {BANKS.map((b, k) => <circle key={k} cx={b.x} cy={b.y} r={b.r} fill={c.banks[b.tone]} />)}
      </g>
      <rect x="-420" y="300" width="2440" height="120" fill="url(#kHaze)" className="tj-mist" opacity=".7" />
      <g className="tj-mid">
        <path d={canopy(281, 408, 26, 10)} fill="url(#kWood)" />
        <path d="M-420 434 C200 426 900 440 2020 430 L2020 520 L-420 520 Z" fill="url(#kGrass)" />
        <Elephant x={1138} y={462} s={0.86} of={c.elephant} tusk />
        <Elephant x={1244} y={466} s={0.5} of={c.elephant} />
      </g>
      <g className="tj-near">
        <Tree x={30} y={506} h={190} s={0.95} seed={291} of={c} />
        <Tree x={1400} y={506} h={330} s={1.2} seed={307} of={c} />
        <path d={BLADES} fill={c.blades} />
      </g>
    </>
  );
}

/** Same shape as an entry of JOURNEY_ART. */
const COLOURS = lighter(0.48);
export const KHAO_YAI = { C: () => scene(COLOURS), focus: 965, sky: 'linear-gradient(#2d5f7a 0%, #659fa8 32%, #e9c98f 62%, #fbe8ba 80%)', edges: 0.5 };
/** A full afternoon, only at /lab/journey?v=bright (JourneyTrial.tsx). */
export const KHAO_YAI_BRIGHT = { C: () => scene(AFTERNOON), focus: 965, sky: 'linear-gradient(#256f98 0%, #4796b2 24%, #93c6c4 42%, #f3dca2 61%, #fdeec6 78%)', veil: '14, 58, 74' };
