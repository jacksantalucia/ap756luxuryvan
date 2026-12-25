import type { CSSProperties } from 'react';

/**
 * Line-art scenes for the service cards and the GPS standard (Services.tsx): CSS/SVG only, no photos.
 * They run only while the section is on screen (.live from ServiceMotion) and stand still
 * with reduced motion. Every element that moves also has a still position of its own.
 */

const v = (vars: Record<string, string | number>) => vars as CSSProperties;

/** Stars: x, y, radius. Every third one twinkles. */
const STARS: [number, number, number][] = [
  [22, 20, 0.9], [58, 44, 0.6], [96, 14, 0.7], [128, 36, 0.5], [170, 10, 0.8], [206, 28, 0.6],
  [244, 12, 0.7], [292, 38, 0.9], [330, 18, 0.6], [314, 64, 0.5], [38, 76, 0.5], [146, 66, 0.4],
];

function Stars() {
  return (
    <g className="sv-stars">
      {STARS.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} className={i % 3 === 0 ? 'sv-tw' : undefined} style={v({ '--k': i })} />
      ))}
    </g>
  );
}

/** Airport: runway lights running into the distance, a plane climbing out, a name sign held up. */
const HZ = 92; // horizon
export function AirportScene({ sign }: { sign: string }) {
  // Runway edge lights, placed with perspective (t = 0 at the horizon, 1 at the bottom edge).
  const lights = [0.04, 0.12, 0.23, 0.38, 0.58, 0.84];
  // Distant city lights on the horizon.
  const city = [6, 18, 27, 41, 52, 66, 79, 88, 101, 117, 128, 236, 249, 258, 271, 284, 296, 309, 322, 337, 351];
  const edge = (t: number, side: -1 | 1) => 180 + side * (26 + 150 * t);
  return (
    <div className="sv-scene sv-air" aria-hidden="true">
      <svg viewBox="0 0 360 180" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="svRunway" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity=".02" />
            <stop offset="1" stopColor="#fff" stopOpacity=".12" />
          </linearGradient>
          <radialGradient id="svHorizon">
            <stop offset="0" stopColor="#e02438" stopOpacity=".6" />
            <stop offset="1" stopColor="#e02438" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="svTrail" gradientUnits="userSpaceOnUse" x1="-22" y1="0" x2="-150" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity=".55" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <Stars />
        <ellipse cx="180" cy={HZ} rx="160" ry="22" fill="url(#svHorizon)" />
        <rect x="0" y={HZ} width="360" height={180 - HZ} fill="rgba(0,0,0,.3)" />
        <line x1="0" y1={HZ} x2="360" y2={HZ} stroke="rgba(255,255,255,.12)" />
        {city.map((x, i) => (
          <circle key={x} cx={x} cy={HZ - 2 - (i % 3)} r={0.7} className={i % 4 === 0 ? 'sv-city r' : 'sv-city'} />
        ))}
        <polygon points={`${edge(0, -1)},${HZ} ${edge(0, 1)},${HZ} ${edge(1, 1)},${HZ + 88} ${edge(1, -1)},${HZ + 88}`} fill="url(#svRunway)" stroke="rgba(255,255,255,.3)" />
        <path d={`M180 ${HZ + 3}v3M180 ${HZ + 11}v5M180 ${HZ + 23}v8M180 ${HZ + 40}v11M180 ${HZ + 62}v16`} stroke="rgba(255,255,255,.7)" strokeWidth="1.8" />
        {lights.map((t, k) => {
          const y = HZ + 88 * t;
          const r = 1 + 2 * t;
          return (
            <g key={t} className="sv-rwl" style={v({ '--k': lights.length - 1 - k })}>
              <circle cx={edge(t, -1)} cy={y} r={r} />
              <circle cx={edge(t, 1)} cy={y} r={r} />
            </g>
          );
        })}
        {/* Drawn around (0,0) facing right; the attribute is its still position. */}
        <g className="sv-plane" transform="translate(126 44) rotate(-12)">
          <line x1="-22" y1="0" x2="-150" y2="0" stroke="url(#svTrail)" strokeWidth="1.3" />
          <path
            fill="#f3f3f6"
            d="M20 0C20-1.6 18.5-2.4 16-2.4L-14-2.4-17.5-9.5-20.5-9.5-20-1-20.5.6C-18 1.8-14 2.4-10 2.4L16 2.4C18.5 2.4 20 1.6 20 0Z"
          />
          <path fill="#d9d9de" d="M4 1.2-6 7.6-9.6 7.6-3 1.2ZM-15 .2-20.5 3.6-22.4 3.6-18-.4Z" />
          <ellipse cx="-1.5" cy="4.6" rx="3.2" ry="1.3" fill="#c9c9cf" />
          <circle cx="-19" cy="-9.6" r="1.1" fill="#ff5a68" className="sv-blink" />
        </g>
      </svg>
      <div className="sv-sign">
        <b>AP756</b>
        <span>{sign}</span>
      </div>
    </div>
  );
}

