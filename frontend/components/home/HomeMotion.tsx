'use client';

// Homepage scroll motion, layered onto the server-rendered sections (styles: .hm-* in globals.css):
// cards fade up as they enter, hero stats count up, and a van drives along the "3 steps" line.
import { useEffect } from 'react';

const IMG = '/vehicles/toyota-alphard-40/';
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t: number) => 1 - Math.pow(1 - t, 3);

export default function HomeMotion() {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const groups = ['#services .grid-3 > *', '#fleet .grid-fleet > *', '#why .why-item', '.steps li', '.paybar'];
    const els = groups.flatMap((g) => [...document.querySelectorAll<HTMLElement>(g)]);
    els.forEach((el) => {
      el.classList.add('hm-reveal');
      const sib = el.parentElement ? [...el.parentElement.children].indexOf(el) : 0;
      el.style.transitionDelay = `${sib * 110}ms`;
    });
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && e.target.classList.add('in')), { threshold: 0.2 });
    els.forEach((el) => io.observe(el));

    // Hero stats count up.
    document.querySelectorAll<HTMLElement>('.hero-stats b').forEach((b) => {
      const m = b.textContent!.match(/^([\d.]+)(.*)$/);
      if (!m) return;
      const n = parseFloat(m[1]), dec = m[1].includes('.') ? 1 : 0, t0 = performance.now();
      const step = (t: number) => { const k = ease(clamp((t - t0) / 1400)); b.textContent = (n * k).toFixed(dec) + m[2]; if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });

    // A van drives along the "3 steps" line as you scroll.
    const steps = document.querySelector<HTMLElement>('.steps');
    let track: HTMLDivElement | null = null;
    let onScroll = () => {};
    if (steps) {
      steps.classList.add('hm-steps');
      track = document.createElement('div');
      track.className = 'hm-track';
      // Seen from the front coming down the phone's line, from the side along the wide one; the browser swaps them as the width changes.
      track.innerHTML = `<i></i><picture><source media="(min-width: 600px)" srcset="${IMG}side.png" /><img src="${IMG}front.png" alt="" /></picture>`;
      steps.prepend(track);
      onScroll = () => {
        const r = steps.getBoundingClientRect();
        const k = clamp((innerHeight * 0.85 - r.top) / (innerHeight * 0.5));
        track!.style.setProperty('--k', String(k));
        steps.querySelectorAll('li').forEach((li, i, all) => li.classList.toggle('done', k >= (i + 0.5) / all.length));
      };
      onScroll();
      addEventListener('scroll', onScroll, { passive: true });
    }
    return () => {
      io.disconnect();
      removeEventListener('scroll', onScroll);
      track?.remove();
      steps?.classList.remove('hm-steps');
      els.forEach((el) => el.classList.remove('hm-reveal', 'in'));
    };
  }, []);
  return null;
}
