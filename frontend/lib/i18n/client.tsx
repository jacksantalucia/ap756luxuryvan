'use client';

import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { ApiError } from '../api';
import { LANG_COOKIE, toLang, type Lang } from './config';
import type { ClientText } from './server';
import { dt, fill, hhmm } from './text';
import { VIEWER_TH } from './viewer';

interface I18n {
  lang: Lang;
  t: ClientText;
  /** Clock time in Thailand as the language writes it. */
  time: (at: string | Date) => string;
  /** Date in Thailand. */
  date: (at: string | Date, o: Intl.DateTimeFormatOptions) => string;
  /** What to tell the customer about a failed call: the API's own words, else the given text or a general one. */
  problem: (e: unknown, otherwise?: string) => string;
}

const Ctx = createContext<I18n | null>(null);

const cookieLang = () => toLang(document.cookie.match(new RegExp(`(?:^|; )${LANG_COOKIE}=([^;]*)`))?.[1]);

/** Gives client components the texts of the page's language. The server picked it (lib/i18n/server.ts). */
export function I18nProvider({ lang, t, children }: { lang: Lang; t: ClientText; children: ReactNode }) {
  const router = useRouter();

  // The language was changed in another tab, or the browser brought back a page from before the change.
  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible' && cookieLang() !== lang) router.refresh(); };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    return () => { document.removeEventListener('visibilitychange', check); window.removeEventListener('pageshow', check); };
  }, [lang, router]);

  const value = useMemo<I18n>(() => ({
    lang,
    t,
    time: (at) => fill(t.common.time, { t: hhmm(lang, at) }),
    date: (at, o) => dt(lang, at, o),
    problem: (e, otherwise) => (e instanceof ApiError && e.message) || otherwise || t.common.error,
  }), [lang, t]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error('useI18n needs the I18nProvider of app/(site)/layout.tsx');
  return v;
}

/** For the 360° viewer, which the Driver Portal shows too, without the provider: Thai there. */
export const useViewerText = () => useContext(Ctx)?.t.viewer ?? VIEWER_TH;
