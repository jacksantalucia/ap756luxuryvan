'use client';

// The van of the Thai Journey bands (styles: components/home/journeyVan.css) and the motion they share.
// The ALPHARD 40 is cut from the studio photo of each side into body, tyres and rims (public/journey), so the wheels can turn.
import type { ReactNode } from 'react';
import './journeyVan.css';

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };

const RAMP = 0.1;
/** Scroll 0…1 → distance 0…1: pulls away, holds its speed, brakes to a stop. */
export const travelled = (p: number) => (p < RAMP ? (p * p) / (2 * RAMP) : p > 1 - RAMP ? 1 - RAMP - ((1 - p) ** 2) / (2 * RAMP) : p - RAMP / 2) / (1 - RAMP);
/** p −0.75…0.05 → 0…1: the van drives in while the band scrolls into view. */
export const driveIn = (p: number) => 1 - (1 - clamp((p + 0.75) / 0.8)) ** 3;

/** The two sides are two real photos, not one mirrored. wheels = centres, % of the photo's width. */
const SIDES = { right: { img: '/journey/body.webp', wheels: [80.728, 20.963] }, left: { img: '/journey/body-left.webp', wheels: [19.256, 78.988] } };
const TYRE = 0.14597; // tyre diameter, share of the photo's width

/** `facing` = the way it drives. `children` lie under the van (a glow, a reflection). */
export function JourneyVan({ facing = 'right', children }: { facing?: keyof typeof SIDES; children?: ReactNode }) {
  const { img, wheels } = SIDES[facing];
  return (
    <div className={`jv ${facing}`} role="img" aria-label="Toyota Alphard 40">
      {children}
      <span className="jv-shadow" />
      <span className="jv-beam" />
      <div className="jv-body">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={img} alt="" width={1300} height={511} loading="lazy" />
        <span className="jv-brake" />
        <span className="jv-lamp" />
      </div>
      {wheels.map((x) => (
        <span key={x} className="jv-wheel" style={{ left: `${x}%` }}><i className="jv-tyre" /><i className="jv-spin" /><i className="jv-rim" /></span>
      ))}
    </div>
  );
}

/** Where the van is now: x = its centre on the screen, cam = road it has put behind it (px). */
export type VanAt = { x: number; cam: number; /** headlights 0…1 */ lamps?: number; /** at a stop 0…1: brake lights stay on while it stands */ stop?: number };

/**
 * Runs a band. Scrolling only says how far along the trip we are; a damped spring follows it, so nothing jumps with the
 * mouse wheel. `place` gets that eased position (−1 = the band is one screen below, 0…1 = pinned) and must put the van down
 * with `van()`, which turns the wheels by the distance really covered and returns the speed as 0…1. Sleeps when nothing moves.
 */
export function runDrive(el: HTMLElement, st: HTMLElement, { size, place }: { size: () => void; place: (p: number, van: (at: VanAt) => number, calm: boolean) => void }) {
  const one = (q: string) => st.querySelector<HTMLElement>(q)!;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const car = one('.jv'), body = one('.jv-body'), brake = one('.jv-brake'), beam = one('.jv-beam'), lamp = one('.jv-lamp');
  const rims = st.querySelectorAll<HTMLElement>('.jv-rim'), spins = st.querySelectorAll<HTMLElement>('.jv-spin');
  const way = car.classList.contains('left') ? -1 : 1;
  let p = 0, v = 0, last = 0, dt = 0, dist = NaN, speed = 0, pitch = 0, pv = 0, raf = 0, near = false, vw = 0, H = 0, long = 1;

  const van = ({ x, cam, lamps = 1, stop = 0 }: VanAt) => {
    const world = cam + way * x, was = dist, R = (vw * TYRE) / 2;
    dist = world;
    const raw = dt > 0 && !Number.isNaN(was) ? (world - was) / dt : 0, before = speed;
    speed += (raw - speed) * (1 - Math.exp(-dt * 14));
    const push = dt > 0 ? clamp((speed - before) / dt / 5200, -1, 1) : 0;
    // The nose lifts and dips a touch. Critically damped (12 = 2·√36): it settles without rocking back.
    if (dt > 0) { pv += ((-push * 0.3 - pitch) * 36 - pv * 12) * dt; pitch += pv * dt; }
    const fast = clamp(Math.abs(speed) / 1500), blur = clamp((Math.abs(speed) / R - 8) / 26);
    car.style.transform = `translate3d(${x - vw / 2}px,0,0)`;
    body.style.transform = `translate3d(0,${(Math.sin(world / 170) * 0.25 * fast * (vw / 520)).toFixed(2)}px,0) rotate(${(way * pitch).toFixed(3)}deg)`;
    rims.forEach((r) => { r.style.transform = `rotate(${(way * world) / R}rad)`; r.style.opacity = String(1 - blur * 0.82); });
    spins.forEach((r) => { r.style.opacity = String(blur); });
    brake.style.opacity = String(clamp(0.42 + Math.max(0, -push) * 1.4 + stop * (1 - clamp(Math.abs(speed) / 500))));
    beam.style.opacity = String(lamps);
    lamp.style.opacity = String(0.35 + 0.65 * lamps);
    return fast;
  };

  const measure = () => { vw = car.clientWidth; H = st.clientHeight; long = Math.max(1, el.offsetHeight - H); size(); };
  const target = () => { const top = -el.getBoundingClientRect().top; return top < 0 ? Math.max(-1, top / H) : clamp(top / long); };
  const still = () => { v = speed = pitch = pv = dt = 0; dist = NaN; place(p, van, calm.matches); };
  const tick = (now: number) => {
    raf = 0;
    const step = Math.min(0.05, (now - last) / 1000 || 0.016), goal = target();
    last = now;
    if (calm.matches) { p = goal; v = 0; } else {
      // Critically damped spring: no overshoot, about half a second to settle.
      const w = 6.2, e = Math.exp(-w * step), x = p - goal, q = (v + w * x) * step;
      v = (v - w * q) * e;
      p = goal + (x + q) * e;
    }
    const resting = Math.abs(p - goal) < 0.00002 && Math.abs(speed) < 1 && Math.abs(pitch) < 0.004 && Math.abs(pv) < 0.02;
    if (resting) { p = goal; v = 0; }
    dt = calm.matches ? 0 : step;
    place(p, van, calm.matches);
    if (near && !resting) raf = requestAnimationFrame(tick);
  };
  const wake = () => { if (!raf && near) { last = performance.now(); raf = requestAnimationFrame(tick); } };

  const io = new IntersectionObserver(([e]) => {
    near = e.isIntersecting;
    st.classList.toggle('idle', !near);
    if (near) wake();
    else { p = target(); still(); }
  }, { rootMargin: '10% 0px' });
  measure();
  p = target();
  still();
  io.observe(el);
  const ro = new ResizeObserver(() => { measure(); still(); wake(); });
  ro.observe(st);
  addEventListener('scroll', wake, { passive: true });
  return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); removeEventListener('scroll', wake); };
}
