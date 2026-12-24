'use client';

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';

/*
 * Small SVG charts for the back office, following the dataviz rules:
 * thin columns (≤24px) with 5px rounded tops square at the baseline,
 * 2px surface gap between grouped columns, dashed hairline gridlines,
 * smooth (monotone) lines with a fading area under a single series,
 * one y-axis, hover tooltip on every column group, legend for ≥2 series,
 * text in ink colors (never the series color), and a hidden table for screen readers.
 */

export interface Series {
  key: string;
  label: string;
  color: string; // CSS color / var
}

/** The chart as a table, for screen readers. A table ignores .sr's 1px height and would make the page longer, so a box hides it. */
function SrTable({ children }: { children: ReactNode }) {
  return (
    <div className="sr">
      <table>{children}</table>
    </div>
  );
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

/**
 * Smooth path through points using monotone cubic interpolation (Fritsch–Carlson):
 * curves never overshoot the data, so a flat day stays flat and no fake peaks appear.
 */
function smoothPath(p: [number, number][]): string {
  const n = p.length;
  if (n === 0) return '';
  if (n < 3) return 'M' + p.map(([x, y]) => `${x},${y}`).join('L');
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(p[i + 1][0] - p[i][0]);
    m.push((p[i + 1][1] - p[i][1]) / (dx[i] || 1));
  }
  const t: number[] = [m[0]];
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2);
  t.push(m[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i];
    const b = t[i + 1] / m[i];
    const h = a * a + b * b;
    if (h > 9) { const k = 3 / Math.sqrt(h); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
  }
  let d = `M${p[0][0]},${p[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += `C${p[i][0] + h},${p[i][1] + t[i] * h} ${p[i + 1][0] - h},${p[i + 1][1] - t[i + 1] * h} ${p[i + 1][0]},${p[i + 1][1]}`;
  }
  return d;
}

/** Top-rounded column path: square at the baseline, r=5 at the data end. */
function colPath(x: number, y: number, w: number, h: number) {
  if (h <= 0) return '';
  const r = Math.min(5, w / 2, h);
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
              {series.map((s, j) => {
                const v = Number(d[s.key]) || 0;
                const h = (v / max) * innerH;
                return <path key={s.key} className={`bar ${hover !== null && hover !== i ? 'dim' : ''}`} d={colPath(x0 + j * (colW + gap), pad.t + innerH - h, colW, h)} fill={s.color} />;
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
      <SrTable>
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
      </SrTable>
    </div>
  );
}

function useWidth(initial = 760) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, width };
}

/**
 * Line / area chart over time: 2px lines, soft area under a single series,
 * crosshair + tooltip on hover, legend for ≥2 series, one y-axis.
 */
export function LineChart({
  data,
  series,
  labelKey,
  formatLabel,
  formatTip,
  money = true,
  height = 240,
  area = true,
  title,
}: {
  data: Record<string, number | string>[];
  series: Series[];
  labelKey: string;
  formatLabel?: (v: string, i: number) => string;
  formatTip?: (v: string) => string;
  money?: boolean;
  height?: number;
  area?: boolean;
  title: string;
}) {
  const { ref, width: W } = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const gid = 'lg' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const pad = { l: 52, r: 12, t: 12, b: 26 };
  const innerW = W - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const vals = data.flatMap((d) => series.map((s) => Number(d[s.key]) || 0));
  const minV = Math.min(0, ...vals);
  const max = niceMax(Math.max(0, ...vals));
  const min = minV < 0 ? -niceMax(-minV) : 0;
  const span = max - min || 1;
  const n = Math.max(1, data.length - 1);
  const x = (i: number) => pad.l + (i / n) * innerW;
  const y = (v: number) => pad.t + innerH - ((v - min) / span) * innerH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => min + f * span);
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(3, Math.floor(innerW / 70))));
  const fmt = (v: number) => (v < 0 ? '−' : '') + (money ? '฿' : '') + Math.abs(v).toLocaleString('th-TH');

  const onMove = (e: React.MouseEvent<SVGRectElement>) => {
    const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    setHover(Math.max(0, Math.min(data.length - 1, Math.round(((px - pad.l) / innerW) * n))));
  };

  return (
    <div className="chart" ref={ref} onMouseLeave={() => setHover(null)}>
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
          {ticks.map((t, i) => (
            <g key={i}>
              {(i > 0 || min < 0) && <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} />}
              <text x={pad.l - 8} y={y(t) + 4} textAnchor="end">{tick(t, money)}</text>
            </g>
          ))}
        </g>
        <line className="base" x1={pad.l} x2={W - pad.r} y1={y(0)} y2={y(0)} />
        {area && series.length === 1 && (
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={series[0].color} stopOpacity={0.26} />
              <stop offset="1" stopColor={series[0].color} stopOpacity={0} />
            </linearGradient>
          </defs>
        )}
        {series.map((s) => {
          const pts = data.map((d, i) => [x(i), y(Number(d[s.key]) || 0)] as [number, number]);
          const line = smoothPath(pts);
          return (
            <g key={s.key}>
              {area && series.length === 1 && <path fill={`url(#${gid})`} d={`${line}L${x(data.length - 1)},${y(min < 0 ? min : 0)}L${x(0)},${y(min < 0 ? min : 0)}Z`} />}
              <path className="line" stroke={s.color} d={line} />
            </g>
          );
        })}
        {data.map((d, i) =>
          i % labelEvery === 0 ? (
            <text key={i} x={x(i)} y={height - 8} textAnchor="middle">{formatLabel ? formatLabel(String(d[labelKey]), i) : String(d[labelKey])}</text>
          ) : null,
        )}
        {hover !== null && (
          <g>
            <line className="xhair" x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + innerH} />
            {series.map((s) => <circle key={s.key} className="dot" cx={x(hover)} cy={y(Number(data[hover][s.key]) || 0)} r={5} fill={s.color} />)}
          </g>
        )}
        <rect className="hit" x={pad.l} y={pad.t} width={innerW} height={innerH} onMouseMove={onMove} />
      </svg>
      {hover !== null && (
        <div className="tip" style={{ left: `${(x(hover) / W) * 100}%`, top: pad.t + 4 }}>
          <b>{formatTip ? formatTip(String(data[hover][labelKey])) : String(data[hover][labelKey])}</b>
          {series.map((s) => (
            <div className="k" key={s.key}><i style={{ background: s.color }} />{s.label}: {fmt(Number(data[hover][s.key]) || 0)}</div>
          ))}
        </div>
      )}
      <SrTable>
        <caption>{title}</caption>
        <thead><tr><th>{labelKey}</th>{series.map((s) => <th key={s.key}>{s.label}</th>)}</tr></thead>
        <tbody>{data.map((d, i) => <tr key={i}><td>{String(d[labelKey])}</td>{series.map((s) => <td key={s.key}>{fmt(Number(d[s.key]) || 0)}</td>)}</tr>)}</tbody>
      </SrTable>
    </div>
  );
}

