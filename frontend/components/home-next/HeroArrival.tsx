'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import './heroArrival.css';

/**
 * The hero's vehicle drives onto the ring when the page opens, instead of being there at once.
 *  - It keeps the one angle of its photo all the way (vehicles never turn by themselves). It comes along its own
 *    heading on a flat road: from the back right, so it grows a little as it nears, and brakes into the ring.
 *  - A stand-in does the driving: the viewer's own photo at the same place and size, with rolling wheels and lit lamps
 *    laid over it. Its last frame is the plain photo, so taking it away to uncover the viewer shows no change.
 *  - Everything is worked out beforehand into keyframes of transform and opacity, which the browser plays on its own
 *    thread: it stays smooth while the rest of the page is still loading.
 *  - The vehicle is never left out: touching it, resizing, another model, reduced motion or anything going wrong ends
 *    the drive and shows the viewer (after 9 s the style sheet does so by itself).
 */
export type Arrival = 'drive' | 'dark';

interface Wheel { src: string; x: number; y: number; w: number; h: number }
interface Rig { w: number; h: number; wheels: Wheel[]; lamps: { x: number; y: number; size: number }[]; tail: [number, number] }

/** Where the wheels and lamps are in the opening photo, in its own pixels. Without an entry the vehicle just drives in. */
const RIGS: Record<string, Rig> = {
  'toyota-alphard-40': {
    w: 1290, h: 558,
    // Strips made from the photo: 18 rim positions 2° apart, 6 smeared ones 6° apart, 1 fully smeared.
    wheels: [
      { src: '/vehicles/toyota-alphard-40/arrive/wheel-front.webp', x: 580, y: 346, w: 110, h: 172 },
      { src: '/vehicles/toyota-alphard-40/arrive/wheel-rear.webp', x: 1036, y: 315, w: 74, h: 140 },
    ],
    lamps: [{ x: 452, y: 253, size: 1 }, { x: 128, y: 262, size: 0.6 }],
    tail: [1140, 172],
  },
};
const STRIP = 25;
const RIM_PERIOD = 36; // the rim looks the same again after this many degrees

// The road, in metres. The photo shows about 4.84 m across 83% of its width.
const PX_PER_M = 0.83 / 4.84; // share of the photo's width
const CAMERA = 14; // from the camera to the ring
const EYE = 1.2; // height of the camera
const DEG_PER_M = 360 / (2 * Math.PI * 0.36); // wheel turn per metre driven

const KINDS = {
  /** From down the road, headlights on, braking into the ring. */
  drive: { from: 9, ms: 1800, brake: 2.2, appear: [0, 0.13], light: [0.06, 0.46], lamps: [0, 0.1] },
  /** Out of the dark: the headlights first, then the body, over the last few metres. */
  dark: { from: 3.4, ms: 3200, brake: 1.9, appear: [0.1, 0.3], light: [0.3, 0.8], lamps: [0.02, 0.16] },
} as const;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const soft = (t: number) => t * t * (3 - 2 * t);
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Since the page was loaded: with `once`, coming back to the hero from another page of the site finds the car parked. */
let arrived = false;

interface Seat { src: string; left: number; top: number; w: number; h: number }

