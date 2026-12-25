'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '@/lib/i18n/client';
import { fill } from '@/lib/i18n/text';

/**
 * The service cards. On phones they sit in a row you swipe through (snapping card by card,
 * the next one peeking in) with a bar per card underneath; from 768px they are a plain grid.
 */
export default function ServiceRail({ labels, children }: { labels: string[]; children: ReactNode }) {
  const { t } = useI18n();
  const rail = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState(0);

  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    // The card whose left edge is nearest the start of the row is the one being read.
    const onScroll = () => {
      const pad = parseFloat(getComputedStyle(el).paddingLeft) || 0;
      let best = 0;
      let bestD = Infinity;
      [...el.children].forEach((item, i) => {
        const d = Math.abs((item as HTMLElement).offsetLeft - pad - el.scrollLeft);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      setAt(best);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  const go = (i: number) => {
    const el = rail.current;
    const item = el?.children[i] as HTMLElement | undefined;
    if (!el || !item) return;
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 0;
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: item.offsetLeft - pad, behavior: smooth ? 'smooth' : 'auto' });
  };

  return (
    <>
      <ul ref={rail} className="sv-rail sv-rv">
        {children}
      </ul>
      <div className="sv-dots">
        {labels.map((label, i) => (
          <button key={label} type="button" aria-label={fill(t.nav.show, { name: label })} aria-current={i === at} onClick={() => go(i)} />
        ))}
      </div>
    </>
  );
}
