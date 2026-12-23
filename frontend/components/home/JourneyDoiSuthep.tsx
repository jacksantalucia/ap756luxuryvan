// Chiang Mai for the Thai Journey (JOURNEY_ART in ThaiJourney.tsx) at night: twinkling sky, moon, misty ridges, the chedi of Wat Phra
// That Doi Suthep in a few plain shapes, and the lamps of the winding path and the stairs up the mountain.
import { SPARK, canopy, ridge, ridgeAt, rng, smooth, type P, type Peak } from './journeyDraw';

const RIDGE: [number, number, number, Peak[]] = [113, 340, 40, [[1080, 110, 170]]];
/** The temple's place on the summit. */
const X = 1080, TOP = Math.round(ridgeAt(...RIDGE, X)) + 4;
const r1 = (v: number) => Math.round(v * 10) / 10;

/** The path from the foothills to the foot of the stairs. */
const TRAIL: P[] = [[1256, 440], [1186, 421], [1148, 405], [1190, 388], [1252, 372], [1262, 356], [1208, 342], [1148, 332], [1124, 320], [1102, 306]];
/** Points along it, closer together the higher it gets. */
const LAMPS = (() => {
  const out: { x: number; y: number; s: number }[] = [];
  let left = 0;
  for (let k = 0; k < TRAIL.length - 1; k++) {
    const [a, b, c, d] = [TRAIL[k - 1] ?? TRAIL[k], TRAIL[k], TRAIL[k + 1], TRAIL[k + 2] ?? TRAIL[k + 1]];
    let was = b;
    for (let j = 1; j <= 24; j++) {
      const t = j / 24, q = (i: 0 | 1) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t ** 3);
      const at: P = [q(0), q(1)], s = 0.55 + 0.45 * ((at[1] - 300) / 140);
      left -= Math.hypot(at[0] - was[0], at[1] - was[1]);
      if (left <= 0) { out.push({ x: r1(at[0]), y: r1(at[1]), s: r1(s * 10) / 10 }); left += 17 * s; }
      was = at;
    }
  }
  return out;
})();
const Lamp = ({ x, y, s }: { x: number; y: number; s: number }) => <><circle cx={x} cy={y} r={r1(9 * s)} fill="url(#dLamp)" /><circle cx={x} cy={y} r={r1(2.1 * s)} fill="#fff0c4" /></>;

function Path() {
  const foot = 306 - TOP, rows = Array.from({ length: 7 }, (_, k) => k / 6);
  const side = (t: number, s: 1 | -1): P => [r1(20 * (1 - t) + s * (7.5 - 4.7 * t)), r1(foot + (4 - foot) * t)]; // t: 0 = foot, 1 = temple
  return (
    <g>
      <path d={smooth(TRAIL)} stroke="#ffb347" strokeWidth="9" opacity=".2" fill="none" filter="url(#fBlur3)" /><path d={smooth(TRAIL)} stroke="#e9b266" strokeWidth="1.6" opacity=".35" fill="none" strokeLinecap="round" />
      {LAMPS.map((l, k) => <Lamp key={k} {...l} />)}
      <g transform={`translate(${X} ${TOP})`}>
        <path d={`M${side(0, -1).join(' ')} L${side(1, -1).join(' ')} L${side(1, 1).join(' ')} L${side(0, 1).join(' ')} Z`} fill="url(#dStair)" />
        {rows.flatMap((t) => ([-1, 1] as const).map((s) => { const [x, y] = side(t, s); return <Lamp key={`${t}${s}`} x={r1(x + s * 2)} y={y} s={r1(7.5 * (1 - t * 0.45)) / 10} />; }))}
      </g>
    </g>
  );
}

/** Half of the chedi's silhouette: three steps, a low body, rings, the bell and a tall spire. */
const HALF = 'M0 -1 L31 -1 L31 -6 L26 -6 L26 -11 L21 -11 L21 -16 L16.500 -16 L15.200 -34 L17.500 -34 L17.500 -37 L14 -37 L14 -41 L11.800 -41 L11.800 -45 C11.400 -55 9.400 -62 4.600 -66 L6 -66 L6 -69 L4 -69 C3 -88 1.500 -108 0 -136 Z';
/** Three flat tones, as if it had three faces: lit, front and in shade. */
const Chedi = () => (
  <g>
    <path d={HALF} transform="scale(-1 1)" fill="#edc26c" /><path d={HALF} fill="#c68d3a" />
    <path d={HALF} transform="scale(-.42 1)" fill="#ffe0a0" /><path d={HALF} transform="scale(.42 1)" fill="#ffe0a0" /><path d="M0 -1.500 V-124" stroke="#ffe0a0" strokeWidth=".8" />
    <path d="M-3.600 -74.500 H3.600 M-3.200 -80 H3.200 M-2.800 -85.500 H2.800 M-2.400 -91 H2.400" stroke="#a87329" strokeWidth="1" opacity=".6" />
    <path d="M-4.200 -110 Q0 -114 4.200 -110 Z" fill="#ffe0a0" />
    <circle cx="0" cy="-136" r="8" fill="url(#dLamp)" /><circle cx="0" cy="-136" r="1.300" fill="#fffbe8" />
  </g>
);

function DoiSuthep() {
  return (
    <>
      <defs>
        <linearGradient id="dStair" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f3cb80" stopOpacity=".95" /><stop offset="1" stopColor="#c08a45" stopOpacity=".25" /></linearGradient>
        <linearGradient id="dWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8f6733" /><stop offset="1" stopColor="#8f6733" stopOpacity="0" /></linearGradient>
        <radialGradient id="dLamp"><stop offset="0" stopColor="#ffd98c" stopOpacity=".85" /><stop offset=".4" stopColor="#ffb650" stopOpacity=".32" /><stop offset="1" stopColor="#ffb650" stopOpacity="0" /></radialGradient>
      </defs>
      <g transform={`translate(${X} ${TOP})`}>
        <circle cy="-54" r="120" fill="url(#gGold)" opacity=".7" />
        <path d="M-46 -1 L46 -1 L52 9 L-52 9 Z" fill="url(#dWall)" /><path d="M-46 -1 H46" stroke="#ffe0a0" strokeWidth="1.200" strokeLinecap="round" />
        <Chedi />
      </g>
      <Path />
    </>
  );
}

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
      <circle cx="1244" cy="70" r="120" fill="url(#gMoon)" />
      <circle cx="1244" cy="70" r="22" fill="#f3f0e3" />
      <g className="tj-far" filter="url(#fBlur2)"><path d={ridge(101, 260, 70, [[500, 60, 180]])} fill="#2a3756" /></g>
      <rect x="-420" y="250" width="2440" height="110" fill="url(#gMistNight)" className="tj-mist" />
      <g className="tj-mid">
        <path d={ridge(...RIDGE)} fill="#18213a" />
        <DoiSuthep />
        {Array.from({ length: 40 }, (_, k) => { const r = rng(k + 131); return <circle key={k} cx={-100 + r() * 1800} cy={400 + r() * 30} r={1.2 + r() * 1.3} fill="#ffcf7a" opacity={0.5 + r() * 0.5} />; })}
      </g>
      <g className="tj-near"><path d={canopy(121, 440, 30, 10)} fill="#0b1020" /></g>
    </>
  );
}

/** Same shape as an entry of JOURNEY_ART. */
export const CHIANG_MAI = { C: ChiangMai, focus: 1080, sky: 'linear-gradient(#03050c 0%, #0b1230 45%, #1d2a4a 72%, #33405f 86%)', night: true };
