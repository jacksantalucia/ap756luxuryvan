'use client';

// Thai Journey as one continuous drive (styles: components/home/thaiDrive.css), shown at /lab/journey.
// The van is parked at the first stop, pulls away, passes every province and brakes to a stop at the last one.
//
// Scrolling only says how far along the trip we are. A damped spring follows it, so the van glides and coasts instead of
// jumping with every notch of the mouse wheel. Road, wheels, milestones and scenery are all worked out from the one
// distance driven, so nothing slips. Each frame only moves finished layers (transform and opacity), never redraws them.
//
// The painted provinces are the homepage's own (JOURNEY_ART in ThaiJourney.tsx), split here into their depth layers.
import { Children, cloneElement, isValidElement, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { DEFAULT_STOPS, type JourneyStop } from '@/lib/journey';
import { JOURNEY_ART, JourneyDefs } from './ThaiJourney';
import './thaiDrive.css';

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };

/** Colours around each province: hills between towns, light on the asphalt and on the paint; how bright the van is. */
const MOOD: Record<string, { hill: string; ground: string; road: string; sheen: string; van: number; lamps: number }> = {
  bangkok: { hill: '#3a1c2c', ground: '#1c0e17', road: '#c9745e', sheen: 'linear-gradient(#e0825f, #7c3148 55%, #2a141e)', van: 1, lamps: 0.5 },
  pattaya: { hill: '#332040', ground: '#160f1c', road: '#a8607a', sheen: 'linear-gradient(#d8787a, #6d3c68 55%, #231628)', van: 0.98, lamps: 0.6 },
  huahin: { hill: '#3f7350', ground: '#2c5238', road: '#8fb9cf', sheen: 'linear-gradient(#bfe3f7, #6fa6c4 45%, #b69a74)', van: 1.16, lamps: 0 },
  chiangmai: { hill: '#121a30', ground: '#080c17', road: '#3a4a72', sheen: 'linear-gradient(#4c5f92, #1f2a4a 55%, #0c1122)', van: 0.94, lamps: 1 },
};
const moodOf = (key: string) => MOOD[key] ?? MOOD.bangkok;

/* ---------------- scenery: the painted scenes, split into layers by depth ---------------- */
/** How fast each depth moves, as a share of the mid layer (where the landmarks stand). */
const DEPTH = { base: 0.1, far: 0.34, mid: 1, near: 1.7 };
type Depth = keyof typeof DEPTH;
const depthOf = (cls = ''): Depth => (/\btj-far\b/.test(cls) ? 'far' : /\btj-mid\b/.test(cls) ? 'mid' : /\btj-near\b/.test(cls) ? 'near' : 'base');

/** A scene's top-level groups in paint order; neighbours of the same depth share a layer. The scenes are plain drawings without hooks. */
function layersOf(key: string): { depth: Depth; nodes: ReactNode[] }[] {
  const out: { depth: Depth; nodes: ReactNode[] }[] = [];
  Children.forEach((JOURNEY_ART[key].C() as ReactElement).props.children, (el, k) => {
    if (!isValidElement<{ className?: string }>(el)) return;
    const cls = el.props.className;
    const depth = depthOf(cls);
    // Without its depth class the group no longer moves itself: the whole layer does.
    const node = cloneElement(el, { key: k, ...(cls ? { className: cls.replace(/\btj-(far|mid|near)\b/, '').trim() || undefined } : {}) });
    const last = out[out.length - 1];
    if (last?.depth === depth) last.nodes.push(node);
    else out.push({ depth, nodes: [node] });
  });
  return out;
}

