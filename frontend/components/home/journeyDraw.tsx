// Drawing helpers of the Thai Journey scenes: smooth noise ridgelines, tree-crown canopies, temple towers and palms.
export type P = [number, number];
export type Peak = [number, number, number];
export function rng(seed: number) {
  // Hash the seed first: neighbouring small seeds would otherwise give near-identical first values.
  let s = (Math.abs(Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b)) % 2147483646) + 1;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  next(); next();
  return next;
}
function noise(seed: number) {
  const r = rng(seed);
  const w = Array.from({ length: 5 }, (_, k) => ({ f: (0.0018 + r() * 0.0016) * Math.pow(2.15, k), a: Math.pow(0.52, k) * (0.7 + r() * 0.6), p: r() * 6.283 }));
  return (x: number) => w.reduce((s, q) => s + q.a * Math.sin(x * q.f + q.p), 0) / 1.9;
}
/** Catmull-Rom through the points → smooth cubic Bézier path. */
export function smooth(pts: P[], close = false) {
  const f = (n: number) => n.toFixed(1);
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    d += ` C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return close ? d + ' Z' : d;
}
/** Height of a ridge at x (same formula ridge() draws). */
export function ridgeAt(seed: number, base: number, amp: number, peaks: Peak[], x: number) {
  let y = base - amp * noise(seed)(x);
  for (const [px, ph, pw] of peaks) y -= ph * Math.exp(-((x - px) ** 2) / (2 * pw * pw));
  return y;
}
/** Mountain ridge: layered noise + optional named peaks, closed to the bottom. */
export function ridge(seed: number, base: number, amp: number, peaks: Peak[] = [], step = 16, bottom = 520) {
  const pts: P[] = [];
  for (let x = -420; x <= 2020; x += step) pts.push([x, ridgeAt(seed, base, amp, peaks, x)]);
  return `${smooth(pts)} L2020 ${bottom} L-420 ${bottom} Z`;
}
/** Forest canopy: a run of rounded tree crowns of random width/height on top of a gentle ridge. */
export function canopy(seed: number, base: number, crown: number, hill = 18, bottom = 520) {
  const r = rng(seed), n = noise(seed + 7);
  const pts: P[] = [];
  let x = -420;
  while (x < 2020) {
    const w = 18 + r() * 34, h = crown * (0.45 + r() * 0.75);
    for (let k = 0; k <= 4; k++) {
      const u = k / 4, xx = x + u * w;
      pts.push([xx, base - hill * n(xx) - h * Math.sin(Math.PI * u) ** 0.7]);
    }
    x += w * 0.92;
  }
  return `${smooth(pts)} L2020 ${bottom} L-420 ${bottom} Z`;
}
/**
 * Wat Arun prang, closer to the real one: a wide stepped terrace base, then a tall body that tapers
 * in straight facets (slightly convex), a crown ring and a fine spire. Clean silhouette, no tier lines.
 */
export function prangPath(cx: number, base: number, h: number, w: number) {
  const f = (n: number) => n.toFixed(1);
  const b0 = base - h * 0.15, bt = base - h * 0.84; // body bottom / top
  const rb = w * 0.3, re = w * 0.04, L = b0 - bt;
  const half = (s: 1 | -1) => {
    const X = (k: number) => f(cx + s * w * k);
    const steps = [[X(0.5), f(base)], [X(0.5), f(base - h * 0.045)], [X(0.43), f(base - h * 0.045)], [X(0.43), f(base - h * 0.095)], [X(0.36), f(base - h * 0.095)], [X(0.36), f(base - h * 0.15)], [X(0.3), f(b0)]];
    // Straight facets: steep lower body, then two breaks toward the crown.
    const body = [[f(cx + s * rb * 0.9), f(b0 - L * 0.42)], [f(cx + s * rb * 0.55), f(b0 - L * 0.76)], [f(cx + s * re), f(bt)]];
    const spire = [[X(0.055), f(bt)], [X(0.055), f(bt - h * 0.018)], [X(0.016), f(bt - h * 0.04)], [X(0.012), f(base - h * 0.95)]];
    return { steps, body, spire };
  };
  const l = half(-1), r = half(1);
  const j = (pts: string[][]) => pts.map((p) => p.join(' ')).join(' L');
  return `M${j([...l.steps, ...l.body, ...l.spire])} L${f(cx)} ${f(base - h)}`
    + ` L${j([...r.steps, ...r.body, ...r.spire].reverse())} Z`;
}
/** Palm tree: curved tapered trunk + drooping leaf blades. */
export function Palm({ x, y, h, lean, s = 1, fill }: { x: number; y: number; h: number; lean: number; s?: number; fill: string }) {
  const top: P = [x + lean, y - h];
  const trunk = `M${x - 7 * s} ${y} Q${x + lean * 0.35 - 4 * s} ${y - h * 0.55} ${top[0] - 2.5 * s} ${top[1]} L${top[0] + 2.5 * s} ${top[1]} Q${x + lean * 0.35 + 4 * s} ${y - h * 0.55} ${x + 7 * s} ${y} Z`;
  const leaves = [-168, -140, -115, -85, -62, -35, -10, 12].map((a, i) => {
    const rad = (a * Math.PI) / 180, len = (70 + (i % 3) * 18) * s;
    const tip: P = [top[0] + Math.cos(rad) * len, top[1] + Math.sin(rad) * len * 0.55 + len * 0.45];
    const mid: P = [top[0] + Math.cos(rad) * len * 0.55, top[1] + Math.sin(rad) * len * 0.5 - 8 * s];
    return `M${top[0]} ${top[1]} Q${mid[0]} ${mid[1] - 7 * s} ${tip[0]} ${tip[1]} Q${mid[0]} ${mid[1] + 7 * s} ${top[0]} ${top[1]} Z`;
  });
  return <g fill={fill}><path d={trunk} />{leaves.map((d, i) => <path key={i} d={d} />)}</g>;
}
/** The top edge of a ridge only (for rim light). */
export function ridgeLine(seed: number, base: number, amp: number, peaks: Peak[], x0: number, x1: number) {
  const pts: P[] = [];
  for (let x = x0; x <= x1; x += 16) pts.push([x, ridgeAt(seed, base, amp, peaks, x)]);
  return smooth(pts);
}
/** Four-point sparkle star. */
export const SPARK = 'M0 -1 C0.08 -0.25 0.25 -0.08 1 0 C0.25 0.08 0.08 0.25 0 1 C-0.08 0.25 -0.25 0.08 -1 0 C-0.25 -0.08 -0.08 -0.25 0 -1 Z';
const VP: P = [840, 300]; // vanishing point on the horizon
/** Project a point drawn at depth 1 (near) to depth z. */
export const pj = (x: number, y: number, z: number): P => [VP[0] + (x - VP[0]) / z, VP[1] + (y - VP[1]) / z];
