'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * [ref, seen, waiting]. `seen` turns true once the element has come up into the screen, at once with reduced motion.
 * `waiting` is true from when the script runs until then: hide things on it, so they show without the script too.
 */
export function useSeen<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [state, setState] = useState<'idle' | 'wait' | 'in'>('idle');
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setState('in');
    setState('wait');
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      setState('in');
      io.disconnect();
    }, { rootMargin: '0px 0px -25% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, state === 'in', state === 'wait'] as const;
}
