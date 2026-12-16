'use client';

import { useEffect } from 'react';

/**
 * Motion for the services section (Services.tsx; styles: sv- in app/(site)/home.css):
 * - the cards and the standards panel fade up as they scroll in, and the price rolls up;
 * - the scenes animate only while the section is on screen (.live), the SVG route as well;
 * - with a mouse, a red light follows the pointer along card edges and the panel hairlines.
 * With reduced motion everything is shown at once and stands still.
 */
export default function ServiceMotion() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.sv');
    if (!root) return;
    const groups = [...root.querySelectorAll<HTMLElement>('.sv-rv')];
    const maps = [...root.querySelectorAll<SVGSVGElement>('svg.sv-map')];

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      groups.forEach((g) => g.classList.add('in'));
      maps.forEach((m) => {
        m.pauseAnimations();
        m.setCurrentTime(3);
      });
      return;
    }

    root.classList.add('sv-js');
    const reveal = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          e.target.classList.add('in');
          reveal.unobserve(e.target);
        }),
      { threshold: 0.15 },
    );
    groups.forEach((g) => reveal.observe(g));

    const live = new IntersectionObserver(([e]) => {
      root.classList.toggle('live', e.isIntersecting);
      maps.forEach((m) => (e.isIntersecting ? m.unpauseAnimations() : m.pauseAnimations()));
    });
    live.observe(root);

    const lit = matchMedia('(hover: hover) and (pointer: fine)').matches ? [...root.querySelectorAll<HTMLElement>('.sv-card, .sv-std')] : [];
    const move = (e: PointerEvent) => {
      const el = e.currentTarget as HTMLElement;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    };
    lit.forEach((el) => el.addEventListener('pointermove', move));

    return () => {
      reveal.disconnect();
      live.disconnect();
      lit.forEach((el) => el.removeEventListener('pointermove', move));
      root.classList.remove('sv-js', 'live');
      groups.forEach((g) => g.classList.remove('in'));
    };
  }, []);
  return null;
}
