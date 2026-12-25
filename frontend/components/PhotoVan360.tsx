'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { PHOTO_BOX, type VanPhoto } from '@/lib/fleet';
import { useViewerText } from '@/lib/i18n/client';
import { fill } from '@/lib/i18n/text';

/**
 * 360° viewer built from a few real photos of the vehicle.
 *  - Drag / swipe to turn the vehicle; it turns by itself only with autoRotate (off by default).
 *  - Between two photos it cross-fades while each photo tilts in 3D perspective,
 *    so turning feels continuous instead of jumping between pictures.
 *  - The right-hand side (270°/315°) is the left-hand photo mirrored.
 *  - A full set (a photo every few degrees, both sides) morphs instead: neighbours share one
 *    outline that moves steadily between them while they cross-fade.
 *  - The car follows the finger with a little weight, glides on after a flick, and always comes to
 *    rest on a photo so the view ends sharp.
 *  - A large set loads a photo every ~16 degrees first, then the ones in between. If it has generated
 *    in-between views (tween), the real photos load first and the car only ever rests on those.
 */

interface Frame extends VanPhoto { mirror: boolean }

const TILT = 0.55; // degrees of 3D tilt per degree of turn away from a photo's own angle
const MAX_TILT = 32;
const DRAG = 0.45; // degrees per pixel
const FOLLOW_MS = 45; // how closely the car follows the finger
const SETTLE_MS = 190; // how softly it comes to rest
const GLIDE_MS = 170; // how far a flick carries
const MAX_GLIDE = 70; // degrees

const norm = (a: number) => ((a % 360) + 360) % 360;
/** Signed shortest difference a - b in (-180, 180]. */
const diff = (a: number, b: number) => {
  const d = norm(a - b);
  return d > 180 ? d - 360 : d;
};
const smooth = (t: number) => t * t * (3 - 2 * t);

