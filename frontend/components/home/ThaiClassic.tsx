'use client';

// The homepage's Thai Journey: the scenes of ThaiJourney.tsx (and its .tj-* styles in globals.css) with a van that
// drives: it comes in from the right and rolls from the first province to the last with turning wheels, head lights and brake
// lights. It moves with the scroll exactly as in ThaiNight.tsx: same length, same road per province, same crossfades.
// Text, order and which provinces show come from the CMS (setting "thai_journey"). The van and the motion are in JourneyVan.tsx.
//
// Each depth of a scene is its own svg, so a frame moves finished pictures instead of redrawing the scene.
import { Children, cloneElement, isValidElement, useEffect, useRef, useState, type ReactElement, type ReactNode, type SVGProps } from 'react';
import { DEFAULT_STOPS, type JourneyStop } from '@/lib/journey';
import { JOURNEY_ART, JourneyDefs, type Art } from './ThaiJourney';
import { JourneyVan, clamp, driveIn, ease, mix, runDrive, travelled } from './JourneyVan';
import './thaiClassic.css';

/** How far each depth slides during a scene, in units of the drawing (as .tj-far, .tj-mid and .tj-near do). */
const SLIDE = { far: 40, mid: 120, near: 300 };
type Depth = keyof typeof SLIDE;

/** A scene's groups in paint order, neighbours of the same depth together. The scenes are plain drawings without hooks. */
function layersOf(art: Art) {
  const out: { depth?: Depth; nodes: ReactNode[] }[] = [];
  Children.forEach((art.C() as ReactElement).props.children, (el, k) => {
    if (!isValidElement<SVGProps<SVGGElement>>(el)) return;
    const depth = el.props.className?.match(/\btj-(far|mid|near)\b/)?.[1] as Depth | undefined;
    // The whole svg slides instead of the group. In ThaiJourney.tsx the sliding overrides the group's own transform, so that goes too.
    const node = cloneElement(el, { key: k, ...(depth && { className: el.props.className!.replace(`tj-${depth}`, '').trim() || undefined, transform: undefined }) });
    const last = out[out.length - 1];
    if (last && last.depth === depth) last.nodes.push(node);
    else out.push({ depth, nodes: [node] });
  });
  return out;
}

/** Head lights: on from dusk, off by day. */
const lampsAt = (art: Art) => (art.day ? 0 : 1);

const FADE = 0.15; // half a crossfade, in scenes

