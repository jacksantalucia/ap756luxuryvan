import { useEffect, useRef } from 'react';

/** While `on`, loads again every 30 seconds and at once when the customer comes back to the page. */
export function useRefresh(load: () => void, on: boolean) {
  const latest = useRef(load);
  latest.current = load;
  useEffect(() => {
    if (!on) return;
    const again = () => document.visibilityState === 'visible' && latest.current();
    const timer = setInterval(again, 30000);
    document.addEventListener('visibilitychange', again);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', again);
    };
  }, [on]);
}
