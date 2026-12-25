'use client';

import { useState } from 'react';
import { Field } from '@/components/admin/ui';
import { phrase, type Translations } from '@/lib/i18n/content';

const LANGS = [{ key: 'en', label: 'English' }, { key: 'zh', label: '中文 (จีนตัวย่อ)' }] as const;
type Key = (typeof LANGS)[number]['key'];
type Texts = Record<string, string | string[] | null | undefined>;

export interface TranslationField {
  key: string;
  label: string;
  /** The Thai text it belongs to; a list for texts of one line per entry. */
  thai: string | string[] | null;
  area?: boolean;
  example?: Record<Key, string>;
}

const lines = (v: string | string[] | null | undefined) => (Array.isArray(v) ? v : (v ?? '').split('\n')).map((x) => x.trim()).filter(Boolean);
const isThai = (s: string) => /[ก-ฺเ-๛]/.test(s); // not the ฿ sign, which sits between them

/** What to save: trimmed, without the empty ones; null when nothing is left. */
export function cleanTranslations<T extends object>(t: Translations<T> | undefined): Translations<T> {
  const out: Record<string, Texts> = {};
  for (const { key } of LANGS) {
    const texts = Object.entries((t?.[key] ?? {}) as Texts)
      .map(([k, v]) => [k, Array.isArray(v) ? lines(v) : v?.trim()] as const)
      .filter(([, v]) => v && v.length);
    if (texts.length) out[key] = Object.fromEntries(texts);
  }
  return Object.keys(out).length ? (out as Translations<T>) : null;
}

/** `translations` for the request, only when there is something to save or to clear. */
export function translationsToSave<T extends object>(now: Translations<T> | undefined, before: Translations<T> | undefined): { translations?: Translations<T> } {
  const translations = cleanTranslations(now);
  return translations || before ? { translations } : {};
}

/** English and Chinese of the texts above it. An empty box shows what visitors get now: the built-in translation, else the Thai. */
export function TranslationFields<T extends object>({ fields, value, onChange, error }: {
  fields: TranslationField[];
  value: Translations<T> | undefined;
  onChange: (v: Translations<T>) => void;
  error?: (path: string) => string | undefined;
}) {
  const texts = (lang: Key) => (value?.[lang] ?? {}) as Texts;
  const [open] = useState(() => cleanTranslations(value) !== null);
  const used = fields.filter((f) => lines(f.thai).length);

  const missing = LANGS.flatMap(({ key }) => used.filter((f) => !lines(texts(key)[f.key]).length && lines(f.thai).some((x) => isThai(x) && !phrase(x, key)))).length;
  const set = (lang: Key, k: string, v: string | string[]) => onChange({ ...value, [lang]: { ...texts(lang), [k]: v } } as Translations<T>);

  return (
    <details className="tr-box" open={open}>
      <summary>
        คำแปล English / 中文
        <span className={missing ? 'todo' : 'mut'}>{missing ? `ยังไม่มีคำแปล ${missing} ช่อง` : 'ครบแล้ว'}</span>
      </summary>
      <p className="xs mut">ช่องที่เว้นว่างจะใช้คำแปลที่มีในระบบ (ตัวอักษรจาง) ถ้าไม่มี ลูกค้าจะเห็นภาษาไทย · เมื่อแก้ข้อความไทย ให้ตรวจคำแปลที่กรอกไว้ด้วย</p>
      <div className="grid2">
        {used.flatMap((f) => LANGS.map(({ key, label }) => {
          const thai = lines(f.thai);
          const list = Array.isArray(f.thai);
          const typed = texts(key)[f.key];
          const text = Array.isArray(typed) ? typed.join('\n') : typed ?? '';
          const wrongCount = list && lines(typed).length > 0 && lines(typed).length !== thai.length;
          const none = !text && thai.some((x) => isThai(x) && !phrase(x, key));
          const props = {
            className: 'inp',
            lang: key === 'zh' ? 'zh-Hans' : 'en',
            value: text,
            placeholder: thai.map((x) => phrase(x, key) ?? x).join('\n'),
            'aria-label': `${f.label} ${label}`,
            onChange: (e: { target: { value: string } }) => set(key, f.key, list ? e.target.value.split('\n') : e.target.value),
          };
          return (
            <Field
              key={f.key + key}
              label={`${f.label} · ${label}`}
              error={error?.(`${key}.${f.key}`) ?? (wrongCount ? `ต้องมี ${thai.length} บรรทัดเท่ากับภาษาไทย ไม่อย่างนั้นเว็บจะไม่ใช้คำแปลนี้` : undefined)}
              hint={none ? <>{'ยังไม่มีคำแปล ตอนนี้แสดงภาษาไทย'}{f.example && ` · เช่น “${f.example[key]}”`}</> : f.example ? `เช่น “${f.example[key]}”` : list ? 'บรรทัดละ 1 รายการ เรียงเหมือนภาษาไทย' : undefined}
            >
              {f.area || list ? <textarea {...props} rows={list ? Math.min(6, Math.max(3, thai.length)) : 3} /> : <input {...props} />}
            </Field>
          );
        }))}
      </div>
    </details>
  );
}
