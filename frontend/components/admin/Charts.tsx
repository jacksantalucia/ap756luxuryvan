'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

/*
 * Small SVG charts for the back office, following the dataviz rules:
 * thin columns (≤24px) with 4px rounded tops square at the baseline,
 * 2px surface gap between grouped columns, hairline solid gridlines,
 * one y-axis, hover tooltip on every column group, legend for ≥2 series,
 * text in ink colors (never the series color), and a hidden table for screen readers.
 */

export interface Series {
  key: string;
  label: string;
  color: string; // CSS color / var
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

const tick = (v: number, money: boolean) => {
  const s = Math.abs(v) >= 1_000_000 ? `${+(v / 1_000_000).toFixed(1)}M` : Math.abs(v) >= 10_000 ? `${+(v / 1000).toFixed(0)}K` : v.toLocaleString('th-TH');
  return money ? `฿${s}` : s;
};

/** Top-rounded column path: square at the baseline, r=4 at the data end. */
function colPath(x: number, y: number, w: number, h: number) {
  if (h <= 0) return '';
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

export function ColumnChart({
  data,
  series,
  labelKey,
  formatLabel,
  formatTip,
  money = true,
  height = 240,
  title,
}: {
  data: Record<string, number | string>[];
  series: Series[];
  labelKey: string;
  formatLabel?: (v: string, i: number) => string;
  formatTip?: (v: string) => string;
  money?: boolean;
  height?: number;
  title: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [width, setWidth] = useState(760);
  // Draw at the real pixel width so text stays 11px on phones instead of being scaled down.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const W = width;
  const pad = { l: 52, r: 8, t: 10, b: 26 };
  const innerW = W - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;

  const max = useMemo(() => niceMax(Math.max(0, ...data.flatMap((d) => series.map((s) => Number(d[s.key]) || 0)))), [data, series]);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const band = innerW / Math.max(1, data.length);
  const gap = 2;
  const colW = Math.max(2, Math.min(24, (band * 0.7 - gap * (series.length - 1)) / series.length));
  const groupW = colW * series.length + gap * (series.length - 1);
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(3, Math.floor(innerW / 64))));
  const fmtMoney = (v: number) => (money ? '฿' : '') + v.toLocaleString('th-TH');

  return (
    <div className="chart" ref={wrap} onMouseLeave={() => setHover(null)}>
      {series.length > 1 && (
        <div className="legend" style={{ marginBottom: 8 }}>
          {series.map((s) => (
            <span key={s.key}>
              <i style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      )}
      <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={title}>
        <g className="grid">
          {ticks.map((t, i) => {
            const y = pad.t + innerH - (t / max) * innerH;
            return (
              <g key={i}>
                {i > 0 && <line x1={pad.l} x2={W - pad.r} y1={y} y2={y} />}
                <text x={pad.l - 8} y={y + 4} textAnchor="end">
                  {tick(t, money)}
                </text>
              </g>
            );
          })}
        </g>
        {data.map((d, i) => {
          const x0 = pad.l + i * band + (band - groupW) / 2;
          return (
            <g key={i}>
              {hover === i && <rect className="colhover" x={pad.l + i * band} y={pad.t} width={band} height={innerH} />}
              {series.map((s, j) => {
                const v = Number(d[s.key]) || 0;
                const h = (v / max) * innerH;
                return <path key={s.key} d={colPath(x0 + j * (colW + gap), pad.t + innerH - h, colW, h)} fill={s.color} />;
              })}
              {i % labelEvery === 0 && (
                <text x={pad.l + i * band + band / 2} y={height - 8} textAnchor="middle">
                  {formatLabel ? formatLabel(String(d[labelKey]), i) : String(d[labelKey])}
                </text>
              )}
              <rect className="hit" x={pad.l + i * band} y={pad.t} width={band} height={innerH + 4} onMouseEnter={() => setHover(i)} />
            </g>
          );
        })}
        <line className="base" x1={pad.l} x2={W - pad.r} y1={pad.t + innerH} y2={pad.t + innerH} />
      </svg>
      {hover !== null && wrap.current && (
        <div className="tip" style={{ left: `${((pad.l + hover * band + band / 2) / W) * 100}%`, top: pad.t + 4 }}>
          <b>{formatTip ? formatTip(String(data[hover][labelKey])) : String(data[hover][labelKey])}</b>
          {series.map((s) => (
            <div className="k" key={s.key}>
              <i style={{ background: s.color }} />
              {s.label}: {fmtMoney(Number(data[hover][s.key]) || 0)}
            </div>
          ))}
        </div>
      )}
      <table className="sr">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th>{labelKey}</th>
            {series.map((s) => (
              <th key={s.key}>{s.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((d, i) => (
            <tr key={i}>
              <td>{String(d[labelKey])}</td>
              {series.map((s) => (
                <td key={s.key}>{fmtMoney(Number(d[s.key]) || 0)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Ranked horizontal bars (single series): name + value, thin track. */
export function BarList({ rows, format }: { rows: { label: string; value: number; sub?: string }[]; format: (v: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="hbar">
      {rows.map((r) => (
        <div className="hbar-row" key={r.label} title={`${r.label}: ${format(r.value)}`}>
          <span className="sm" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {r.label}
          </span>
          <span className="sm b num">
            {format(r.value)}
            {r.sub && <span className="mut xs" style={{ fontWeight: 400 }}> · {r.sub}</span>}
          </span>
          <div className="hbar-track">
            <div className="hbar-fill" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}
