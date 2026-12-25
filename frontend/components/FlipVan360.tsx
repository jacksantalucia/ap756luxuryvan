'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { PHOTO_BOX, type VanPhoto } from '@/lib/fleet';
import { useViewerText } from '@/lib/i18n/client';
import { fill } from '@/lib/i18n/text';
import './van3d.css';

/**
 * 360° viewer for a full turn: it shows one sharp view at a time, never two blended together, and turns the way the
 * designer's own preview of the ALPHARD 40 photos (preview_360.html) does, at the same speed whatever the vehicle:
 *  - Drag / swipe to turn: one photo of that preview (11.25°) for every 1/44 of the viewer's width (at least 12 px),
 *    counted from the view on screen when the drag began. The car never turns by itself.
 *  - A flick spins on, a little slower every frame, and stops on the view it reaches. A finger that stopped before
 *    lifting does not spin it.
 *  - The arrow keys turn it one photo of the preview.
 *  - It only ever comes to rest on a real photo, never on a generated in-between view.
 *  - The opening view loads before anything is shown; then the real photos (of a large set, every fourth view), then
 *    the rest.
 *  - Not interactive (cards): only the opening view is loaded and shown.
 */

const PREVIEW_STEP = 360 / 32; // degrees between the preview's photos: its drag and flick are counted in them
const FRAME_MS = 1000 / 60; // a flick is worked out per 60 Hz frame, so it spins the same at any frame rate
const WIDTH_PER_PHOTO = 1 / 44; // drag: one preview photo per this share of the viewer's width...
const MIN_PX_PER_PHOTO = 12; // ...but never fewer pixels than this
const FLICK_MIN = 5; // px per frame the finger must still be moving at for the car to spin on
const FLICK_CARRY = 0.14; // preview photos per frame the spin starts at, for each px per frame of the finger
const FLICK_FADE = 0.9; // share of its speed the spin keeps each frame
const FLICK_STOP = 0.08; // preview photos per frame below which the spin stops

const norm = (a: number) => ((a % 360) + 360) % 360;
/** Signed shortest difference a - b in (-180, 180]. */
const diff = (a: number, b: number) => {
  const d = norm(a - b);
  return d > 180 ? d - 360 : d;
};
/** Index of the view nearest to angle a among those that pass the test, or -1. */
const nearest = (views: VanPhoto[], a: number, ok: (i: number) => boolean = () => true) => {
  let best = -1;
  let bestD = Infinity;
  views.forEach((f, i) => {
    const d = Math.abs(diff(f.yaw, a));
    if (d < bestD && ok(i)) {
      bestD = d;
      best = i;
    }
  });
  return best;
};

