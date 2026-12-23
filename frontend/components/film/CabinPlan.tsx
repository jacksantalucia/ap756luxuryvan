import type { Vehicle } from '@/lib/types';

/**
 * The cabin from above as a line drawing, made from the seat layout kept in the back office.
 * Every line draws itself in as the scene arrives (CSS, --p on the scene).
 */
export default function CabinPlan({ vehicle }: { vehicle: Vehicle }) {
  const rows = vehicle.seat_layout;
  const long = vehicle.body_style === 'van';
  const gapY = long ? 74 : 92;
  const top = vehicle.body_style === 'sedan' ? 128 : long ? 86 : 104;
  const W = 240;
  const H = top + rows.length * gapY + (vehicle.body_style === 'sedan' ? 74 : 26);
  const cx = W / 2;
  const nose = long ? 26 : 38;

  return (
    <svg className="fm-plan" viewBox={`-2 -2 ${W + 4} ${H + 4}`} role="img" aria-label={`ผังห้องโดยสาร ${vehicle.name} ${vehicle.seats} ที่นั่ง`}>
      <path pathLength={1} className="body" d={`M${cx} 0 C${cx + 62} 0 ${W - 26} ${nose * 0.5} ${W - 20} ${nose + 30} L${W - 16} ${H - 34} Q${W - 18} ${H} ${W - 60} ${H} L60 ${H} Q18 ${H} 16 ${H - 34} L20 ${nose + 30} C26 ${nose * 0.5} ${cx - 62} 0 ${cx} 0 Z`} />
      <path pathLength={1} className="thin" d={`M34 ${top - 22} Q${cx} ${top - 58} ${W - 34} ${top - 22}`} />
      <path pathLength={1} className="thin" d={`M42 ${H - 18} Q${cx} ${H - 8} ${W - 42} ${H - 18}`} />
      <path pathLength={1} className="thin" d={`M20 ${nose + 42} l-14 -7 v12 l14 5 M${W - 20} ${nose + 42} l14 -7 v12 l-14 5`} />
      {rows.map((row, r) => {
        const y = top + r * gapY;
        const captain = row.some((s) => s.t === 'captain');
        const n = row.length;
        return row.map((s, i) => {
          if (s.t === 'gap') return null;
          const w = captain ? 60 : n > 2 ? 46 : 50;
          const spread = captain ? 118 : n > 2 ? 106 : 96;
          const x = cx + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0) - w / 2;
          const h = captain ? 60 : 46;
          return (
            <g key={`${r}-${i}`} className={`seat ${s.t}`} style={{ '--i': r } as React.CSSProperties}>
              <rect pathLength={1} x={x} y={y} width={w} height={h} rx={captain ? 15 : 11} />
              <path pathLength={1} d={`M${x + 8} ${y + h - 13} Q${x + w / 2} ${y + h - 6} ${x + w - 8} ${y + h - 13}`} />
              {captain && <path pathLength={1} d={`M${x + 9} ${y + 12} v${h - 32} M${x + w - 9} ${y + 12} v${h - 32}`} />}
              {s.t === 'driver' && <circle pathLength={1} cx={x + w / 2} cy={y - 10} r={12} />}
            </g>
          );
        });
      })}
    </svg>
  );
}
