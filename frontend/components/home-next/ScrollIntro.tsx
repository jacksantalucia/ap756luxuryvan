'use client';

import Link from 'next/link';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { vanPhotos, vehicleThumb } from '@/lib/fleet';
import { baht } from '@/lib/pricing';
import type { Vehicle } from '@/lib/types';
import HeroLights from './HeroLights';

/**
 * Scroll-scrubbed opening. The stage stays pinned while the page scrolls, and the scroll position
 * plays the scene forwards and backwards:
 *   headline -> the lead car drives in from the horizon -> a line of text -> the rest of the fleet
 *   rolls in on both sides -> names and prices.
 * One loop turns the progress into CSS variables on the stage (styles: .hn-intro in home-next.css),
 * easing towards the scroll position, and stops once it has caught up.
 * The mouse is a light on the cars: a second loop moves a highlight over the paint.
 * Until the mouse moves (and on touch screens) the light sweeps from side to side by itself.
 * With reduced motion the stage is not pinned and shows the headline and the line-up as one still.
 */

const LEAD = 'toyota-alphard-40';
const LEAD_FRONT = '/vehicles/toyota-alphard-40/front.png';

const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** Progress of p through [a, b], smoothed at both ends. */
const span = (p: number, a: number, b: number) => {
  const t = clamp((p - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** One car: two layers clipped to its outline add the light (see .hn-light). */
function Body({ src }: { src: string }) {
  return (
    <div className="hn-body" style={{ '--img': `url("${src}")` } as CSSProperties}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" />
      <i className="hn-light" />
      <i className="hn-sheen" />
    </div>
  );
}

export default function ScrollIntro({ fleet, children }: { fleet: Vehicle[]; children: ReactNode }) {
  const rootRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const lead = fleet.find((v) => v.slug === LEAD);
  // Slots: 1 left, 2 right, 3 behind the right one. The lowest car goes in front, or a van would hide it.
  const others = fleet.filter((v) => v !== lead && vehicleThumb(v.slug)).slice(0, 3);
  const height = (v: Vehicle) => vanPhotos[v.slug][0].h;
  if (others[2] && height(others[2]) < height(others[1])) [others[1], others[2]] = [others[2], others[1]];

  useEffect(() => {
    const root = rootRef.current;
    const stage = stageRef.current;
    if (!root || !stage) return;

    const draw = (p: number) => {
      const drive = clamp(p / 0.4);
      const copy = 1 - span(p, 0.04, 0.16);
      const line = span(p, 0.14, 0.22) * (1 - span(p, 0.32, 0.39));
      const end = span(p, 0.66, 0.82);
      const set = (k: string, v: number) => stage.style.setProperty(k, v.toFixed(4));
      set('--p', p);
      // Size falls off with distance, so the car creeps at first and then rushes up to the viewer.
      set('--near', 1 / (1 + (1 - drive) * 1.8));
      set('--lit', 0.85 + 0.15 * span(p, 0.04, 0.34));
      set('--copy', copy);
      set('--line', line);
      set('--flash', span(p, 0.33, 0.4) * (1 - span(p, 0.4, 0.52)));
      set('--side', span(p, 0.45, 0.74));
      set('--end', end);
      // Hidden layers must not catch clicks or keyboard focus.
      stage.classList.toggle('no-copy', copy < 0.05);
      stage.classList.toggle('no-end', end < 0.05);
    };

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.classList.add('still');
      draw(1);
      stage.style.setProperty('--copy', '1');
      stage.classList.remove('no-copy');
      return;
    }

    const goal = () => {
      const r = root.getBoundingClientRect();
      const top = parseFloat(getComputedStyle(stage).top) || 0;
      return clamp((top - r.top) / Math.max(1, r.height - stage.offsetHeight));
    };

    let now = goal();
    let raf = 0;
    let prev = 0;
    draw(now);
    const tick = (t: number) => {
      const dt = prev ? Math.min(0.05, (t - prev) / 1000) : 0.016;
      prev = t;
      const to = goal();
      now += (to - now) * (1 - Math.exp(-dt * 9));
      const done = Math.abs(to - now) < 0.0004;
      if (done) now = to;
      draw(now);
      raf = done ? 0 : requestAnimationFrame(tick);
    };
    const wake = () => {
      if (raf) return;
      prev = 0;
      raf = requestAnimationFrame(tick);
    };
    addEventListener('scroll', wake, { passive: true });
    addEventListener('resize', wake);

    // ---- the light ----
    const mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
    stage.classList.add(mouse ? 'dark' : 'dim');
    const bodies = [...stage.querySelectorAll<HTMLElement>('.hn-body')].map((el) => ({ el, flip: !!el.closest('.hn-car-2, .hn-car-3') }));
    const light = { x: 0.2, y: 0.6 }; // fractions of the stage
    let aim: { x: number; y: number } | null = null;
    let lightRaf = 0;
    let last = 0;
    const shine = (t: number) => {
      const dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016;
      last = t;
      const to = aim ?? { x: 0.5 + Math.sin(t / 1500) * 0.34, y: 0.62 + Math.sin(t / 2300) * 0.06 };
      const k = 1 - Math.exp(-dt * (aim ? 12 : 3));
      light.x += (to.x - light.x) * k;
      light.y += (to.y - light.y) * k;
      const s = stage.getBoundingClientRect();
      const x = s.left + light.x * s.width;
      const y = s.top + light.y * s.height;
      // Read every box first, then write, so the browser lays out once.
      const at = bodies.map(({ el }) => el.getBoundingClientRect());
      stage.style.setProperty('--bx', `${light.x * s.width}px`);
      stage.style.setProperty('--by', `${light.y * s.height}px`);
      bodies.forEach(({ el, flip }, i) => {
        const b = at[i];
        if (!b.width) return;
        const fx = (x - b.left) / b.width;
        el.style.setProperty('--lx', `${((flip ? 1 - fx : fx) * 100).toFixed(2)}%`);
        el.style.setProperty('--ly', `${(((y - b.top) / b.height) * 100).toFixed(2)}%`);
      });
      lightRaf = requestAnimationFrame(shine);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const s = stage.getBoundingClientRect();
      aim = { x: (e.clientX - s.left) / s.width, y: (e.clientY - s.top) / s.height };
    };
    const onLeave = () => (aim = null);
    const io = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(lightRaf);
      last = 0;
      lightRaf = e.isIntersecting ? requestAnimationFrame(shine) : 0;
    });
    io.observe(stage);
    addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);

    return () => {
      cancelAnimationFrame(lightRaf);
      io.disconnect();
      removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      stage.classList.remove('dark', 'dim');
      cancelAnimationFrame(raf);
      removeEventListener('scroll', wake);
      removeEventListener('resize', wake);
    };
  }, []);

  return (
    <section ref={rootRef} className="hn-intro">
      <div ref={stageRef} className="hn-stage no-end">
        <div className="hero-bg" aria-hidden="true">
          <HeroLights />
        </div>

        <div className="hn-beam" aria-hidden="true" />
        <div className="hn-cars" aria-hidden="true">
          {others.map((v, i) => (
            <div key={v.slug} className={`hn-car hn-car-${i + 1}`}>
              <Body src={vehicleThumb(v.slug)!} />
            </div>
          ))}
          <div className="hn-lead">
            <Body src={lead ? LEAD_FRONT : (vehicleThumb(fleet[0]?.slug) ?? LEAD_FRONT)} />
            <i className="hn-lamp l" />
            <i className="hn-lamp r" />
          </div>
        </div>
        <div className="hn-flash" aria-hidden="true" />

        <div className="hn-copy container">{children}</div>

        <p className="hn-line container">
          รถพร้อม คนขับพร้อม
          <br />
          <span>แค่บอกว่าจะไปไหน</span>
        </p>

        <div className="hn-end container">
          <h2><span>เลือกคันที่ใช่</span> <span>สำหรับทุกการเดินทาง</span></h2>
        </div>
        <div className="hn-end-list container">
          {fleet.map((v, i) => (
            <Link key={v.slug} href={`/vehicles/${v.slug}`} className="hn-end-car glass" style={{ '--i': i } as CSSProperties}>
              <b>{v.model}</b>
              <small>{v.seats} ที่นั่ง · เริ่ม {baht(v.pricing.base_fare)}</small>
            </Link>
          ))}
        </div>

        <a href="#trip" className="hn-skip">เลื่อนลง หรือแตะเพื่อข้าม</a>
        <div className="hn-progress" aria-hidden="true"><i /></div>
      </div>
    </section>
  );
}