/** Night city: towers with lit windows, a beacon, tail lights and headlights streaming past. */
const BACK: [number, number, number][] = [
  [-4, 30, 96], [24, 26, 74], [48, 36, 104], [82, 22, 62], [102, 34, 86], [134, 26, 70], [158, 30, 40],
  [186, 34, 80], [218, 24, 64], [240, 40, 98], [278, 26, 72], [302, 32, 88], [332, 32, 66],
];
const FRONT: [number, number, number][] = [
  [0, 40, 116], [44, 34, 104], [80, 46, 124], [128, 40, 98], [170, 52, 112], [224, 36, 102], [262, 44, 120], [308, 52, 108],
];
const GROUND = 150;

function windows(x: number, w: number, top: number, seed: number, dim: boolean) {
  const out: { x: number; y: number; cls: string; k: number }[] = [];
  let k = 0;
  for (let wy = top + 6; wy < GROUND - 5; wy += 7) {
    for (let wx = x + 4; wx + 2.4 <= x + w - 3; wx += 6) {
      const h = (seed * 31 + Math.round(wx) * 7 + wy * 13) % 17;
      if (h < (dim ? 3 : 6)) out.push({ x: wx, y: wy, cls: `sv-win${h === 0 ? ' r' : ''}${h === 2 && !dim ? ' tw' : ''}${dim ? ' dim' : ''}`, k: k++ });
    }
  }
  return out;
}

export function CityScene() {
  // Light streaks: y, length, duration, delay, still x. Tail lights run right, headlights run left.
  const tails: [number, number, string, string, number][] = [
    [160, 30, '3.6s', '-0.4s', 40], [160, 22, '4.4s', '-2.6s', 210], [161, 26, '5.2s', '-4.1s', 300],
  ];
  const heads: [number, number, string, string, number][] = [
    [169, 34, '3.2s', '-1.2s', 120], [169, 24, '4.8s', '-3.3s', 260],
  ];
  return (
    <div className="sv-scene sv-biz" aria-hidden="true">
      <svg viewBox="0 0 360 180" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="svTail" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="34" y2="0">
            <stop offset="0" stopColor="#e02438" stopOpacity="0" />
            <stop offset="1" stopColor="#ff5a68" />
          </linearGradient>
          <linearGradient id="svHead" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="34" y2="0">
            <stop offset="0" stopColor="#fff" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <Stars />
        <g className="sv-bk">
          {BACK.map(([x, w, top]) => (
            <rect key={x} x={x} y={top} width={w} height={GROUND - top} />
          ))}
        </g>
        <line x1="173" y1="40" x2="173" y2="24" stroke="rgba(255,255,255,.3)" />
        <circle cx="173" cy="24" r="1.6" fill="#ff5a68" className="sv-blink" />
        {BACK.flatMap(([x, w, top], i) => windows(x, w, top, i + 3, true)).map((p, i) => (
          <rect key={`b${i}`} x={p.x} y={p.y} width="2.2" height="3" className={p.cls} />
        ))}
        <g className="sv-fr">
          {FRONT.map(([x, w, top]) => (
            <rect key={x} x={x} y={top} width={w} height={GROUND - top} />
          ))}
        </g>
        {FRONT.flatMap(([x, w, top], i) => windows(x, w, top, i + 11, false)).map((p, i) => (
          <rect key={`f${i}`} x={p.x} y={p.y} width="2.4" height="3.2" className={p.cls} style={v({ '--k': p.k })} />
        ))}
        <rect x="0" y={GROUND} width="360" height={180 - GROUND} fill="rgba(0,0,0,.35)" />
        <line x1="0" y1={GROUND + 1} x2="360" y2={GROUND + 1} stroke="rgba(255,255,255,.14)" />
        <line x1="0" y1="164.5" x2="360" y2="164.5" stroke="rgba(255,255,255,.08)" strokeDasharray="8 10" />
        {tails.map(([y, len, t, dl, x], i) => (
          <line key={`t${i}`} x1="0" y1={y} x2={len} y2={y} stroke="url(#svTail)" strokeWidth="2.2" strokeLinecap="round" className="sv-flow" style={v({ '--t': t, '--dl': dl, '--x': `${x}px` })} />
        ))}
        {heads.map(([y, len, t, dl, x], i) => (
          <line key={`h${i}`} x1="0" y1={y} x2={len} y2={y} stroke="url(#svHead)" strokeWidth="2.2" strokeLinecap="round" className="sv-flow l" style={v({ '--t': t, '--dl': dl, '--x': `${x}px` })} />
        ))}
      </svg>
    </div>
  );
}

