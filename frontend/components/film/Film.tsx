'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Destination } from '@/lib/routes';
import type { Vehicle } from '@/lib/types';
import BookingScene from './BookingScene';
import CabinPlan from './CabinPlan';
import Magnetic from './Magnetic';
import Roll from './Roll';
import { calloutsFor, filmCar, type FilmCar } from './scenes';
import { Stage, type StageFrame } from './stage';

/** Length of each scene in screen heights; the reel is their sum plus the screen it plays on. */
const LENGTH = [1.1, 1.9, 2.3, 1.5, 1.5];
const TOTAL = LENGTH.reduce((a, b) => a + b, 0);

/** When each scene's words are on screen: [starts to appear, fully in, starts to leave, gone]. */
const ON: [number, number, number, number][] = [
  [-2, -1, 0.42, 0.78],
  [1.5, 1.68, 1.86, 1.99],
  [2.12, 2.3, 2.8, 2.92],
  [3.1, 3.3, 3.72, 3.88],
  [4.08, 4.26, 4.9, 5.12],
];

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Scroll distance (in screens) to script time. */
function timeAt(screens: number): number {
  let left = screens;
  for (let i = 0; i < LENGTH.length; i++) {
    if (left < LENGTH[i]) return i + Math.max(0, left) / LENGTH[i];
    left -= LENGTH[i];
  }
  return LENGTH.length + clamp(left);
}