/** Wooded hills that pass between two provinces and hide the change behind them. */
function hillPath(seed: number, top: number, w: number, h: number) {
  let s = seed * 7919 + 13;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const line = (x: number) => {
    const u = x / w;
    const body = Math.pow(Math.sin(Math.PI * clamp(u)), 1.35) * (0.82 + 0.12 * Math.sin(u * 7 + seed) + 0.06 * Math.sin(u * 17 + seed * 2));
    return h - 6 - body * top;
  };
  let d = `M0 ${h} L0 ${line(0).toFixed(1)}`;
  for (let x = 0; x < w;) {
    const cw = 13 + r() * 24, nx = Math.min(w, x + cw), lift = (5 + r() * 15) * Math.min(1, Math.sin(Math.PI * clamp(x / w)) * 3);
    d += ` C${(x + cw * 0.12).toFixed(1)} ${(line(x) - lift).toFixed(1)} ${(nx - cw * 0.12).toFixed(1)} ${(line(nx) - lift).toFixed(1)} ${nx.toFixed(1)} ${line(nx).toFixed(1)}`;
    x = nx;
  }
  return `${d} L${w} ${h} Z`;
}
function Hills({ from, to, k }: { from: string; to: string; k: number }) {
  const a = moodOf(from), b = moodOf(to);
  return (
    <>
      {[{ cls: 'back', top: 330, op: 0.72 }, { cls: 'front', top: 205, op: 1 }].map((l, j) => (
        <svg key={l.cls} className={`td-hill ${l.cls}`} data-hill={k} data-speed={j ? 3 : 2.4} viewBox="0 0 1500 400" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={`tdh${k}${j}`}>
              <stop offset=".3" stopColor={j ? a.ground : a.hill} /><stop offset=".7" stopColor={j ? b.ground : b.hill} />
            </linearGradient>
          </defs>
          <path d={hillPath(k * 2 + j + 3, l.top, 1500, 400)} fill={`url(#tdh${k}${j})`} opacity={l.op} />
        </svg>
      ))}
    </>
  );
}

/** One tile of roadside grass and shrubs; both ends meet, so it repeats without a seam. */
const VERGE = (() => {
  let s = 4242;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  let d = 'M0 40 L0 30';
  for (let x = 0; x < 960;) {
    const w = 10 + r() * 26, nx = Math.min(960, x + w), up = r() < 0.16 ? 16 + r() * 9 : 3 + r() * 8;
    d += ` C${(x + w * 0.2).toFixed(1)} ${(30 - up).toFixed(1)} ${(nx - w * 0.2).toFixed(1)} ${(30 - up).toFixed(1)} ${nx.toFixed(1)} 30`;
    x = nx;
  }
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 960 40'><path d='${d} L960 40 Z'/></svg>`)}")`;
})();

/* ---------------- the trip ---------------- */
const START = 0.045, END = 0.93; // parked before and after
/** Scroll progress → place on the trip (0 = first stop, 1 = second …). Slower past each town, standing at both ends. */
function placeAt(p: number, legs: number) {
  const x = clamp((p - START) / (END - START)) * legs;
  const k = Math.min(legs - 1, Math.floor(x)), u = x - k;
  const m0 = k === 0 ? 0 : 0.42, m1 = k === legs - 1 ? 0 : 0.42;
  const u2 = u * u, u3 = u2 * u;
  return k + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) + (u3 - u2) * m1;
}

const WHEELS = [80.728, 20.963]; // centres, % of the car photo's width

