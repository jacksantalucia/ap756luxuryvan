/** Languages of the customer site. Thai comes first and is what a new visitor sees; the browser's own language is never used. */
export const LANGS = ['th', 'en', 'zh'] as const;
export type Lang = (typeof LANGS)[number];

/** Remembers the language the visitor picked. */
export const LANG_COOKIE = 'ap756_lang';

export const LANG_INFO: Record<Lang, { html: string; locale: string; og: string; label: string; name: string }> = {
  th: { html: 'th', locale: 'th-TH', og: 'th_TH', label: 'ไทย', name: 'ภาษาไทย' },
  // British English: day before month and a 24-hour clock, as in the Thai version.
  en: { html: 'en', locale: 'en-GB', og: 'en_GB', label: 'EN', name: 'English' },
  zh: { html: 'zh-Hans', locale: 'zh-CN', og: 'zh_CN', label: '中文', name: '简体中文' },
};

export const toLang = (v: string | null | undefined): Lang => LANGS.find((l) => l === v) ?? 'th';

/** Browser only: the language of the page that is open, for code outside React such as lib/api.ts. */
export function pageLang(): Lang {
  if (typeof document === 'undefined') return 'th';
  return LANGS.find((l) => LANG_INFO[l].html === document.documentElement.lang) ?? 'th';
}