export default function HeroArrival({ kind, slug, once = false, children }: { kind: Arrival; slug: string; once?: boolean; children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  const car = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<'wait' | 'run' | 'done'>(once && arrived ? 'done' : 'wait');
  const [seat, setSeat] = useState<Seat | null>(null);
  const first = useRef(slug);
  const rig = RIGS[first.current];
  const gone = slug !== first.current; // another model was picked
  const now = phase === 'done' || gone ? 'done' : phase;
  useEffect(() => { if (gone) setPhase('done'); }, [gone]); // and stays so when the first one is picked again

  // Wait for the viewer's photo, the wheel strips and the ring to be on screen; then take the photo's place.
  useEffect(() => {
    const el = host.current;
    if (!el || phase === 'done') return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPhase('done');
      return;
    }
    let off = false;
    const seen = new Promise<void>((r) => {
      const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); r(); } }, { threshold: 0.4 });
      io.observe(el);
    });
    (async () => {
      const strips = Promise.all((rig?.wheels ?? []).map((w) => { const i = new Image(); i.src = w.src; return i.decode().catch(() => {}); }));
      const photo = () => [...el.querySelectorAll<HTMLImageElement>('img.pv-frame')].find((i) => i.style.visibility === 'visible' || i.style.opacity === '1');
      let img = photo();
      for (let i = 0; i < 140 && !img && !off; i++) { await sleep(60); img = photo(); }
      await Promise.race([strips, sleep(1500)]);
      await seen;
      img = photo();
      if (off) return;
      if (!img || !img.offsetWidth) return setPhase('done');
      setSeat({ src: img.currentSrc || img.src, left: img.offsetLeft, top: img.offsetTop, w: img.offsetWidth, h: img.offsetHeight });
      setPhase('run');
    })();
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = host.current;
    const root = car.current;
    if (now !== 'run' || !seat || !el || !root) return;
    const k = KINDS[kind];
    const ppm = seat.w * PX_PER_M;
    /** On screen, with this many metres left to drive. */
    const spot = (left: number) => {
      const side = left * Math.SQRT1_2;
      const size = CAMERA / (CAMERA + side);
      return { x: side * ppm * size, y: -EYE * ppm * (1 - size), size };
    };
    const left = (t: number) => k.from * (1 - t) ** k.brake;
    const place = (t: number) => { const s = spot(left(t)); return `translate(${s.x.toFixed(2)}px, ${s.y.toFixed(2)}px) scale(${s.size.toFixed(4)})`; };
    const part = (name: string) => root.querySelector<HTMLElement>(name);
    const plays: Animation[] = [];
    const play = (target: Element | null, frames: Keyframe[], ms: number, more: KeyframeAnimationOptions = {}) => {
      if (target) plays.push(target.animate(frames, { duration: ms, fill: 'both', ...more }));
    };
    const n = Math.round((k.ms / 1000) * 60);
    const steps = Array.from({ length: n + 1 }, (_, i) => i / n);

    play(part('.ha-car'), steps.map((t) => ({ offset: t, transform: place(t) })), k.ms);
    /** From one opacity to another between two moments of the drive, eased. */
    const fade = ([a, b]: readonly [number, number], from: number, to: number): Keyframe[] => [
      { offset: 0, opacity: from }, ...[0, 0.25, 0.5, 0.75, 1].map((p) => ({ offset: a + (b - a) * p || 0.0001, opacity: from + (to - from) * soft(p) })), { offset: 1, opacity: to },
    ];
    // First a black shape behind its headlights, never see-through for long; then the light comes over it.
    play(part('.ha-body'), fade(k.appear, 0, 1), k.ms);
    play(part('.ha-shade'), fade(k.light, 1, 0), k.ms);
    // The nose dips while it brakes and comes back up once it stands.
    play(part('.ha-sway'), [{ transform: 'rotate(0deg)' }, { offset: 0.4, transform: 'rotate(-.12deg)' }, { offset: 0.76, transform: 'rotate(-.42deg)', easing: 'ease-in-out' }, { offset: 0.88, transform: 'rotate(.12deg)', easing: 'ease-in-out' }, { transform: 'rotate(0deg)' }], k.ms + 620);
    root.querySelectorAll('.ha-wheel i').forEach((strip) => play(strip, steps.map((t, i) => {
      const deg = left(t) * DEG_PER_M;
      const perFrame = i < n ? deg - left(steps[i + 1]) * DEG_PER_M : 0;
      const at = deg % RIM_PERIOD;
      const frame = perFrame > 11 ? 24 : perFrame > 4 ? 18 + (Math.round(at / 6) % 6) : Math.round(at / 2) % 18;
      return { offset: t, transform: `translateX(${(-100 * frame) / STRIP}%)`, easing: 'step-end' };
    }), k.ms));
    // Standing still, the laid-over rims give way to the photo's own, which are the same to within half a pixel.
    root.querySelectorAll('.ha-wheel').forEach((w) => play(w, [{ opacity: 1 }, { opacity: 0 }], 500, { delay: k.ms }));
    root.querySelectorAll('.ha-lamps, .ha-beam').forEach((l) => play(l, [{ offset: 0, opacity: 0 }, { offset: k.lamps[0] || 0.0001, opacity: 0 }, { offset: k.lamps[1], opacity: 1 }, { offset: 0.8, opacity: 1, easing: 'ease-in-out' }, { offset: 1, opacity: 0 }], k.ms + 900));

    // A red line of light stays where the tail lamps went by, then fades.
    const trail = el.querySelector<HTMLElement>('.ha-trail');
    if (trail && rig && kind === 'drive') {
      const [tx, ty] = [(rig.tail[0] / rig.w) * seat.w, (rig.tail[1] / rig.h) * seat.h];
      const [ox, oy] = [seat.w * 0.5, seat.h * 0.9]; // the car's transform-origin
      const tail = (m: number) => { const s = spot(m); return [seat.left + ox + (tx - ox) * s.size + s.x, seat.top + oy + (ty - oy) * s.size + s.y]; };
      const [ax, ay] = tail(k.from);
      const [bx, by] = tail(0);
      const long = Math.hypot(ax - bx, ay - by);
      Object.assign(trail.style, { left: `${ax}px`, top: `${ay}px`, width: `${long}px`, rotate: `${Math.atan2(by - ay, bx - ax)}rad` });
      play(trail, steps.map((t) => { const [x, y] = tail(left(t)); return { offset: t, transform: `scaleX(${(Math.hypot(ax - x, ay - y) / long).toFixed(4)})` }; }), k.ms);
      play(trail.firstElementChild, [{ offset: 0, opacity: 0 }, { offset: 0.2, opacity: 0.85 }, { offset: 0.62, opacity: 0.6 }, { offset: 1, opacity: 0 }], k.ms + 500);
    }

    // The wave starts from the ring itself, wherever the layout puts it.
    const ring = el.parentElement?.querySelector<HTMLElement>('.showcase-ring');
    const ripple = el.querySelector<HTMLElement>('.ha-ripple');
    if (ring && ripple) Object.assign(ripple.style, { top: `${ring.offsetTop - el.offsetTop}px`, width: `${ring.offsetWidth}px` });

    let live = true;
    const end = () => { if (live) { live = false; setPhase('done'); } };
    // The ring lights up as the car comes to a stand.
    const lit = setTimeout(() => el.classList.add('ha-parked'), k.ms * 0.8);
    Promise.all(plays.map((p) => p.finished)).then(end, end);
    el.addEventListener('pointerdown', end, { capture: true });
    const { innerWidth: w0 } = window;
    const resized = () => { if (window.innerWidth !== w0) end(); };
    addEventListener('resize', resized);
    return () => {
      live = false;
      clearTimeout(lit);
      plays.forEach((p) => p.cancel());
      el.removeEventListener('pointerdown', end, { capture: true });
      removeEventListener('resize', resized);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, seat, kind]);

  useEffect(() => { if (now === 'done') arrived = true; }, [now]);

  const pct = (v: number, of: number) => `${(100 * v) / of}%`;
  return (
    <div ref={host} className={`ha ha-${now}`}>
      {children}
      <div className="ha-ripple" aria-hidden="true" />
      {now === 'run' && seat && (
        <div ref={car} className="ha-layer" aria-hidden="true">
          <div className="ha-trail"><i /></div>
          <div className="ha-seat" style={{ left: seat.left, top: seat.top, width: seat.w, height: seat.h }}>
            <div className="ha-car">
              <div className="ha-sway">
                {rig && <div className="ha-beam" />}
                <div className="ha-body">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={seat.src} alt="" draggable={false} />
                  {rig?.wheels.map((w) => (
                    <span key={w.src} className="ha-wheel" style={{ left: pct(w.x, rig.w), top: pct(w.y, rig.h), width: pct(w.w, rig.w), height: pct(w.h, rig.h) }}>
                      <i style={{ width: `${STRIP * 100}%`, backgroundImage: `url(${w.src})` }} />
                    </span>
                  ))}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="ha-shade" src={seat.src} alt="" draggable={false} />
                </div>
                {rig && (
                  <div className="ha-lamps">
                    {rig.lamps.map((l) => <i key={l.x} className="ha-lamp" style={{ left: pct(l.x, rig.w), top: pct(l.y, rig.h), '--s': l.size } as CSSProperties} />)}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
