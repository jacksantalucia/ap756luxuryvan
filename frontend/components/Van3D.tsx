'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useViewerText } from '@/lib/i18n/client';
import { fallbackFleet, flipbookTurns, shapeFor, vanPhotos } from '@/lib/fleet';
import FlipVan360 from './FlipVan360';
import PhotoVan360 from './PhotoVan360';
import './van3d.css';

/**
 * A real CSS-3D luxury van (no WebGL): cuboids with preserve-3d.
 * Drag / swipe to spin it; it slowly auto-rotates when idle.
 */

const W = 132; // body width (z)
const WHEEL_R = 25;

interface FaceSet {
  front?: ReactNode;
  back?: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  top?: ReactNode;
  bottom?: ReactNode;
}

function Cuboid({ l, h, w, x = 0, y = 0, faces, className = '' }: { l: number; h: number; w: number; x?: number; y?: number; faces: FaceSet; className?: string }) {
  const face = (fw: number, fh: number, transform: string, cls: string, content: ReactNode) => (
    <div className={`v3-face ${cls}`} style={{ width: fw, height: fh, marginLeft: -fw / 2, marginTop: -fh / 2, transform }}>
      {content}
    </div>
  );
  return (
    <div className={`v3-cuboid ${className}`} style={{ transform: `translate3d(${x}px, ${y}px, 0)` }}>
      {face(l, h, `translateZ(${w / 2}px)`, 'v3-side', faces.right)}
      {face(l, h, `rotateY(180deg) translateZ(${w / 2}px)`, 'v3-side', faces.left)}
      {face(w, h, `rotateY(90deg) translateZ(${l / 2}px)`, 'v3-front', faces.front)}
      {face(w, h, `rotateY(-90deg) translateZ(${l / 2}px)`, 'v3-back', faces.back)}
      {face(l, w, `rotateX(90deg) translateZ(${h / 2}px)`, 'v3-top', faces.top)}
      {face(l, w, `rotateX(-90deg) translateZ(${h / 2}px)`, 'v3-bottom', faces.bottom)}
    </div>
  );
}

function Wheel({ x, y }: { x: number; y: number }) {
  const discs = [];
  for (const side of [1, -1]) {
    for (let i = 0; i < 5; i++) {
      const z = side * (W / 2 + 1 - i * 5);
      discs.push(
        <div
          key={`${side}-${i}`}
          className={`v3-wheel ${i === 0 ? 'outer' : ''}`}
          style={{ width: WHEEL_R * 2, height: WHEEL_R * 2, marginLeft: -WHEEL_R, marginTop: -WHEEL_R, transform: `translate3d(${x}px, ${y}px, ${z}px)${side < 0 ? ' rotateY(180deg)' : ''}` }}
        />,
      );
    }
  }
  return <>{discs}</>;
}

/** Side of the cabin, drawn with the front of the van on the right. */
function CabinSide({ cabinLen, rearWheelAt, frontWheelAt, mirror }: { cabinLen: number; rearWheelAt: number; frontWheelAt: number; mirror?: boolean }) {
  const arch = (at: number) => <i className="v3-arch" style={{ left: at - WHEEL_R - 5, width: (WHEEL_R + 5) * 2, height: WHEEL_R + 8 }} />;
  return (
    <div className="v3-paint" style={mirror ? { transform: 'scaleX(-1)' } : undefined}>
      <div className="v3-windows">
        <i style={{ flex: 2.2 }} />
        <i style={{ flex: 3 }} />
        <i style={{ flex: 2.6 }} />
        <i className="v3-win-front" style={{ flex: 1.8 }} />
      </div>
      <i className="v3-stripe" />
      <i className="v3-seam" style={{ left: cabinLen * 0.38 }} />
      <i className="v3-seam" style={{ left: cabinLen * 0.7 }} />
      <i className="v3-seam" style={{ left: cabinLen * 0.88 }} />
      <i className="v3-handle" style={{ left: cabinLen * 0.66 }} />
      <i className="v3-handle" style={{ left: cabinLen * 0.84 }} />
      {arch(rearWheelAt)}
      {arch(frontWheelAt)}
      <i className="v3-sill" />
    </div>
  );
}

type Van3DProps = {
  slug?: string;
  /** Vehicle name for the photo's alt text. */
  name?: string;
  /** Body style for vehicles without a tuned shape (added in the CMS). */
  body?: 'van' | 'mpv' | 'sedan' | null;
  color?: string;
  height?: number;
  autoRotate?: boolean;
  interactive?: boolean;
  initialAngle?: number;
  hint?: boolean;
};

/**
 * Uses the real-photo 360° viewer when the vehicle has photos, else the CSS model.
 * A full turn listed in flipbookTurns is shown one sharp view at a time (FlipVan360); other photo sets cross-fade.
 * A vehicle with a single photo is shown still: there are no other angles to turn to.
 */
export default function Van3D(props: Van3DProps) {
  const words = useViewerText();
  const photos = vanPhotos[props.slug ?? ''];
  if (photos) {
    const still = photos.length < 2;
    const alt = props.name ?? fallbackFleet.find((v) => v.slug === props.slug)?.name ?? words.van;
    if (!still && flipbookTurns.has(props.slug ?? '')) {
      return <FlipVan360 photos={photos} alt={alt} height={props.height} interactive={props.interactive} hint={props.hint} initialYaw={45} />;
    }
    return (
      <PhotoVan360
        photos={photos}
        alt={alt}
        height={props.height}
        autoRotate={still ? false : props.autoRotate}
        interactive={still ? false : props.interactive}
        hint={still ? false : props.hint}
        initialYaw={45}
      />
    );
  }
  return <CssVan3D {...props} />;
}

