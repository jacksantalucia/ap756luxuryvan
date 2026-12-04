'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { PHOTO_BOX, type VanPhoto } from '@/lib/fleet';

/**
 * 360° viewer built from a few real photos of the vehicle.
 *  - Drag / swipe to turn the vehicle; it slowly turns by itself when idle.
 *  - Between two photos it cross-fades while each photo tilts in 3D perspective,
 *    so turning feels continuous instead of jumping between pictures.
 *  - The right-hand side (270°/315°) is the left-hand photo mirrored.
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
  autoRotate = true,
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
  // Add mirrored views for the other side of the vehicle.
  const frames = useMemo<Frame[]>(() => {
    const list: Frame[] = photos.map((p) => ({ ...p, mirror: false }));
    for (const p of photos) {
      if (p.yaw > 0 && p.yaw < 180) list.push({ ...p, yaw: 360 - p.yaw, mirror: true });
    }
    return list.sort((a, b) => a.yaw - b.yaw);
  }, [photos]);

  // A static card only needs the one photo it shows.
  const staticOnly = !interactive && !autoRotate;
  const shown = staticOnly ? frames.filter((f) => f.yaw === norm(initialYaw)).slice(0, 1) : frames;
  const visibleFrames = shown.length ? shown : frames.slice(0, 1);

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
    const tick = () => {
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
          yaw.current += 0.3;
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
  }, [autoRotate, staticOnly, scale]);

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
      <div className="pv-stage">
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
              style={{ width: f.w * scale, height: f.h * scale, opacity: 0 }}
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
