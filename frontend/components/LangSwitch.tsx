'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { useI18n } from '@/lib/i18n/client';
import { LANG_COOKIE, LANG_INFO, LANGS, type Lang } from '@/lib/i18n/config';

/**
 * Language choice in the navbar. The page stays where it is: the server sends it again in the other language and the
 * browser keeps what was typed and how far the visitor has scrolled.
 */
export default function LangSwitch() {
  const { lang, t } = useI18n();
  const router = useRouter();
  const [picked, setPicked] = useState<Lang>(lang);
  const [busy, start] = useTransition();
  const on = busy ? picked : lang;

  const pick = (l: Lang) => {
    document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
    setPicked(l);
    start(() => router.refresh());
  };

  return (
    <div className="lang" role="group" aria-label={t.common.language}>
      {LANGS.map((l) => (
        <button key={l} type="button" lang={LANG_INFO[l].html} aria-pressed={l === on} aria-label={LANG_INFO[l].name} title={LANG_INFO[l].name} onClick={() => l !== on && pick(l)}>
          <span>{LANG_INFO[l].label}</span>
        </button>
      ))}
    </div>
  );
}
