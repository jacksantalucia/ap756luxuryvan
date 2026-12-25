import { cookies } from 'next/headers';
import { cache } from 'react';
import { LANG_COOKIE, toLang, type Lang } from './config';
import { en } from './en';
import { th, type Dict } from './th';
import { zh } from './zh';

const TEXTS: Record<Lang, Dict> = { th, en, zh };

/** The visitor's language and its texts. Server components only; client components use useI18n(). */
export const getI18n = cache((): { lang: Lang; t: Dict } => {
  const lang = toLang(cookies().get(LANG_COOKIE)?.value);
  return { lang, t: TEXTS[lang] };
});

/** What the browser gets: one language, without the texts only the server uses. */
export function clientText({ meta, home, services, vehicle, ...rest }: Dict) {
  return rest;
}
export type ClientText = ReturnType<typeof clientText>;