export default function ThaiClassic({ stops: given = DEFAULT_STOPS, art = JOURNEY_ART }: { stops?: JourneyStop[]; art?: Record<string, Art> }) {
  const STOPS = given.filter((s) => art[s.key]);
  const n = STOPS.length;
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0); // the province whose words show; n.5 = between two
  const [centred, setCentred] = useState(false);
  const [near, setNear] = useState(false); // the drawings are heavy: the first comes with the page, the others when the band is near

  useEffect(() => {
    if (!root.current) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: '150% 0px' });
    io.observe(root.current);
    return () => io.disconnect();
  }, [n]);

  useEffect(() => {
    const el = root.current, st = stage.current;
    if (!el || !st || n < 1) return;
    const one = (q: string) => st.querySelector<HTMLElement>(q)!;
    const scenes = Array.from(st.querySelectorAll<HTMLElement>('.tj-scene')).map((s) => ({ el: s, layers: Array.from(s.querySelectorAll<SVGElement>('svg[data-depth]')).map((l) => ({ el: l, by: SLIDE[l.dataset.depth as Depth] })) }));
    const dash = one('.jc-dash'), bar = one('.tj-line i'), dot = one('.tj-line b');
    const lamps = STOPS.map((s) => lampsAt(art[s.key]));
    const names = Array.from(st.querySelectorAll<HTMLElement>('.tj-stops span'));
    let W = 0, unit = 1, lineW = 1, small = false, wide = false, shown = 0, marks: number[] = [];

    const size = () => {
      W = st.clientWidth;
      if (!W) return; // not laid out yet: measured again once it is
      small = matchMedia('(max-width: 600px)').matches || W < st.clientHeight; // too narrow for a whole scene: centred on its landmark
      wide = W >= 900 || W > 1.5 * st.clientHeight; // room for the van beside the words
      unit = Math.max(one('.tj-scene svg').clientHeight / 500, W / 1600);
      const line = one('.tj-line').getBoundingClientRect();
      lineW = line.width;
      marks = names.map((s) => { const r = s.getBoundingClientRect(); return clamp(r.left + r.width / 2 - line.left, 0, lineW); });
      setCentred(small);
    };
    /** The marker: on the first name at the start, on the last at the end, and exactly on a name in the middle of its scene. */
    const markAt = (t: number) => {
      const when = (k: number) => (k === 0 ? 0 : k === n - 1 ? n : k + 0.5);
      let k = 0;
      while (k < n - 2 && t > when(k + 1)) k++;
      return n < 2 ? 0 : mix(marks[k], marks[k + 1], clamp((t - when(k)) / (when(k + 1) - when(k))));
    };

    return runDrive(el, st, {
      size,
      place: (p, van, calm) => {
        let t = travelled(clamp(p)) * n;
        if (calm) t = Math.min(n - 1, Math.floor(t)) + 0.5;
        const cam = t * Math.max(1.6 * W, 1000); // road that passes per province
        const near = Math.min(n - 1, Math.max(1, Math.round(t))), over = ease((t - near + FADE) / (2 * FADE)); // the closest border and how far we are over it
        van({
          cam,
          // It drives in while the band scrolls into view, then gains a little ground all the way to the last province.
          x: W * mix(1.35, wide ? mix(0.66, 0.55, t / n) : mix(0.54, 0.47, t / n), calm ? 1 : driveIn(p)),
          lamps: n < 2 ? lamps[0] : mix(lamps[near - 1], lamps[near], over),
          stop: ease((t - n + 0.14) / 0.12),
        });
        dash.style.transform = `translate3d(${cam % 110}px,0,0)`;
        scenes.forEach((s, k) => {
          const on = k === 0 ? 1 : ease((t - k + FADE) / (2 * FADE));
          const show = on > 0 && (k === n - 1 || t < k + 1 + FADE);
          s.el.style.visibility = show ? 'visible' : 'hidden';
          if (!show) return;
          s.el.style.opacity = on.toFixed(3);
          s.layers.forEach((l) => { l.el.style.transform = `translate3d(${(t - k) * l.by * unit * (small ? 0.35 : 1)}px,0,0)`; });
        });
        const x = markAt(t);
        bar.style.transform = `scaleX(${x / lineW})`;
        dot.style.transform = `translate3d(${x}px,0,0)`;
        const edge = Math.round(t), say = edge > 0 && edge < n && Math.abs(t - edge) < 0.09 ? edge - 0.5 : Math.min(n - 1, Math.floor(t));
        if (say !== shown) { shown = say; setAt(say); }
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, near]);

  if (!n) return null;
  const now = art[STOPS[Math.round(at)].key];

  return (
    <section className="tj" ref={root} style={{ height: `${60 + n * 62}vh` }}>
      <JourneyDefs />
      <div className="tj-stage jc-stage" ref={stage}>
        {STOPS.map((s, k) => {
          const { sky, focus, veil } = art[s.key];
          return (
            <div key={s.key} className="tj-scene" style={{ background: sky }}>
              {(near || k === 0) && layersOf(art[s.key]).map((l, j) => (
                <svg key={j} data-depth={l.depth} viewBox={`${centred ? focus - 800 : 0} 0 1600 500`} preserveAspectRatio="xMidYMax slice" aria-hidden="true">{l.nodes}</svg>
              ))}
              {veil && <div className="jc-veil" style={{ ['--veil' as string]: veil }} />}
            </div>
          );
        })}
        <div className={`tj-vignette${now.day ? ' day' : ''}`} style={now.veil ? { opacity: 0 } : now.edges === undefined ? undefined : { opacity: now.edges }} />

        <div className="container tj-in">
          <div className="tj-copy">
            {STOPS.map((s, k) => (
              <div key={s.key} className={`tj-text ${at === k ? 'on' : at > k ? 'past' : ''}${art[s.key].veil ? ' bright' : ''}`} aria-hidden={at !== k}>
                {s.eyebrow && <span className="eyebrow"><i /> {s.eyebrow}</span>}
                <h2>{s.title}</h2>
                {s.desc && <p>{s.desc}</p>}
                {s.perks.length > 0 && <ul className="tj-perks">{s.perks.map((x) => <li key={x}>{x}</li>)}</ul>}
              </div>
            ))}
          </div>
        </div>

        <div className="tj-road"><div className="jc-dash" /></div>
        <JourneyVan facing="left" />

        <div className="tj-route">
          <div className="tj-line"><i /><b /></div>
          <div className="tj-stops">
            {STOPS.map((s, k) => (
              <span key={s.key} className={k <= at + 0.5 ? 'on' : ''}><em>{s.city}</em>{s.km && <small>{s.km}</small>}</span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