/** Up-country trip: a road winding toward the hills under a low red sun, palms swaying. */
const PALM =
  'M12 22V11M12 11c-2-3-6-3.5-8-2 2.5-.2 4.5.5 6 2M12 11c2-3 6-3.5 8-2-2.5-.2-4.5.5-6 2M12 11c-1-3.5-4-5.5-7-5 2.5 1 4.5 2.5 5.5 4.5M12 11c1-3.5 4-5.5 7-5-2.5 1-4.5 2.5-5.5 4.5M8 22h8';

export function TripScene() {
  return (
    <div className="sv-scene sv-trip" aria-hidden="true">
      <svg viewBox="0 0 360 180" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="svSun" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ff7f8a" />
            <stop offset=".55" stopColor="#e02438" />
            <stop offset="1" stopColor="#6d0c18" />
          </linearGradient>
          <radialGradient id="svHalo">
            <stop offset="0" stopColor="#e02438" stopOpacity=".5" />
            <stop offset="1" stopColor="#e02438" stopOpacity="0" />
          </radialGradient>
        </defs>
        <Stars />
        <circle cx="236" cy="100" r="84" fill="url(#svHalo)" />
        <circle cx="236" cy="100" r="40" fill="url(#svSun)" className="sv-sun" />
        <path className="sv-ridge" d="M0 122 34 104 62 114 104 86 146 110 182 98 214 116 252 92 292 112 326 100 360 108V180H0Z" />
        <path className="sv-ridge front" d="M0 138 46 120 88 132 128 116 170 134 206 126 248 138 300 122 360 136V180H0Z" />
        <path d="M104 180C150 162 206 148 214 128H220C226 148 246 164 262 180Z" fill="#0b0b0e" stroke="rgba(255,255,255,.2)" />
        <path className="sv-lane" d="M183 180C200 162 214 146 217 129" />
        <path className="sv-bird" d="M-4 0q2-1.8 4 0q2-1.8 4 0" style={v({ '--bx': '112px', '--by': '54px' })} />
        <path className="sv-bird" d="M-3 0q1.5-1.4 3 0q1.5-1.4 3 0" style={v({ '--bx': '128px', '--by': '46px', '--bd': '-5s' })} />
        <g transform="translate(18 82) scale(3.4)">
          <path className="sv-palm" d={PALM} />
        </g>
        <g transform="translate(66 104) scale(2.4)">
          <path className="sv-palm b" d={PALM} />
        </g>
      </svg>
    </div>
  );
}

/**
 * GPS: a street grid with the route, a van dot moving along it and a pulsing destination.
 * The route always fits whole (meet); the grid and streets run on past the viewBox to fill
 * whatever shape the cell has (the svg shows its overflow, the cell clips it).
 */
export function GpsMap() {
  const route = 'M22 112C74 112 84 52 138 56S206 112 258 84 300 36 306 30';
  return (
    <svg className="sv-map" viewBox="0 0 330 150" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <defs>
        <pattern id="svGrid" width="15" height="15" patternUnits="userSpaceOnUse">
          <path d="M15 0H0V15" fill="none" stroke="rgba(255,255,255,.045)" />
        </pattern>
        <linearGradient id="svRoute" x1="0" x2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".55" />
          <stop offset="1" stopColor="#ff5a68" />
        </linearGradient>
        <filter id="svGlow" x="-20%" y="-60%" width="140%" height="220%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      <rect x="-600" y="-300" width="1530" height="750" fill="url(#svGrid)" />
      <path d="M-600 78H930M-600 28H140M96-300V450M222-300 318 450M180 450 214-300M-600 132H60" stroke="rgba(255,255,255,.05)" strokeWidth="7" />
      <path id="svGpsPath" d={route} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="12" strokeLinecap="round" />
      <path d={route} fill="none" stroke="#e02438" strokeWidth="6" opacity=".55" filter="url(#svGlow)" />
      <path d={route} fill="none" stroke="url(#svRoute)" strokeWidth="2.4" strokeDasharray="5 6" strokeLinecap="round" className="sv-dash" />
      <circle cx="22" cy="112" r="5" fill="#fff" />
      <circle cx="22" cy="112" r="9" fill="none" stroke="rgba(255,255,255,.3)" />
      <circle cx="306" cy="30" r="6.5" fill="#e02438" />
      <circle cx="306" cy="30" r="6.5" fill="none" stroke="#ff5a68" className="sv-pulse" />
      <circle cx="306" cy="30" r="2.2" fill="#fff" />
      <g>
        <circle r="10" fill="rgba(224,36,56,.28)" />
        <circle r="4.6" fill="#fff" />
        <animateMotion dur="8s" repeatCount="indefinite" calcMode="linear">
          <mpath href="#svGpsPath" />
        </animateMotion>
      </g>
    </svg>
  );
}