/** Tiny trend line for stat tiles (no axes); the tile's number is the headline. */
export function Sparkline({ values, color = 'currentColor', label }: { values: number[]; color?: string; label: string }) {
  if (values.length < 2) return null;
  const W = 200;
  const H = 34;
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * W, H - 2 - (v / max) * (H - 4)] as [number, number]);
  const line = smoothPath(pts);
  return (
    <div className="spark">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label}>
        <path d={`${line}L${W},${H}L0,${H}Z`} fill={color} opacity={0.16} />
        <path d={line} fill="none" stroke={color} strokeWidth={2.25} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
    </div>
  );
}

/** Part-to-whole donut with a center total, legend with values, hover highlight. */
export function Donut({
  rows,
  format,
  centerLabel,
  title,
}: {
  rows: { key: string; label: string; value: number; color: string }[];
  format: (v: number) => string;
  centerLabel: string;
  title: string;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const total = rows.reduce((s, r) => s + r.value, 0);
  const R = 64;
  const r = 46;
  const cx = 75;
  const gapAngle = rows.filter((x) => x.value > 0).length > 1 ? 0.04 : 0;
  let a0 = -Math.PI / 2;
  const arcs = rows
    .filter((x) => x.value > 0)
    .map((row) => {
      const sweep = (row.value / (total || 1)) * Math.PI * 2;
      const s = a0 + gapAngle / 2;
      const e = a0 + sweep - gapAngle / 2;
      a0 += sweep;
      const large = e - s > Math.PI ? 1 : 0;
      const p = (rad: number, ang: number) => `${cx + rad * Math.cos(ang)},${cx + rad * Math.sin(ang)}`;
      const d =
        sweep >= Math.PI * 2 - 1e-6
          ? `M${cx},${cx - R}A${R},${R} 0 1 1 ${cx - 0.01},${cx - R}ZM${cx},${cx - r}A${r},${r} 0 1 0 ${cx + 0.01},${cx - r}Z`
          : `M${p(R, s)}A${R},${R} 0 ${large} 1 ${p(R, e)}L${p(r, e)}A${r},${r} 0 ${large} 0 ${p(r, s)}Z`;
      return { ...row, d };
    });
  const shown = hover ? rows.find((x) => x.key === hover) : null;

  return (
    <div className={`donut ${hover ? 'hovering' : ''}`} onMouseLeave={() => setHover(null)}>
      <svg viewBox="0 0 150 150" role="img" aria-label={title}>
        {total === 0 && <circle cx={cx} cy={cx} r={(R + r) / 2} fill="none" stroke="var(--grey-soft)" strokeWidth={R - r} />}
        {arcs.map((a) => (
          <path key={a.key} className={`seg-arc ${hover === a.key ? 'on' : ''}`} d={a.d} fill={a.color} fillRule="evenodd" onMouseEnter={() => setHover(a.key)}>
            <title>{`${a.label}: ${format(a.value)} (${Math.round((a.value / total) * 100)}%)`}</title>
          </path>
        ))}
        <text className="ctr-v" x={cx} y={cx + 2} textAnchor="middle">{shown ? format(shown.value) : format(total)}</text>
        <text className="ctr-l" x={cx} y={cx + 18} textAnchor="middle">{shown ? `${Math.round((shown.value / (total || 1)) * 100)}% · ${shown.label}`.slice(0, 22) : centerLabel}</text>
      </svg>
      <div className="dleg">
        {rows.map((row) => (
          <div key={row.key} className={hover === row.key ? 'on' : ''} onMouseEnter={() => setHover(row.key)}>
            <i style={{ background: row.color }} />
            <span>{row.label}</span>
            <b>{format(row.value)}</b>
          </div>
        ))}
      </div>
      <SrTable>
        <caption>{title}</caption>
        <tbody>{rows.map((row) => <tr key={row.key}><td>{row.label}</td><td>{format(row.value)}</td></tr>)}</tbody>
      </SrTable>
    </div>
  );
}

/** Ranked horizontal bars (single series): name + value, thin track. tone: money (revenue red) | cost (expense blue); the value text stays ink/green. */
export function BarList({ rows, format, tone }: { rows: { label: string; value: number; sub?: string; img?: string | null }[]; format: (v: number) => string; tone?: 'money' | 'cost' }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const withImg = rows.some((r) => r.img !== undefined);
  return (
    <div className={`hbar ${tone ?? ''}${withImg ? ' with-img' : ''}`}>
      {rows.map((r) => (
        <div className="hbar-row" key={r.label} title={`${r.label}: ${format(r.value)}`}>
          {withImg && (
            <span className="hbar-img" aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {r.img ? <img src={r.img} alt="" loading="lazy" /> : <i>{r.label.slice(0, 1)}</i>}
            </span>
          )}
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
