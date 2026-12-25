'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useI18n } from '@/lib/i18n/client';
import { IconBack } from './Icons';

/**
 * Number of pages visited inside the app since it loaded. Lives in module scope,
 * so it survives client-side navigation and resets on a full page load.
 */
let visited = 0;
let lastPath: string | null = null;

/** Mounted once in the root layout: counts in-app page changes. */
export function NavTracker() {
  const pathname = usePathname();
  useEffect(() => {
    // Compare paths so React's double-run of effects in dev doesn't count twice.
    if (pathname !== lastPath) {
      lastPath = pathname;
      visited += 1;
    }
  }, [pathname]);
  return null;
}

/**
 * Goes back to the previous page when the visitor came from inside the site;
 * otherwise (opened from a shared link, a new tab or a reload) goes to `fallback`,
 * so the button never does nothing or leaves the site.
 */
export default function BackButton({ fallback = '/', onBack }: { fallback?: string; onBack?: () => boolean }) {
  const router = useRouter();
  const { t } = useI18n();

  const goBack = () => {
    if (onBack?.()) return; // handled in-page (e.g. previous form step)
    if (visited > 1) router.back();
    else router.push(fallback);
  };

  return (
    <button type="button" className="ib" onClick={goBack} aria-label={t.common.back}>
      <IconBack size={22} />
    </button>
  );
}
