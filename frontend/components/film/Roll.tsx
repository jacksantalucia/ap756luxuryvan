'use client';

import { useEffect, useRef, useState } from 'react';

/** A number that rolls from its old value to the new one. on: false keeps it at zero until its scene arrives. */
export default function Roll({ value, on = true, prefix = '' }: { value: number; on?: boolean; prefix?: string }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  const goal = on ? value : 0;

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { from.current = goal; setShown(goal); return; }
    const a = from.current;
    if (a === goal) return;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / 800));
      const v = a + (goal - a) * (1 - (1 - k) ** 4);
      from.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = goal;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [goal]);

  const text = (n: number) => prefix + Math.round(n).toLocaleString('th-TH');
  return (
    <span className="fm-num">
      <span aria-hidden="true">{text(shown)}</span>
      <span className="fm-sr">{text(value)}</span>
    </span>
  );
}