export default function Film({ vehicles, title, subtitle, destinations, phone, lineUrl }: {
  vehicles: Vehicle[];
  title: string;
  subtitle: string | null;
  destinations: Destination[];
  phone: { tel: string; label: string };
  lineUrl: string | null;
}) {
  const [slug, setSlug] = useState(vehicles[0]?.slug ?? '');
  const [live, setLive] = useState<'wait' | 'on' | 'still'>('wait');
  const [scene, setScene] = useState(0);
  const vehicle = vehicles.find((v) => v.slug === slug) ?? vehicles[0];
  const cars = useMemo(() => Object.fromEntries(vehicles.map((v) => [v.slug, filmCar(v)!])) as Record<string, FilmCar>, [vehicles]);
  const car = cars[vehicle?.slug];
  const callouts = useMemo(() => (vehicle ? calloutsFor(vehicle) : []), [vehicle]);
  const rest = useMemo(() => vehicle?.amenities.filter((a) => !callouts.some((c) => c.label === a)) ?? [], [vehicle, callouts]);
  const lounge = vehicle?.seat_layout.flat().find((x) => x.t === 'captain') ?? vehicle?.seat_layout.flat().find((x) => x.t === 'bench');

  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const reel = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const scenes = useRef<(HTMLElement | null)[]>([]);
  const notes = useRef<(HTMLLIElement | null)[]>([]);
  const ruler = useRef<HTMLInputElement>(null);
  const degrees = useRef<HTMLOutputElement>(null);
  const calloutsNow = useRef(callouts);
  calloutsNow.current = callouts;

  // Labels and words follow the picture, frame by frame, without going through React.
  const place = useCallback((s: number, f: StageFrame | null) => {
    let front = 0;
    ON.forEach(([a, b, c, d], i) => {
      const el = scenes.current[i];
      if (!el) return;
      const inn = clamp((s - a) / (b - a));
      const out = clamp((s - c) / (d - c));
      const show = inn * (1 - out);
      if (show > 0.5) front = i;
      el.style.setProperty('--p', inn.toFixed(3));
      el.style.setProperty('--out', out.toFixed(3));
      el.style.opacity = (Math.min(1, inn * 1.6) * (1 - out)).toFixed(3);
      el.style.visibility = show > 0.004 ? 'visible' : 'hidden';
    });
    setScene(s >= 5 ? 5 : front);
    if (!f) return;

    if (s > 2 && s < 3) {
      const W = view.current!.clientWidth;
      const roof = f.at(0.5, 0.07)[1];
      calloutsNow.current.forEach((c, i) => {
        const el = notes.current[i];
        if (!el) return;
        const [x, y] = f.at(c.u, c.v);
        const levels = W < 760 ? 4 : 3;
        const top = Math.max(W < 760 ? 72 : 88, roof - 34 - (levels - 1 - (i % levels)) * (W < 760 ? 30 : 34));
        const seen = clamp((x / W - 0.06) / 0.1) * clamp((0.93 - x / W) / 0.14);
        el.style.transform = `translate(${x.toFixed(1)}px, ${top.toFixed(1)}px)`;
        el.style.setProperty('--len', `${Math.max(0, y - top).toFixed(1)}px`);
        el.style.setProperty('--seen', seen.toFixed(3));
        el.classList.toggle('left', x > W * 0.72);
      });
    }
    if (ruler.current && document.activeElement !== ruler.current) ruler.current.value = String(Math.round(f.yaw / 11.25) * 11.25);
    if (degrees.current) degrees.current.textContent = `${Math.round(f.yaw) % 360}°`;
  }, []);

  // The stage and everything that feeds it.
  useEffect(() => {
    if (!car) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let st: Stage | null = null;
    let gone = false;
    const time = () => {
      const r = reel.current!.getBoundingClientRect();
      const h = view.current!.clientHeight;
      return timeAt(-r.top / h);
    };
    const onScroll = () => {
      const s = time();
      // The menu steps aside once the booking text scrolls under it.
      root.current!.classList.toggle('reading', reel.current!.getBoundingClientRect().bottom < -24);
      if (st) st.scrollTo(s);
      else place(s, null);
    };
    const fail = () => { st = null; stage.current = null; setLive('still'); place(time(), null); };

    // Letters for the name behind the car are drawn once the font is here.
    const family = getComputedStyle(root.current!).getPropertyValue('--font-krona').trim() || 'sans-serif';
    Promise.race([document.fonts.load(`400 100px ${family.split(',')[0]}`, 'ALPHARD 40'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {}).then(() => {
      if (gone) return;
      try {
        st = new Stage(canvas.current!, family, calm);
      } catch {
        fail();
        return;
      }
      stage.current = st;
      st.onFail = fail;
      st.onReady = () => setLive('on');
      st.onFrame = (f) => place(f.s, f);
      st.resize();
      st.scrollTo(time(), true);
      st.show(carNow.current);
    });

    const seen = new IntersectionObserver(([e]) => stage.current?.setVisible(e.isIntersecting));
    seen.observe(canvas.current!);
    const size = new ResizeObserver(() => { stage.current?.resize(); onScroll(); });
    size.observe(canvas.current!);
    const lamp = (e: PointerEvent) => {
      const r = canvas.current!.getBoundingClientRect();
      stage.current?.light(e.clientX - r.left, e.clientY - r.top, e.pointerType === 'mouse' || e.buttons > 0);
    };
    const lampOff = (e: PointerEvent) => { if (e.type === 'pointerleave' || e.pointerType !== 'mouse') stage.current?.light(e.clientX, e.clientY, false); };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pointermove', lamp, { passive: true });
    window.addEventListener('pointerup', lampOff, { passive: true });
    window.addEventListener('pointercancel', lampOff, { passive: true });
    document.documentElement.addEventListener('pointerleave', lampOff);
    return () => {
      gone = true;
      seen.disconnect();
      size.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', lamp);
      window.removeEventListener('pointerup', lampOff);
      window.removeEventListener('pointercancel', lampOff);
      document.documentElement.removeEventListener('pointerleave', lampOff);
      stage.current?.destroy();
      stage.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const carNow = useRef(car);
  useEffect(() => {
    carNow.current = car;
    if (car) stage.current?.show(car);
  }, [car]);

  // Pulling the car round. Vertical moves stay the page's own scroll (touch-action: pan-y).
  const pull = useRef<{ id: number; x: number; t: number } | null>(null);
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest('a, button, input, label') || (e.pointerType === 'mouse' && e.button !== 0) || !stage.current?.canTurn) return;
    pull.current = { id: e.pointerId, x: e.clientX, t: e.timeStamp };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.classList.add('held');
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = pull.current;
    if (!p || p.id !== e.pointerId) return;
    stage.current?.pull(e.clientX - p.x, (e.timeStamp - p.t) / 1000);
    p.x = e.clientX;
    p.t = e.timeStamp;
  };
  const up = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pull.current?.id !== e.pointerId) return;
    e.currentTarget.classList.remove('held');
    stage.current?.release(e.timeStamp - (pull.current?.t ?? 0) > 90);
    pull.current = null;
  };

  if (!vehicle || !car) {
    return <div className="film film-empty"><p>ยังไม่มีรถให้แสดงในขณะนี้</p><Link href="/">กลับหน้าแรก</Link></div>;
  }

  const turns = car.views.length > 1;
  const still = car.views[turns ? 4 : 0].small;

  return (
    <div className={`film ${live}`} ref={root} style={{ '--reel': TOTAL + 1 } as React.CSSProperties}>
      <nav className="fm-nav" aria-label="เมนูหน้านี้">
        <Link href="/" className="fm-mark">AP756</Link>
        <a href="#models">เลือกรถ</a>
        <a href="#book">จองรถ</a>
      </nav>

      <div className="fm-rail" aria-hidden="true">
        <div className="fm-stage">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="fm-still" src={still} alt="" />
          <canvas ref={canvas} />
        </div>
      </div>

      <div className="fm-reel" ref={reel}>
        <span id="models" className="fm-anchor" style={{ '--at': LENGTH[0] + LENGTH[1] + LENGTH[2] + LENGTH[3] + LENGTH[4] * 0.45 } as React.CSSProperties} />
        <div className={`fm-view ${turns ? 'turns' : ''}`} ref={view} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>

          <section className="fm-scene fm-open" ref={(el) => { scenes.current[0] = el; }}>
            <h1>{title}</h1>
            {subtitle && <p className="fm-lead">{subtitle}</p>}
            <Magnetic><a className="fm-cta" href="#book">จองรถ</a></Magnetic>
            <span className="fm-scroll" aria-hidden="true">เลื่อนลงเพื่อเปิดไฟ</span>
          </section>

          <section className="fm-scene fm-reveal" ref={(el) => { scenes.current[1] = el; }}>
            <h2><span className="fm-sr">{vehicle.name}</span></h2>
            {vehicle.tagline && <p className="fm-line" key={vehicle.slug}>{vehicle.tagline}</p>}
          </section>

          <section className="fm-scene fm-close" ref={(el) => { scenes.current[2] = el; }}>
            <ul className="fm-notes" key={vehicle.slug}>
              {callouts.map((c, i) => (
                <li key={c.label} ref={(el) => { notes.current[i] = el; }}><i aria-hidden="true" /><span>{c.label}</span></li>
              ))}
            </ul>
            <div className="fm-foot">
              <h2>ในรถ {vehicle.model} มีอะไรบ้าง</h2>
              {rest.length > 0 && <p>{callouts.length ? 'และยังมี ' : ''}{rest.join(' · ')}</p>}
            </div>
          </section>

          <section className="fm-scene fm-cabin" ref={(el) => { scenes.current[3] = el; }}>
            <CabinPlan vehicle={vehicle} key={vehicle.slug} />
            <div className="fm-cabin-text">
              <h2>{lounge?.name ?? 'ห้องโดยสาร'}</h2>
              {lounge?.f && <ul>{lounge.f.map((x) => <li key={x}>{x}</li>)}</ul>}
              <dl className="fm-specs">
                <div><dd><Roll value={vehicle.seats} on={scene === 3} /></dd><dt>ที่นั่งผู้โดยสาร</dt></div>
                <div><dd><Roll value={vehicle.luggage} on={scene === 3} /></dd><dt>กระเป๋าเดินทาง</dt></div>
              </dl>
            </div>
          </section>

          <section className="fm-scene fm-models" ref={(el) => { scenes.current[4] = el; }}>
            <h2 id="fm-models-h">เลือกรถของคุณ</h2>
            <div className="fm-list" role="radiogroup" aria-labelledby="fm-models-h">
              {vehicles.map((v) => (
                <button key={v.slug} type="button" role="radio" aria-checked={v.slug === vehicle.slug} onClick={() => setSlug(v.slug)}>
                  {v.model}
                </button>
              ))}
            </div>
            <div className="fm-pick">
              <dl className="fm-specs">
                <div><dd><Roll value={vehicle.seats} on={scene >= 4} /></dd><dt>ที่นั่ง</dt></div>
                <div><dd><Roll value={vehicle.luggage} on={scene >= 4} /></dd><dt>กระเป๋า</dt></div>
                <div className="wide"><dd><Roll value={vehicle.pricing.base_fare} on={scene >= 4} prefix="฿" /></dd><dt>ราคาเริ่มต้น รวม {vehicle.pricing.included_km} กม.แรก</dt></div>
              </dl>
              <Magnetic><a className="fm-cta" href="#book">จองรุ่นนี้</a></Magnetic>
            </div>
            <div className="fm-ruler" hidden={!turns}>
              <label htmlFor="fm-angle">ลากรถเพื่อหมุนดูรอบคัน</label>
              <input id="fm-angle" ref={ruler} type="range" min={0} max={348.75} step={11.25} defaultValue={45} onChange={(e) => stage.current?.turnTo(Number(e.target.value))} />
              <output ref={degrees} htmlFor="fm-angle">45°</output>
            </div>
            {!turns && <p className="fm-ruler single">รุ่นนี้มีภาพมุมเดียว</p>}
          </section>
        </div>
      </div>

      <BookingScene vehicles={vehicles} vehicle={vehicle} onVehicle={setSlug} destinations={destinations} phone={phone} lineUrl={lineUrl} />
    </div>
  );
}
