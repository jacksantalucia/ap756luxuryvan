import { Fragment, type ReactNode } from 'react';
import { LANG_INFO, type Lang } from './config';

/** Puts values into "{name}". "one|many" picks a form by {n} (English only: Thai and Chinese have no plural). */
export function fill(s: string, vars: Record<string, string | number> = {}): string {
  const [one, many] = s.split('|');
  const text = many !== undefined && Number(vars.n) !== 1 ? many : one;
  return text.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all));
}

/** Text with <b>…</b> and line breaks as React nodes. */
export function rich(s: string, bold: (text: string) => ReactNode = (x) => <b>{x}</b>): ReactNode {
  return s.split(/(<b>.*?<\/b>|\n)/).map((part, i) => {
    const b = part.match(/^<b>(.*)<\/b>$/);
    return <Fragment key={i}>{part === '\n' ? <br /> : b ? bold(b[1]) : part}</Fragment>;
  });
}

/** A headline with "VIP" set in its own lettering, wherever the language puts it. */
export function withVip(s: string, className: string): ReactNode {
  return s.split(/(VIP|\n)/).map((part, i) => <Fragment key={i}>{part === '\n' ? <br /> : part === 'VIP' ? <span className={className}>VIP</span> : part}</Fragment>);
}

/** Date and time in the language, always on the clock in Thailand. */
export const dt = (lang: Lang, at: string | Date, o: Intl.DateTimeFormatOptions): string =>
  new Date(at).toLocaleString(LANG_INFO[lang].locale, { timeZone: 'Asia/Bangkok', ...o });

export const hhmm = (lang: Lang, at: string | Date): string => dt(lang, at, { hour: '2-digit', minute: '2-digit' });
