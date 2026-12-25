'use client';

import { useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n/client';
import { fill } from '@/lib/i18n/text';
import type { Seat } from '@/lib/types';

/**
 * Interactive 3D cabin floor-plan. The floor is tilted in 3D and each seat is a
 * small extruded block with a raised backrest. Tap a seat to see its features.
 */
export default function SeatMap3D({ layout, seats }: { layout: Seat[][]; seats: number }) {
  const { t: { seat: t } } = useI18n();
  const [mode, setMode] = useState<'3d' | 'top'>('3d');
  const firstPassenger = useMemo(() => {
    for (let r = 0; r < layout.length; r++)
      for (let c = 0; c < layout[r].length; c++) if (layout[r][c].t === 'captain') return `${r}-${c}`;
    return '1-0';
  }, [layout]);
  const [active, setActive] = useState<string>(firstPassenger);

  const [ar, ac] = active.split('-').map(Number);
  const activeSeat = layout[ar]?.[ac];

  return (
    <div className="seatmap">
      <div className="seatmap-head">
        <div>
          <div className="seatmap-title">{t.title}</div>
          <div className="mut small">{fill(t.hint, { n: seats })}</div>
        </div>
        <div className="seg" role="tablist" aria-label={t.view}>
          <button role="tab" aria-selected={mode === '3d'} className={mode === '3d' ? 'on' : ''} onClick={() => setMode('3d')}>3D</button>
          <button role="tab" aria-selected={mode === 'top'} className={mode === 'top' ? 'on' : ''} onClick={() => setMode('top')}>{t.top}</button>
        </div>
      </div>

      <div className="seatmap-scene">
        <div className={`seatmap-floor ${mode === '3d' ? 'is-3d' : ''}`}>
          <div className="seatmap-dash">
            <span>{t.front}</span>
          </div>
          {layout.map((row, r) => (
            <div className="seat-row" key={r}>
              {row.map((seat, c) => {
                if (seat.t === 'gap') return <div key={c} className="seat-aisle" aria-hidden="true" />;
                const id = `${r}-${c}`;
                const isDriver = seat.t === 'driver';
                return (
                  <button
                    key={c}
                    type="button"
                    className={`seat seat-${seat.t} ${active === id ? 'is-active' : ''}`}
                    onClick={() => setActive(id)}
                    aria-pressed={active === id}
                    aria-label={seat.name ?? t.seat}
                  >
                    <span className="seat-cushion" />
                    <span className="seat-back" />
                    {(seat.t === 'captain') && <span className="seat-arm l" />}
                    {(seat.t === 'captain') && <span className="seat-arm r" />}
                    {isDriver && <span className="seat-wheel" />}
                  </button>
                );
              })}
            </div>
          ))}
          <div className="seatmap-trunk">{t.trunk}</div>
        </div>
      </div>

      {activeSeat && activeSeat.t !== 'gap' && (
        <div className="seat-info" key={active}>
          <div className="seat-info-name">
            <span className={`dot dot-${activeSeat.t}`} /> {activeSeat.name}
          </div>
          <div className="chips">
            {(activeSeat.f ?? []).map((f) => (
              <span key={f} className="chip sm">{f}</span>
            ))}
          </div>
        </div>
      )}

      <div className="seat-legend">
        <span><i className="dot dot-captain" /> {t.captain}</span>
        <span><i className="dot dot-bench" /> {t.bench}</span>
        <span><i className="dot dot-driver" /> {t.driver}</span>
      </div>
    </div>
  );
}