export default function PhotoVan360({
  photos,
  alt,
  height = 280,
  autoRotate = false,
  interactive = true,
  initialYaw = 45,
  hint = true,
}: {
  photos: VanPhoto[];
  alt: string;
  height?: number;
  autoRotate?: boolean;
  interactive?: boolean;
  initialYaw?: number;
  hint?: boolean;
}) {
  const words = useViewerText();
  // Add mirrored views for the other side of the vehicle, unless that side was photographed too.
  const frames = useMemo<Frame[]>(() => {
    const list: Frame[] = photos.map((p) => ({ ...p, mirror: !!p.mirror }));
    if (photos.some((p) => p.yaw > 180)) return list.sort((a, b) => a.yaw - b.yaw);
    for (const p of photos) {
      if (p.yaw > 0 && p.yaw < 180) list.push({ ...p, yaw: 360 - p.yaw, mirror: true });
    }
    return list.sort((a, b) => a.yaw - b.yaw);
  }, [photos]);

  // A static card only needs the one photo it shows.
  const staticOnly = !interactive && !autoRotate;
  const shown = staticOnly ? frames.filter((f) => f.yaw === norm(initialYaw)).slice(0, 1) : frames;
  const visibleFrames = shown.length ? shown : frames.slice(0, 1);
  // A full photo turn (a view every few degrees) morphs between neighbours instead of tilting each photo.
  const dense = visibleFrames.length >= 12;
  // Checked after mount: the server has no real CSS object. Images are only drawn after mount anyway.
  const [additive, setAdditive] = useState(false);
  useEffect(() => setAdditive(window.CSS?.supports?.('mix-blend-mode', 'plus-lighter') ?? false), []);
  const spanAt = (a: number) => {
    let i1 = visibleFrames.findIndex((f) => f.yaw > a);
    if (i1 === -1) i1 = 0;
    const f0 = visibleFrames[(i1 - 1 + visibleFrames.length) % visibleFrames.length];
    return norm(visibleFrames[i1].yaw - f0.yaw) || 360;
  };

  const wrapRef = useRef<HTMLDivElement>(null);
  const imgRefs = useRef<(HTMLImageElement | null)[]>([]);
  const yaw = useRef(initialYaw);
  /** Where the car is heading: under the finger while dragging, a photo's angle after release. */
  const goal = useRef<number | null>(null);
  const drag = useRef<{ x: number; at: number; speed: number } | null>(null);
  const loaded = useRef<Set<number>>(new Set());
  const lastInteract = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [width, setWidth] = useState(0);

  // Large sets: first a photo every few steps (and the opening view), so turning works right away.
  const [allFrames, setAllFrames] = useState(false);
  // Another vehicle in the same viewer starts over.
  const shownPhotos = useRef(photos);
  if (shownPhotos.current !== photos) {
    shownPhotos.current = photos;
    loaded.current = new Set();
    if (allFrames) setAllFrames(false);
  }
  const hasTweens = visibleFrames.some((f) => f.tween);
  const isFirst = (f: Frame, i: number) =>
    visibleFrames.length <= 40 || (hasTweens ? !f.tween : i % 4 === 0) || f.yaw === norm(initialYaw);
  const firstCount = visibleFrames.filter(isFirst).length;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    // A moment without a size (the page or a part around the viewer hidden) keeps the last one, and so the photos.
    const ro = new ResizeObserver(([e]) => setWidth((w) => e.contentRect.width || w));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // One scale for every photo (and every vehicle) so the car keeps its size while turning
  // and all models appear the same size.
  const maxH = Math.max(PHOTO_BOX.h, ...frames.map((f) => f.h));
  const maxW = Math.max(PHOTO_BOX.w, ...frames.map((f) => f.w));
  const scale = width ? Math.min((height * 0.9) / maxH, (width * 0.96) / maxW) : 0;

  const apply = () => {
    if (staticOnly) {
      const img = imgRefs.current[0];
      if (img) img.style.opacity = '1';
      return;
    }
    const a = norm(yaw.current);
    // The car first appears at its opening angle, not at whichever photo happens to arrive first.
    const opening = visibleFrames.findIndex((f) => f.yaw === a);
    if (dense && opening >= 0 && a === norm(initialYaw) && !loaded.current.has(opening)) return;
    // Neighbouring photos around the current angle. A dense set only uses photos that have arrived.
    const usable = visibleFrames.map((_, i) => i).filter((i) => !dense || loaded.current.has(i));
    if (!usable.length) return;
    let n1 = usable.findIndex((i) => visibleFrames[i].yaw > a);
    if (n1 === -1) n1 = 0;
    const i1 = usable[n1];
    const i0 = usable[(n1 - 1 + usable.length) % usable.length];
    const f0 = visibleFrames[i0];
    const f1 = visibleFrames[i1];
    const span = norm(f1.yaw - f0.yaw) || 360;
    const t = norm(a - f0.yaw) / span;

    if (dense) {
      // Both neighbours are stretched to the same outline, which moves steadily from one photo's
      // outline to the next, while they cross-fade at a steady rate: the silhouette turns
      // continuously and the two pictures line up, so there is no jump at the swap.
      const w = f0.w + (f1.w - f0.w) * t;
      const h = f0.h + (f1.h - f0.h) * t;
      const blend = Math.min(1, Math.max(0, (t - 0.1) / 0.8));
      visibleFrames.forEach((f, i) => {
        const img = imgRefs.current[i];
        if (!img) return;
        // Two half-transparent photos stacked normally are only ~75% opaque together, so the
        // background flashes through the car at every swap. Added together (plus-lighter) they
        // stay fully opaque; without it, keep the outgoing photo solid underneath the incoming one.
        const opacity = additive
          ? i0 === i1 ? (i === i0 ? 1 : 0) : i === i0 ? 1 - blend : i === i1 ? blend : 0
          : i === i0 ? (blend >= 1 ? 0 : 1) : i === i1 ? blend : 0;
        if (!additive) img.style.zIndex = i === i1 ? '2' : '1';
        img.style.opacity = String(opacity);
        img.style.visibility = opacity < 0.01 ? 'hidden' : 'visible';
        img.style.willChange = opacity < 0.01 ? 'auto' : 'transform, opacity';
        // Hidden photos still take up layout: keep them centred so they never widen the page.
        if (opacity < 0.01) {
          img.style.transform = 'translateX(-50%)';
          return;
        }
        const sx = (w / f.w) * (f.mirror ? -1 : 1);
        img.style.transform = `translateX(-50%) scale(${sx.toFixed(4)}, ${(h / f.h).toFixed(4)})`;
      });
      return;
    }

    // Hold each photo for a while, cross-fade in the middle of the turn.
    const blend = visibleFrames.length > 1 ? smooth(Math.min(1, Math.max(0, (t - 0.32) / 0.36))) : 0;

    visibleFrames.forEach((f, i) => {
      const img = imgRefs.current[i];
      if (!img) return;
      const opacity = i === i0 ? 1 - blend : i === i1 ? blend : 0;
      const tilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, diff(a, f.yaw) * TILT));
      img.style.opacity = String(opacity);
      img.style.visibility = opacity < 0.01 ? 'hidden' : 'visible';
      // Turning towards a larger yaw swings the nose left, so the right edge moves away (+rotateY).
      img.style.transform = `translateX(-50%) rotateY(${tilt}deg)${f.mirror ? ' scaleX(-1)' : ''}`;
    });
  };

  useEffect(() => {
    apply();
    if (staticOnly) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    if (wrapRef.current) io.observe(wrapRef.current);
    let prev = performance.now();
    let pace = 1;
    const tick = (now: number) => {
      // Turn at a fixed speed per second, whatever the device's frame rate.
      const dt = Math.min(50, now - prev);
      prev = now;
      if (visible) {
        if (goal.current !== null) {
          const d = goal.current - yaw.current;
          if (Math.abs(d) < 0.04) {
            yaw.current = goal.current;
            if (!drag.current) goal.current = null;
          } else {
            // Close the same share of the gap per millisecond, whatever the frame rate.
            yaw.current += d * (1 - Math.exp(-dt / (drag.current ? FOLLOW_MS : SETTLE_MS)));
          }
          apply();
        } else if (autoRotate && !reduce && performance.now() - lastInteract.current > 3000) {
          // Photos are 4-24 degrees apart. Turning a little slower through close photos and faster
          // across wide gaps keeps the swaps at an even rhythm; the pace eases so speed never jumps.
          const target = dense ? Math.min(1.5, Math.max(0.6, Math.sqrt(spanAt(norm(yaw.current)) / 12))) : 1;
          pace += (target - pace) * Math.min(1, dt / 400);
          yaw.current += 0.018 * dt * pace;
          apply();
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRotate, staticOnly, scale, additive]);

  const onDown = (e: React.PointerEvent) => {
    if (!interactive) return;
    drag.current = { x: e.clientX, at: e.timeStamp, speed: 0 };
    goal.current = yaw.current; // catches the car if it is still gliding
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* pointer already released */
    }
    setDragging(true);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const turn = -(e.clientX - d.x) * DRAG;
    const ms = Math.max(1, e.timeStamp - d.at);
    d.speed = d.speed * 0.6 + (turn / ms) * 0.4;
    d.x = e.clientX;
    d.at = e.timeStamp;
    goal.current = (goal.current ?? yaw.current) + turn;
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    lastInteract.current = performance.now();
    setDragging(false);
    // A flick carries on a little; a finger that stopped before lifting does not.
    const still = e.timeStamp - d.at > 80 || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const glide = still ? 0 : Math.max(-MAX_GLIDE, Math.min(MAX_GLIDE, d.speed * GLIDE_MS));
    const end = (goal.current ?? yaw.current) + glide;
    // Come to rest on the nearest photo.
    const a = norm(end);
    const nearest = visibleFrames.filter((f) => !f.tween).reduce((best, f) => (Math.abs(diff(a, f.yaw)) < Math.abs(diff(a, best.yaw)) ? f : best));
    goal.current = end + diff(nearest.yaw, a);
  };
  const onPhoto = (i: number, img: HTMLImageElement) => {
    // Unpacked ahead of time, so the first turn does not stutter.
    const ready = () => {
      loaded.current.add(i);
      if (loaded.current.size >= firstCount) setAllFrames(true);
      apply();
    };
    img.decode().then(ready, ready);
  };

  return (
    <div
      ref={wrapRef}
      className={`v3-wrap pv-wrap ${dragging ? 'is-dragging' : ''} ${interactive ? 'is-interactive' : ''}`}
      style={{ height }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      role="img"
      aria-label={interactive ? fill(words.photo, { name: alt }) : alt}
    >
      <div className="v3-glow" />
      <div className="pv-floor" />
      {/* isolation: the photos add up among themselves, not onto the background glow. */}
      <div className="pv-stage" style={dense ? { isolation: 'isolate', perspective: 'none' } : undefined}>
        {scale > 0 &&
          visibleFrames.map((f, i) => (allFrames || isFirst(f, i)) && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={`${f.src}-${f.mirror}`}
              ref={(el) => {
                imgRefs.current[i] = el;
              }}
              // A still loads the copy nearest to the size it is drawn in.
              sizes={staticOnly ? `${Math.round(f.w * scale)}px` : undefined}
              srcSet={staticOnly ? f.srcSet : undefined}
              src={f.src}
              alt=""
              draggable={false}
              decoding="async"
              fetchPriority={f.yaw === norm(initialYaw) ? 'high' : 'auto'}
              className="pv-frame"
              // A still sits on whole pixels without a transform, so the photo is not smeared across two.
              style={staticOnly ? {
                width: Math.round(f.w * scale),
                height: Math.round(f.h * scale),
                left: Math.round((width - Math.round(f.w * scale)) / 2),
                bottom: Math.round(height * 0.07),
                opacity: 0,
                transform: f.mirror ? 'scaleX(-1)' : undefined,
                willChange: 'auto',
              } : {
                width: f.w * scale,
                height: f.h * scale,
                opacity: 0,
                transform: 'translateX(-50%)',
                transformOrigin: dense ? '50% 100%' : undefined,
                mixBlendMode: dense && additive ? 'plus-lighter' : undefined,
              }}
              onLoad={(e) => onPhoto(i, e.currentTarget)}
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
