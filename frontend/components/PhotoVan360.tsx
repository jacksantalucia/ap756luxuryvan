'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { PHOTO_BOX, type VanPhoto } from '@/lib/fleet';

/**
 * 360° viewer built from a few real photos of the vehicle.
 *  - Drag / swipe to turn the vehicle; it turns by itself only with autoRotate (off by default).
 *  - Between two photos it cross-fades while each photo tilts in 3D perspective,
 *    so turning feels continuous instead of jumping between pictures.
 *  - The right-hand side (270°/315°) is the left-hand photo mirrored.
 *  - A full set (a photo every few degrees, both sides) morphs instead: neighbours share one
 *    outline that moves steadily between them while they cross-fade.
 *  - On release it settles on the nearest photo so the view ends sharp.
 */

interface Frame extends VanPhoto { mirror: boolean }

const TILT = 0.55; // degrees of 3D tilt per degree of turn away from a photo's own angle
const MAX_TILT = 32;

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
  const settleTo = useRef<number | null>(null);
  const drag = useRef<{ x: number } | null>(null);
  const lastInteract = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // One scale for every photo (and every vehicle) so the car keeps its size while turning
  // and all models appear the same size.
  const maxH = Math.max(PHOTO_BOX.h, ...frames.map((f) => f.h));
  const maxW = Math.max(PHOTO_BOX.w, ...frames.map((f) => f.w));
  const scale = width ? Math.min((height * 0.9) / maxH, (width * 0.96) / maxW) : 0;

  const apply = () => {
    const a = norm(yaw.current);
    // Neighbouring photos around the current angle.
    let i1 = visibleFrames.findIndex((f) => f.yaw > a);
    if (i1 === -1) i1 = 0;
    const i0 = (i1 - 1 + visibleFrames.length) % visibleFrames.length;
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
          ? i === i0 ? 1 - blend : i === i1 ? blend : 0
          : i === i0 ? (blend >= 1 ? 0 : 1) : i === i1 ? blend : 0;
        if (!additive) img.style.zIndex = i === i1 ? '2' : '1';
        img.style.opacity = String(opacity);
        img.style.visibility = opacity < 0.01 ? 'hidden' : 'visible';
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
      if (visible && !drag.current) {
        if (settleTo.current !== null) {
          const d = diff(settleTo.current, yaw.current);
          if (Math.abs(d) < 0.3) {
            yaw.current = settleTo.current;
            settleTo.current = null;
          } else {
            yaw.current += d * 0.12;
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
    drag.current = { x: e.clientX };
    settleTo.current = null;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* pointer already released */
    }
    setDragging(true);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    drag.current = { x: e.clientX };
    yaw.current -= dx * 0.45;
    apply();
  };
  const onUp = () => {
    if (!drag.current) return;
    drag.current = null;
    lastInteract.current = performance.now();
    setDragging(false);
    // Settle on the nearest photo.
    const a = norm(yaw.current);
    const nearest = visibleFrames.reduce((best, f) => (Math.abs(diff(a, f.yaw)) < Math.abs(diff(a, best.yaw)) ? f : best));
    settleTo.current = yaw.current + diff(nearest.yaw, a);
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
      aria-label={interactive ? `${alt} ภาพ 360° ลากเพื่อหมุนดูรอบคัน` : alt}
    >
      <div className="v3-glow" />
      <div className="pv-floor" />
      {/* isolation: the photos add up among themselves, not onto the background glow. */}
      <div className="pv-stage" style={dense ? { isolation: 'isolate', perspective: 'none' } : undefined}>
        {scale > 0 &&
          visibleFrames.map((f, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={`${f.src}-${f.mirror}`}
              ref={(el) => {
                imgRefs.current[i] = el;
              }}
              src={f.src}
              alt=""
              draggable={false}
              decoding="async"
              className="pv-frame"
              style={{
                width: f.w * scale,
                height: f.h * scale,
                opacity: 0,
                transform: 'translateX(-50%)',
                transformOrigin: dense ? '50% 100%' : undefined,
                mixBlendMode: dense && additive ? 'plus-lighter' : undefined,
              }}
              onLoad={apply}
            />
          ))}
      </div>
      {interactive && hint && (
        <div className="v3-hint">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M3 12a9 9 0 0 1 15.5-6.3L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.3L3 16M3 21v-5h5" />
          </svg>
          ลากเพื่อหมุนชมรอบคัน 360°
        </div>
      )}
    </div>
  );
}