export default function ThaiDrive({ stops: given = DEFAULT_STOPS }: { stops?: JourneyStop[] }) {
  const STOPS = given.filter((s) => JOURNEY_ART[s.key] && MOOD[s.key]);
  const n = STOPS.length;
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0); // the stop whose text shows; n.5 = on the road between two

  useEffect(() => {
    const el = root.current, st = stage.current;
    if (!el || !st || n < 1) return;
    const $ = (q: string) => Array.from(st.querySelectorAll<HTMLElement>(q));
    const one = (q: string) => st.querySelector<HTMLElement>(q)!;
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const scenes = $('.td-scene').map((s) => ({
      win: s, inner: s.firstElementChild as HTMLElement,
      layers: Array.from(s.querySelectorAll<HTMLElement>('.td-layer')).map((l) => ({ el: l, k: DEPTH[l.dataset.depth as Depth] })),
    }));
    const hills = $('.td-hill').map((h) => ({ el: h, k: +h.dataset.hill!, speed: +h.dataset.speed! }));
    const skies = $('[data-mood]').map((m) => ({ el: m, k: +m.dataset.mood! }));
    const stones = $('.td-stone'), rims = $('.td-rim'), spins = $('.td-spin'), rolls = $('.td-roll');
    const van = one('.td-van'), body = one('.td-body'), brake = one('.td-brake'), beam = one('.td-beam'), shine = one('.td-shine');
    const dot = one('.td-line b'), bar = one('.td-line i'), day = one('.td-vig');
    const moods = STOPS.map((s) => moodOf(s.key));

    let W = 0, L = 0, D = 0, R = 1, vw = 0, unit = 1, lineW = 0, travel = 1, phone = false, from = 0, to = 0, post = 0;
    const size = () => {
      const H = st.clientHeight;
      W = st.clientWidth;
      phone = W <= 600;
      const art = one('.td-art');
      unit = Math.max(art.clientHeight / 500, W / 1350);
      L = 1.3 * W; // how far the landmarks move between two stops
      D = Math.max(2.9 * W, 1700); // the road moves this much
      vw = van.clientWidth;
      R = vw * 0.14597 / 2;
      lineW = one('.td-line').clientWidth;
      [from, to] = W < 960 ? [0.36, 0.5] : [0.27, 0.67]; // narrow: the van nearly fills the screen
      post = Math.min(W - (phone ? 32 : 44), Math.max(0.9 * W, to * W + vw / 2 + 56)); // where a milestone stands at its stop, clear of the van's nose
      travel = el.offsetHeight - H;
      st.style.setProperty('--u', String(unit));
      st.style.setProperty('--W', `${W}px`);
      scenes.forEach((s, k) => {
        // Only as wide as this screen can ever show: keeps the layers small on phones.
        const f = JOURNEY_ART[STOPS[k].key].focus, half = (W * 1.05) / unit + 60;
        const x0 = Math.max(-420, f - half), x1 = Math.min(2020, f + half);
        s.layers.forEach(({ el: l }) => {
          l.style.width = `${(x1 - x0) * unit}px`;
          l.style.left = `${(x0 - f) * unit + W * (phone ? 0.5 : 0.63)}px`;
          l.firstElementChild!.setAttribute('viewBox', `${x0} 0 ${x1 - x0} 520`);
        });
      });
    };

    const target = () => clamp(-el.getBoundingClientRect().top / travel);
    let p = target(), v = 0, last = 0, dist = NaN, speed = 0, pitch = 0, pv = 0, raf = 0, near = false, shown = -1;

    const place = (dt: number) => {
      const legs = Math.max(1, n - 1);
      let t = n > 1 ? placeAt(p, legs) : 0;
      if (calm.matches) t = Math.round(t);

      // The van crosses the screen from left to right in step with the marker on the route; the road does the rest.
      const f = n > 1 ? t / legs : 1;
      const xv = mix(from, to, f);
      const cam = t * D, world = cam + xv * W;
      const was = dist;
      dist = world;
      const raw = dt > 0 && !Number.isNaN(was) ? (world - was) / dt : 0;
      const before = speed;
      speed += (raw - speed) * (1 - Math.exp(-dt * 14));

      // Weight: the nose lifts as it pulls away and dips under braking, on soft springs.
      const push = dt > 0 ? clamp((speed - before) / dt / 5200, -1, 1) : 0;
      if (dt > 0) { pv += ((-push * 0.8 - pitch) * 70 - pv * 9.5) * dt; pitch += pv * dt; }
      const fast = clamp(Math.abs(speed) / 1500);
      const heave = (Math.sin(world / 170) * 0.7 + Math.sin(world / 61 + 1) * 0.35) * fast * (vw / 520);

      van.style.transform = `translate3d(${xv * W - vw / 2}px,0,0)`;
      body.style.transform = `translate3d(0,${heave.toFixed(2)}px,0) rotate(${pitch.toFixed(3)}deg)`;
      const turn = world / R, blur = clamp((Math.abs(speed) / R - 8) / 26);
      rims.forEach((r) => { r.style.transform = `rotate(${turn}rad)`; r.style.opacity = String(1 - blur * 0.82); });
      spins.forEach((r) => { r.style.opacity = String(blur); });
      shine.style.transform = `translate3d(${-((((cam * 0.42) % (vw * 1.6)) + vw * 1.6) % (vw * 1.6))}px,0,0)`;
      brake.style.opacity = String(clamp(0.3 + Math.max(0, -push) * 1.6 + (t > legs - 0.12 ? ease((t - legs + 0.12) / 0.1) : 0), 0, 1));

      scenes.forEach((s, k) => {
        const off = k - t;
        const x = off * 2.4 * W; // a window that travels with the hills on both its edges
        s.win.style.visibility = Math.abs(off) < 0.98 ? 'visible' : 'hidden';
        s.win.classList.toggle('off', Math.abs(off) > 0.8);
        s.win.style.transform = `translate3d(${x}px,0,0)`;
        s.inner.style.transform = `translate3d(${-x}px,0,0)`;
        s.layers.forEach((l) => { l.el.style.transform = `translate3d(${off * L * l.k}px,0,0)`; });
      });
      hills.forEach((h) => { h.el.style.transform = `translate3d(${W * 0.5 + (h.k + 0.5 - t) * h.speed * W - h.el.clientWidth / 2}px,0,0)`; });
      // Sky, road tint and paint tint: each lies over the one before and fades in behind the hills.
      skies.forEach((m) => { m.el.style.opacity = m.k === 0 ? '1' : String(ease((t - m.k + 0.78) / 0.56)); });
      const w = (f: (m: (typeof moods)[number]) => number) => { const k = Math.min(n - 1, Math.floor(t)); return mix(f(moods[k]), f(moods[Math.min(n - 1, k + 1)]), ease((t - k - 0.22) / 0.56)); };
      beam.style.opacity = String(w((m) => m.lamps));
      van.style.setProperty('--lum', w((m) => m.van).toFixed(3));
      day.style.opacity = String(w((m) => (m.lamps ? 1 : 0.62)));

      rolls.forEach((r) => { const q = +r.dataset.tile! * (r.dataset.unit === 'w' ? W : 1), k = +r.dataset.k!; r.style.transform = `translate3d(${-((((cam * k) % q) + q) % q)}px,0,0)`; });
      stones.forEach((s, k) => {
        const x = (k - t) * D + post;
        s.style.transform = `translate3d(${x}px,0,0)`;
        s.style.visibility = x > -200 && x < W + 200 ? 'visible' : 'hidden';
      });
      bar.style.transform = `scaleX(${f})`;
      dot.style.transform = `translate3d(${f * lineW}px,0,0)`;

      const k = Math.round(t), show = Math.abs(t - k) < 0.33 ? k : Math.floor(t) + 0.5;
      if (show !== shown) { shown = show; setAt(show); }
    };

    const tick = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      const goal = target();
      if (calm.matches) { p = goal; v = 0; } else {
        // Critically damped spring: no overshoot, about half a second to settle.
        const w = 6.2, e = Math.exp(-w * dt), x = p - goal, q = (v + w * x) * dt;
        v = (v - w * q) * e;
        p = goal + (x + q) * e;
      }
      const resting = Math.abs(p - goal) < 0.00002 && Math.abs(speed) < 1 && Math.abs(pitch) < 0.004 && Math.abs(pv) < 0.02;
      if (resting) { p = goal; v = 0; }
      place(calm.matches ? 0 : dt);
      if (near && !resting) raf = requestAnimationFrame(tick);
    };
    const wake = () => { if (!raf && near) { last = performance.now(); raf = requestAnimationFrame(tick); } };
    const fit = () => { size(); dist = NaN; place(0); wake(); };

    const io = new IntersectionObserver(([e]) => {
      near = e.isIntersecting;
      st.classList.toggle('idle', !near);
      if (near) wake();
      else { p = target(); v = 0; speed = 0; pitch = 0; pv = 0; dist = NaN; place(0); }
    }, { rootMargin: '20% 0px' });
    size();
    place(0);
    io.observe(el);
    // Phones change the window height when the address bar hides; the stage (vh) does not, so only real changes land here.
    const ro = new ResizeObserver(fit);
    ro.observe(st);
    addEventListener('scroll', wake, { passive: true });
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); removeEventListener('scroll', wake); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);

  if (!n) return null;

  return (
    <section className="td" ref={root} style={{ height: `${80 + n * 105}vh` }}>
      <JourneyDefs />
      <div className="td-stage" ref={stage}>
        {STOPS.map((s, k) => <div key={s.key} className="td-sky" data-mood={k} style={{ background: JOURNEY_ART[s.key].sky }} />)}

        <div className="td-art">
          {STOPS.map((s) => (
            <div key={s.key} className="td-scene">
              <div className="td-scene-in">
                {layersOf(s.key).map((l, j) => (
                  <div key={j} className="td-layer" data-depth={l.depth}>
                    <svg viewBox="-420 0 2440 520" preserveAspectRatio="none" aria-hidden="true">{l.nodes}</svg>
                  </div>
                ))}
              </div>
            </div>
          ))}
          {STOPS.slice(1).map((s, k) => <Hills key={s.key} k={k} from={STOPS[k].key} to={s.key} />)}
        </div>

        <div className="td-road">
          {STOPS.map((s, k) => <div key={s.key} className="td-tint" data-mood={k} style={{ background: `linear-gradient(${moodOf(s.key).road}, transparent 85%)` }} />)}
          <div className="td-roll td-edge" data-tile="960" data-k=".94"><i /></div>
          <div className="td-roll td-dash" data-tile="340" data-k="1.16" />
        </div>
        <div className="td-verge">
          {STOPS.map((s, k) => (
            <div key={s.key} data-mood={k}>
              <div className="td-roll td-grass" data-tile="960" data-k=".94" style={{ background: moodOf(s.key).ground, WebkitMaskImage: VERGE, maskImage: VERGE }} />
            </div>
          ))}
        </div>
        {STOPS.map((s) => (
          <div key={s.key} className="td-stone" aria-hidden="true"><b>{s.city}</b>{s.km && <small>{s.km}</small>}</div>
        ))}

        <div className="td-vig" />

        <div className="td-van" role="img" aria-label="Toyota Alphard 40">
          <span className="td-shadow" />
          <span className="td-beam" />
          <div className="td-body">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/journey/body.webp" alt="" width={1300} height={511} />
            <div className="td-paint">
              {STOPS.map((s, k) => <span key={s.key} data-mood={k} style={{ background: moodOf(s.key).sheen }} />)}
              <span className="td-shine" />
            </div>
            <span className="td-brake" />
          </div>
          {WHEELS.map((x) => (
            <span key={x} className="td-wheel" style={{ left: `${x}%` }}>
              <i className="td-tyre" /><i className="td-spin" /><i className="td-rim" /><i className="td-gloss" />
            </span>
          ))}
        </div>

        <div className="container td-in">
          {STOPS.map((s, k) => (
            <div key={s.key} className={`td-text ${at === k ? 'on' : at > k ? 'past' : ''}`} aria-hidden={at !== k}>
              {s.eyebrow && <span className="eyebrow"><i /> {s.eyebrow}</span>}
              <h2>{s.title}</h2>
              {s.desc && <p>{s.desc}</p>}
              {s.perks.length > 0 && <ul className="tj-perks">{s.perks.map((x) => <li key={x}>{x}</li>)}</ul>}
            </div>
          ))}
        </div>

        <div className="td-route">
          <div className="td-line"><i /><b /></div>
          {STOPS.map((s, k) => (
            <span key={s.key} className={k <= at + 0.01 ? 'on' : ''} style={{ left: `${n > 1 ? (k / (n - 1)) * 100 : 0}%` }}><em>{s.city}</em>{s.km && <small>{s.km}</small>}</span>
          ))}
        </div>
      </div>
    </section>
  );
}