function CssVan3D({
  slug = 'toyota-alphard-40',
  body,
  color = '#f2f2f5',
  height = 280,
  autoRotate = false,
  interactive = true,
  initialAngle = -32,
  hint = true,
}: Van3DProps) {
  const words = useViewerText();
  const shape = shapeFor(slug, body);
  const { length: L, height: H, hood } = shape;
  const hoodH = Math.round(H * 0.42);
  const cabinLen = L - hood;

  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const angle = useRef({ y: initialAngle, x: -14 });
  const drag = useRef<{ x: number; y: number; t: number } | null>(null);
  const lastInteract = useRef(0);
  const [scale, setScale] = useState(1);
  const [dragging, setDragging] = useState(false);

  // Fit to container width
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      setScale(Math.min(1.25, entry.contentRect.width / (L + 150)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [L]);

  const apply = () => {
    if (stageRef.current) {
      stageRef.current.style.transform = `translateY(${-WHEEL_R / 2}px) rotateX(${angle.current.x}deg) rotateY(${angle.current.y}deg)`;
    }
  };

  // Render loop (only runs while auto-rotating; drags apply directly)
  useEffect(() => {
    apply();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!autoRotate || reduce) return;
    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    if (wrapRef.current) io.observe(wrapRef.current);
    const tick = () => {
      if (visible && !drag.current && performance.now() - lastInteract.current > 2500) {
        angle.current.y += 0.22;
        apply();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRotate]);

  const onDown = (e: React.PointerEvent) => {
    if (!interactive) return;
    drag.current = { x: e.clientX, y: e.clientY, t: performance.now() };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragging(true);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    drag.current = { x: e.clientX, y: e.clientY, t: performance.now() };
    angle.current.y += dx * 0.6;
    angle.current.x = Math.max(-40, Math.min(4, angle.current.x - dy * 0.3));
    apply();
  };
  const onUp = () => {
    drag.current = null;
    lastInteract.current = performance.now();
    setDragging(false);
  };

  const rearWheelX = -L / 2 + L * 0.19;
  const frontWheelX = L / 2 - hood * 0.95;
  const wheelY = H / 2;
  // positions relative to the cabin's left edge (rear) for wheel arches
  const rearOnCabin = rearWheelX + L / 2;
  const frontOnCabin = frontWheelX + L / 2;
  const frontOnHood = frontWheelX - (L / 2 - hood);

  const glass = <div className="v3-glass" />;
  const hoodSide = (mirror?: boolean) => (
    <div className="v3-paint" style={mirror ? { transform: 'scaleX(-1)' } : undefined}>
      <i className="v3-stripe" style={{ top: 3 }} />
      <i className="v3-arch" style={{ left: frontOnHood - WHEEL_R - 5, width: (WHEEL_R + 5) * 2, height: WHEEL_R + 8 }} />
      <i className="v3-sill" />
    </div>
  );

  return (
    <div
      ref={wrapRef}
      className={`v3-wrap ${dragging ? 'is-dragging' : ''} ${interactive ? 'is-interactive' : ''}`}
      style={{ height, '--body': color } as CSSProperties}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      role={interactive ? 'img' : undefined}
      aria-label={words.model}
    >
      <div className="v3-glow" />
      <div className="v3-scaler" style={{ transform: `scale(${scale})` }}>
        <div ref={stageRef} className="v3-stage">
          <div className="v3-shadow" style={{ width: L + 60, height: W + 60, marginLeft: -(L + 60) / 2, marginTop: -(W + 60) / 2, transform: `translateY(${H / 2 + WHEEL_R - 2}px) rotateX(90deg)` }} />

          {/* Cabin */}
          <Cuboid
            l={cabinLen}
            h={H}
            w={W}
            x={-hood / 2}
            faces={{
              right: <CabinSide cabinLen={cabinLen} rearWheelAt={rearOnCabin} frontWheelAt={frontOnCabin} />,
              left: <CabinSide cabinLen={cabinLen} rearWheelAt={rearOnCabin} frontWheelAt={frontOnCabin} mirror />,
              front: (
                <div className="v3-paint">
                  <div className="v3-windshield" />
                </div>
              ),
              back: (
                <div className="v3-paint v3-rear">
                  <div className="v3-rear-glass">{glass}</div>
                  <i className="v3-tail l" />
                  <i className="v3-tail r" />
                  <span className="v3-plate">AP 756</span>
                </div>
              ),
              top: (
                <div className="v3-paint v3-roof">
                  <i className="v3-sunroof" />
                  <i className="v3-sunroof b" />
                </div>
              ),
              bottom: <div className="v3-under" />,
            }}
          />

          {/* Hood / nose */}
          <Cuboid
            l={hood}
            h={hoodH}
            w={W - 2}
            x={L / 2 - hood / 2}
            y={H / 2 - hoodH / 2}
            faces={{
              right: hoodSide(),
              left: hoodSide(true),
              front: (
                <div className="v3-paint v3-nose">
                  <i className="v3-head l" />
                  <i className="v3-head r" />
                  <div className="v3-grille">
                    <span>AP</span>
                  </div>
                </div>
              ),
              back: <div className="v3-paint" />,
              top: <div className="v3-paint v3-bonnet" />,
              bottom: <div className="v3-under" />,
            }}
          />

          <Wheel x={rearWheelX} y={wheelY} />
          <Wheel x={frontWheelX} y={wheelY} />
        </div>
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
