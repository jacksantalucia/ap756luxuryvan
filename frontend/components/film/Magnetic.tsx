'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/** Pulls its button gently towards a nearby mouse pointer. Touch and reduced motion: a plain button. */
export default function Magnetic({ children, reach = 90 }: { children: ReactNode; reach?: number }) {
  const el = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const node = el.current!;
    let raf = 0;
    const now = { x: 0, y: 0 };
    const goal = { x: 0, y: 0 };
    const step = () => {
      raf = 0;
      now.x += (goal.x - now.x) * 0.16;
      now.y += (goal.y - now.y) * 0.16;
      const done = Math.abs(goal.x - now.x) + Math.abs(goal.y - now.y) < 0.05;
      if (done) { now.x = goal.x; now.y = goal.y; }
      node.style.transform = now.x || now.y ? `translate(${now.x.toFixed(2)}px, ${now.y.toFixed(2)}px)` : '';
      if (!done) raf = requestAnimationFrame(step);
    };
    const move = (e: PointerEvent) => {
      const r = node.getBoundingClientRect();
      const dx = e.clientX - (r.left - now.x + r.width / 2);
      const dy = e.clientY - (r.top - now.y + r.height / 2);
      // Distance to the button's edge, not its middle: wide buttons pull along their whole length.
      const d = Math.hypot(Math.max(0, Math.abs(dx) - r.width / 2), Math.max(0, Math.abs(dy) - r.height / 2));
      const pull = d < reach ? 1 - d / reach : 0;
      goal.x = Math.max(-22, Math.min(22, dx * 0.32)) * pull;
      goal.y = Math.max(-16, Math.min(16, dy * 0.4)) * pull;
      if (!raf && (goal.x !== now.x || goal.y !== now.y)) raf = requestAnimationFrame(step);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      window.removeEventListener('pointermove', move);
      cancelAnimationFrame(raf);
    };
  }, [reach]);

  return <span className="fm-magnet" ref={el}>{children}</span>;
}
