'use client';

// Scroll-in reveal for the redesigned sections, on the same .hm-reveal/.in classes as HomeMotion
// (which still handles the fleet cards, the 3-step van and the hero stats). With reduced motion
// everything is shown at once, so the bento price shows its final value.
import { useEffect } from 'react';

export default function HnMotion() {
  useEffect(() => {
    const els = [...document.querySelectorAll<HTMLElement>('.hn-bento > *, .hn-map-stage, .hn-map-side')];
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      els.forEach((el) => el.classList.add('in'));
      return;
    }
    els.forEach((el) => {
      el.classList.add('hm-reveal');
      const i = el.parentElement ? [...el.parentElement.children].indexOf(el) : 0;
      el.style.transitionDelay = `${Math.min(i, 6) * 80}ms`;
    });
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && e.target.classList.add('in')), { threshold: 0.15 });
    els.forEach((el) => io.observe(el));
    return () => {
      io.disconnect();
      els.forEach((el) => el.classList.remove('hm-reveal', 'in'));
    };
  }, []);
  return null;
}
