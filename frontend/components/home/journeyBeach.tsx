// Coconut palms and beach ponies for the Thai Journey's Hua Hin (JourneyHuaHin.tsx, and the lab's JourneyHuaHinBright.tsx).
import { rng, smooth, type P } from './journeyDraw';

const f1 = (v: number) => v.toFixed(1);
const span = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, k) => from + k * step);

export type Coat = { body: string; far: string; mane: string; cloth: string; trim: string; light: string };
const CHESTNUT: Coat = { body: '#96603a', far: '#6b3f26', mane: '#4a2a19', cloth: '#c22a3a', trim: '#f3c35a', light: '#c98d5e' };
/** One of the ponies that walk Hua Hin's beach. */
export function Pony({ x, y, s, coat = CHESTNUT }: { x: number; y: number; s: number; coat?: Coat }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="46" cy="1" rx="46" ry="4" fill="#a97e50" opacity=".35" />
      <path d="M45 -34 L54 -34 C53 -24 57 -14 53 0 L48 0 C50 -13 46 -22 45 -34 Z M74 -36 L84 -40 C81 -27 78 -22 80 -12 L77 0 L72 0 L74 -13 C71 -22 75 -28 74 -36 Z" fill={coat.far} />
      <path d="M2 -60 C5 -68 11 -76 17 -79 L18 -86 L22 -80 C31 -78 37 -68 44 -61 C54 -58 64 -61 74 -62 C84 -62 90 -55 90 -45 C90 -36 84 -30 86 -18 L91 0 L85 0 L80 -16 C77 -24 77 -30 74 -34 C64 -30 52 -30 44 -33 C43 -24 42 -14 41 0 L35 0 C36 -14 34 -24 33 -36 C28 -42 27 -50 25 -58 C20 -58 14 -56 9 -53 C5 -52 1 -55 2 -60 Z" fill={coat.body} />
      <path d="M20 -83 C31 -82 40 -72 47 -60 C41 -58 36 -60 33 -64 C30 -70 26 -75 19 -77 Z M88 -56 C97 -50 97 -34 93 -20 C89 -28 87 -40 86 -52 Z" fill={coat.mane} />
      <path d="M46 -57 C58 -53 74 -54 86 -58" stroke={coat.light} strokeWidth="2" opacity=".6" fill="none" />
      <path d="M35 0 L35.300 -4 L41 -4 L41 0 Z M85 0 L84 -4 L90 -4 L91 0 Z M48 0 L49 -4 L53 -4 L53 0 Z M72 0 L73 -4 L77.500 -4 L77 0 Z" fill={coat.mane} />
      <path d="M8.500 -71 L10 -53.500 M8 -64 C13 -62 19 -64 24 -70" stroke={coat.cloth} strokeWidth="1.300" fill="none" />
      <path d="M50 -61 C58 -59 66 -60 72 -62 L74 -46 C66 -43 58 -43 51 -46 Z" fill={coat.cloth} /><path d="M50 -61 C58 -59 66 -60 72 -62" stroke={coat.trim} strokeWidth="1.6" fill="none" />
      <circle cx="13" cy="-69" r="1.300" fill="#1c0f08" />
    </g>
  );
}