export default function FlipVan360({
  photos,
  alt,
  height = 280,
  interactive = true,
  initialYaw = 45,
  hint = true,
}: {
  photos: VanPhoto[];
  alt: string;
  height?: number;
  interactive?: boolean;
  initialYaw?: number;
  hint?: boolean;
}) {
  const words = useViewerText();
  const views = useMemo(() => {
    const sorted = [...photos].sort((a, b) => a.yaw - b.yaw);
    // A card only needs the one view it shows.
    return interactive ? sorted : [sorted[Math.max(0, nearest(sorted, norm(initialYaw)))]];
  }, [photos, interactive, initialYaw]);
  const opening = Math.max(0, nearest(views, norm(initialYaw)));
  const hasTweens = views.some((f) => f.tween);
  /** Loaded first: the opening view and the real photos, or of a large set without generated views every fourth one. */
  const isFirst = (i: number) => i === opening || (!views[i].tween && (hasTweens || views.length <= 40 || i % 4 === 0));
  const firstCount = views.filter((_, i) => isFirst(i)).length;

  const wrapRef = useRef<HTMLDivElement>(null);
  const imgRefs = useRef<(HTMLImageElement | null)[]>([]);
  const angle = useRef(views[opening].yaw);
  const shown = useRef(-1);
  const loaded = useRef<Set<number>>(new Set());
  const firstDone = useRef(0);
  /** The drag in progress: where it began, degrees per pixel, and how fast the finger is moving (px per frame). */
  const drag = useRef<{ x0: number; from: number; perPx: number; x: number; at: number; speed: number } | null>(null);
  const raf = useRef(0);
  const [width, setWidth] = useState(0);
  const [dragging, setDragging] = useState(false);
  /** Whether the views loaded after the first ones are in the page yet. */
  const [later, setLater] = useState(firstCount === views.length);

  // Another vehicle in the same viewer starts over.
  const startedWith = useRef(views);
  if (startedWith.current !== views) {
    startedWith.current = views;
    loaded.current = new Set();
    shown.current = -1;
    firstDone.current = 0;
    angle.current = views[opening].yaw;
    if (later !== (firstCount === views.length)) setLater(firstCount === views.length);
  }

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    // A moment without a size (the page or a part around the viewer hidden) keeps the last one, and so the photos.
    const ro = new ResizeObserver(([e]) => setWidth((w) => e.contentRect.width || w));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  // The same scale as PhotoVan360, so every vehicle appears the same size.
  const maxH = Math.max(PHOTO_BOX.h, ...photos.map((f) => f.h));
  const maxW = Math.max(PHOTO_BOX.w, ...photos.map((f) => f.w));
  const scale = width ? Math.min((height * 0.9) / maxH, (width * 0.96) / maxW) : 0;

  /** Show the view for the current angle (the nearest one that has arrived), and only that one. */
  const show = () => {
    // The car first appears at its opening angle, not at whichever view arrives first.
    if (shown.current < 0 && !loaded.current.has(opening)) return;
    const next = nearest(views, norm(angle.current), (i) => loaded.current.has(i));
    const img = imgRefs.current[next];
    // Asked of the element itself: one that was drawn anew starts hidden, even if its view is the one on show.
    if (!img || (next === shown.current && img.style.visibility === 'visible')) return;
    img.style.visibility = 'visible';
    const prev = imgRefs.current[shown.current];
    if (prev && prev !== img) prev.style.visibility = 'hidden';
    shown.current = next;
  };

  /** Come to rest on the real photo nearest to the current angle. */
  const rest = () => {
    const i = nearest(views, norm(angle.current), (j) => !views[j].tween);
    if (i >= 0) angle.current = views[i].yaw;
    show();
  };

  /** Spin on after a flick, starting at this many preview photos per frame (positive: the way a drag to the right turns it). */
  const spin = (photosPerFrame: number) => {
    const mine = views;
    const from = angle.current;
    let speed = photosPerFrame;
    let travelled = 0;
    let due = FRAME_MS; // the first step comes with the next frame
    let prev = performance.now();
    const tick = (now: number) => {
      if (startedWith.current !== mine) return; // another vehicle is showing now
      due += Math.min(100, Math.max(0, now - prev));
      prev = now;
      for (; due >= FRAME_MS && Math.abs(speed) > FLICK_STOP; due -= FRAME_MS) {
        travelled += speed;
        speed *= FLICK_FADE;
      }
      angle.current = from - travelled * PREVIEW_STEP;
      show();
      if (Math.abs(speed) > FLICK_STOP) raf.current = requestAnimationFrame(tick);
      else rest();
    };
    raf.current = requestAnimationFrame(tick);
  };

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    cancelAnimationFrame(raf.current); // catches the car if it is still spinning
    // Counted from the photo on screen, so the next one comes after the same distance every time.
    if (shown.current >= 0) angle.current = views[shown.current].yaw;
    const pxPerPhoto = Math.max(MIN_PX_PER_PHOTO, e.currentTarget.clientWidth * WIDTH_PER_PHOTO);
    drag.current = { x0: e.clientX, from: angle.current, perPx: PREVIEW_STEP / pxPerPhoto, x: e.clientX, at: e.timeStamp, speed: 0 };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* pointer already released */
    }
    setDragging(true);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const ms = Math.max(8, e.timeStamp - d.at);
    d.speed = d.speed * 0.3 + (((e.clientX - d.x) * FRAME_MS) / ms) * 0.7;
    d.x = e.clientX;
    d.at = e.timeStamp;
    angle.current = d.from - (e.clientX - d.x0) * d.perPx;
    show();
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    setDragging(false);
    // A flick spins on; a finger that stopped before lifting, or a page scroll that took the touch over, does not.
    const flick = e.type === 'pointerup' && e.timeStamp - d.at <= 80 && Math.abs(d.speed) > FLICK_MIN;
    if (flick && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) spin(d.speed * FLICK_CARRY);
    else rest();
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    cancelAnimationFrame(raf.current);
    // One preview photo on, the way a drag to the right (or left) turns the car, to the real photo nearest there.
    const here = nearest(views, norm(angle.current), (j) => !views[j].tween);
    if (here < 0) return;
    const to = views[here].yaw + (e.key === 'ArrowRight' ? -PREVIEW_STEP : PREVIEW_STEP);
    const next = nearest(views, norm(to), (j) => j !== here && !views[j].tween);
    if (next < 0) return;
    angle.current = views[next].yaw;
    show();
  };

  /** A first view that failed still counts, so the later ones are not held back by it. */
  const countFirst = (i: number) => {
    if (!isFirst(i)) return;
    firstDone.current += 1;
    if (firstDone.current >= firstCount) setLater(true);
  };
  const onLoad = (i: number, img: HTMLImageElement) => {
    // Unpacked ahead of time, so showing it later does not stutter.
    const ready = () => {
      if (!loaded.current.has(i)) {
        loaded.current.add(i);
        countFirst(i);
      }
      show();
    };
    img.decode().then(ready, ready);
  };

  return (
    <div
      ref={wrapRef}
      className={`v3-wrap pv-wrap ${interactive ? 'is-interactive' : ''} ${dragging ? 'is-dragging' : ''}`}
      style={{ height }}
      onPointerDown={interactive ? onDown : undefined}
      onPointerMove={interactive ? onMove : undefined}
      onPointerUp={interactive ? onUp : undefined}
      onPointerCancel={interactive ? onUp : undefined}
      onKeyDown={interactive ? onKey : undefined}
      tabIndex={interactive ? 0 : undefined}
      role="img"
      aria-label={interactive ? fill(words.photoKeys, { name: alt }) : alt}
    >
      <div className="v3-glow" />
      <div className="pv-floor" />
      <div className="pv-stage">
        {scale > 0 &&
          views.map((f, i) => (later || isFirst(i)) && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={f.src}
              ref={(el) => {
                imgRefs.current[i] = el;
              }}
              // A card loads the copy nearest to the size it is drawn in.
              sizes={interactive ? undefined : `${Math.round(f.w * scale)}px`}
              srcSet={interactive ? undefined : f.srcSet}
              src={f.src}
              alt=""
              draggable={false}
              decoding="async"
              fetchPriority={i === opening ? 'high' : 'auto'}
              className="pv-frame"
              // Hidden views are not painted at all; only one view is ever visible.
              // Whole pixels and no transform, so the photo is not smeared across two.
              style={{
                width: Math.round(f.w * scale),
                height: Math.round(f.h * scale),
                left: Math.round((width - Math.round(f.w * scale)) / 2),
                bottom: Math.round(height * 0.07),
                visibility: 'hidden',
                willChange: 'auto',
              }}
              onLoad={(e) => onLoad(i, e.currentTarget)}
              onError={() => countFirst(i)}
            />
          ))}
      </div>
      {interactive && hint && (
        <div className="v3-hint">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M3 12a9 9 0 0 1 15.5-6.3L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.3L3 16M3 21v-5h5" />
          </svg>
          {words.drag}
        </div>
      )}
    </div>
  );
}