/** Coconut palm: ringed, curving trunk and feathered fronds that bow under their own weight. */
export function palm(seed: number, x: number, y: number, h: number, lean: number, s: number) {
  const r = rng(seed), tx = x + lean, ty = y - h;
  const mid = (t: number): P => [x + lean * t * t, y - h * t]; // the trunk leans more the higher it gets
  const w = (t: number) => (8 - 4.4 * t + 5 * Math.exp(-t * 14)) * s;
  const ts = span(0, 1, 0.125);
  const trunk = `${smooth(ts.map((t): P => [mid(t)[0] - w(t), mid(t)[1]]))} L${f1(tx + w(1))} ${f1(ty)} ${smooth([...ts].reverse().map((t): P => [mid(t)[0] + w(t), mid(t)[1]])).replace(/^M/, 'L')} Z`;
  let rings = '';
  for (let t = 0.05; t < 0.97; t += 0.045) { const [a, b] = mid(t), q = w(t); rings += `M${f1(a - q)} ${f1(b)}Q${f1(a)} ${f1(b + 3 * s)} ${f1(a + q)} ${f1(b)}`; }
  const frond = (deg: number, len: number, drop: number) => {
    const a = (deg * Math.PI) / 180, at = (u: number): P => [tx + Math.cos(a) * len * u, ty + Math.sin(a) * len * u + drop * len * u * u];
    let d = '';
    for (let u = 0.1; u <= 1; u += 0.062) {
      const [px, py] = at(u), [qx, qy] = at(u + 0.02), dir = Math.atan2(qy - py, qx - px), l = len * 0.42 * Math.sin(Math.PI * (0.16 + 0.8 * u)) ** 0.7;
      for (const side of [-1, 1]) {
        const b = dir + side * 0.82, ex = px + Math.cos(b) * l, ey = py + Math.sin(b) * l + l * 0.42, cx = px + Math.cos(b) * l * 0.55, cy = py + Math.sin(b) * l * 0.55;
        d += `M${f1(px)} ${f1(py)}Q${f1(cx)} ${f1(cy - 2.4 * s)} ${f1(ex)} ${f1(ey)}Q${f1(cx)} ${f1(cy + 3.4 * s)} ${f1(qx)} ${f1(qy)}Z`;
      }
    }
    return { d, rib: `M${f1(tx)} ${f1(ty)}Q${at(0.5).map((v, k) => f1(v - (k ? drop * len * 0.25 : 0))).join(' ')} ${at(1).map(f1).join(' ')}` };
  };
  const make = (angles: number[], size: number, drop: number) => angles.map((g) => frond(g + (r() - 0.5) * 9, (size + r() * 22) * s, drop + r() * 0.16));
  const join = (all: { d: string; rib: string }[]) => ({ d: all.map((q) => q.d).join(''), rib: all.map((q) => q.rib).join('') });
  return { tx, ty, s, trunk, rings, back: join(make([-172, -136, -98, -58, -22, 6, 172], 104, 0.62)), front: join(make([-155, -118, -78, -40, -8, 188], 112, 0.5)) };
}
export const PALMS = [palm(351, 70, 508, 262, 78, 1.12), palm(359, 1470, 508, 352, -118, 1.2), palm(367, 1580, 508, 268, -46, 1.05)];
export type Leaf = { back: string; backRib: string; front: string; frontRib: string; trunk: [string, string]; rings: string; nuts: [string, string] };
const SUNLIT: Leaf = { back: '#3f8a4a', backRib: '#5d9a4a', front: '#63ad4f', frontRib: '#b4d36c', trunk: ['#8d6b49', '#cfa97c'], rings: '#7a5a3c', nuts: ['#a96d2c', '#c98a3c'] };
export const Palm = ({ of: p, leaf = SUNLIT }: { of: ReturnType<typeof palm>; leaf?: Leaf }) => (
  <g>
    <linearGradient id="hTrunk" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor={leaf.trunk[0]} /><stop offset="1" stopColor={leaf.trunk[1]} /></linearGradient>
    <path d={p.back.d} fill={leaf.back} /><path d={p.back.rib} stroke={leaf.backRib} strokeWidth={1.6 * p.s} fill="none" />
    <path d={p.trunk} fill="url(#hTrunk)" /><path d={p.rings} stroke={leaf.rings} strokeWidth="1.300" opacity=".55" fill="none" />
    <path d={p.front.d} fill={leaf.front} /><path d={p.front.rib} stroke={leaf.frontRib} strokeWidth={1.8 * p.s} fill="none" />
    <g>{[[-7, 5], [6, 7], [0, 10]].map(([dx, dy], k) => <circle key={k} cx={p.tx + dx * p.s} cy={p.ty + dy * p.s} r={5.4 * p.s} fill={leaf.nuts[k === 2 ? 1 : 0]} />)}</g>
  </g>
);
