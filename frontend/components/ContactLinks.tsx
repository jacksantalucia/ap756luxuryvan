'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n/client';
import { fill, rich } from '@/lib/i18n/text';
import { IconClock, IconClose, IconCopy, IconExternal, IconFacebook, IconLine, IconNext, IconPhone, IconWechat, IconWhatsapp } from './Icons';
import { useContact } from './SiteContext';

/** "+66 89 448 4888" from a wa.me link. */
function waLabel(url: string | null): string {
  const d = url?.match(/wa\.me\/(\d+)/)?.[1];
  return d ? `+${d.slice(0, 2)} ${d.slice(2, 4)} ${d.slice(4, 7)} ${d.slice(7)}` : 'WhatsApp';
}

export function ContactGrid() {
  const c = useContact();
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copyWechat = async () => {
    if (!c.wechat_id) return;
    try {
      await navigator.clipboard.writeText(c.wechat_id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <div className="contact-grid">
      {c.phones.map((p) => (
        <a key={p.tel} href={`tel:${p.tel}`} className="contact-item c-phone">
          <span className="contact-ico"><IconPhone size={20} /></span>
          <span>
            <b>{p.label}</b>
            <small>{t.contact.callNow}</small>
          </span>
        </a>
      ))}
      {c.line_url && (
        <a href={c.line_url} target="_blank" rel="noopener noreferrer" className="contact-item c-line">
          <span className="contact-ico"><IconLine /></span>
          <span><b>LINE</b><small>{c.line_id}</small></span>
        </a>
      )}
      {c.whatsapp && (
        <a href={c.whatsapp} target="_blank" rel="noopener noreferrer" className="contact-item c-wa">
          <span className="contact-ico"><IconWhatsapp /></span>
          <span><b>WhatsApp</b><small>{waLabel(c.whatsapp)}</small></span>
        </a>
      )}
      {c.facebook && (
        <a href={c.facebook} target="_blank" rel="noopener noreferrer" className="contact-item c-fb">
          <span className="contact-ico"><IconFacebook /></span>
          <span><b>Facebook</b><small>AP756 Luxury Van</small></span>
        </a>
      )}
      {c.wechat_id && (
        <button type="button" onClick={copyWechat} className="contact-item c-wc">
          <span className="contact-ico"><IconWechat /></span>
          <span><b>WeChat</b><small>{copied ? t.contact.copiedId : <>ID: {c.wechat_id} <IconCopy size={12} /></>}</small></span>
        </button>
      )}
    </div>
  );
}

/**
 * Home page contact section: a large call card (the fastest way to book) beside
 * the chat channels as rows in their brand colours, on a soft red glow.
 * With a booking's `code` it is that booking's help section, and LINE and WhatsApp open with the number already typed.
 */
export function ContactPanel({ code }: { code?: string }) {
  const c = useContact();
  const { t: { contact: t } } = useI18n();
  const text = code && encodeURIComponent(fill(t.ask, { code }));
  const line = text && c.line_id ? `https://line.me/R/oaMessage/${encodeURIComponent(c.line_id.startsWith('@') ? c.line_id : `@${c.line_id}`)}/?${text}` : c.line_url;
  const whatsapp = text && c.whatsapp ? `${c.whatsapp.split('?')[0]}?text=${text}` : c.whatsapp;
  const [copied, setCopied] = useState(false);
  const copyWechat = async () => {
    if (!c.wechat_id) return;
    try {
      await navigator.clipboard.writeText(c.wechat_id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  };
  const [main, ...others] = c.phones;
  const chats = [
    line && { key: 'line', cls: 'c-line', href: line, icon: <IconLine />, name: 'LINE', sub: c.line_id ?? t.chatWithUs, act: t.chat },
    whatsapp && { key: 'wa', cls: 'c-wa', href: whatsapp, icon: <IconWhatsapp />, name: 'WhatsApp', sub: waLabel(c.whatsapp), act: t.chat },
    c.facebook && { key: 'fb', cls: 'c-fb', href: c.facebook, icon: <IconFacebook />, name: 'Facebook', sub: 'AP756 Luxury Van', act: t.page },
  ].filter(Boolean) as { key: string; cls: string; href: string; icon: React.ReactNode; name: string; sub: string; act: string }[];

  return (
    <div className="c2">
      <div className="c2-lead">
        <span className="eyebrow"><i /> {t.eyebrow}</span>
        <h2>{rich(code ? t.helpTitle : t.title)}</h2>
        <p className="mut">{code ? rich(fill(t.helpText, { code }), (x) => <b className="c2-code">{x}</b>) : t.text}</p>
        {main && (
          <a href={`tel:${main.tel}`} className="c2-call">
            <span className="c2-call-ico"><IconPhone size={24} /></span>
            <span className="c2-call-txt">
              <small><i className="c2-live" aria-hidden="true" /> {t.callUs}</small>
              <b>{main.label}</b>
            </span>
            <span className="c2-call-go" aria-hidden="true"><IconNext size={18} /></span>
          </a>
        )}
        <div className="c2-sub">
          {others.map((p) => (
            <a key={p.tel} href={`tel:${p.tel}`} className="c2-chip"><IconPhone size={14} /> {p.label}</a>
          ))}
          {c.email && <a href={`mailto:${c.email}`} className="c2-chip">{c.email}</a>}
          <span className="c2-chip muted"><IconClock size={14} /> {t.open}</span>
        </div>
        {!code && (
          <Link href="/booking" className="btn btn-arrow c2-book">
            {t.book} <span className="btn-arrow-ico"><IconNext size={18} /></span>
          </Link>
        )}
      </div>

      <div className="c2-list" role="list">
        {chats.map((it) => (
          <a key={it.key} role="listitem" href={it.href} target="_blank" rel="noopener noreferrer" className={`c2-row ${it.cls}`}>
            <span className="contact-ico">{it.icon}</span>
            <span className="c2-row-txt"><b>{it.name}</b><small>{it.sub}</small></span>
            <span className="c2-act">{it.act} <IconExternal size={13} /></span>
          </a>
        ))}
        {c.wechat_id && (
          <button type="button" role="listitem" onClick={copyWechat} className="c2-row c-wc">
            <span className="contact-ico"><IconWechat /></span>
            <span className="c2-row-txt"><b>WeChat</b><small>ID: {c.wechat_id}</small></span>
            <span className="c2-act" aria-live="polite">{copied ? t.copied : <>{t.copyId} <IconCopy size={13} /></>}</span>
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Phones only: true while the floating button would sit on top of a button or link in the page,
 * so it can step aside instead of taking the tap. Large links (whole cards) do not count.
 */
function useCovering(fab: React.RefObject<HTMLButtonElement>) {
  const [covering, setCovering] = useState(false);
  useEffect(() => {
    const phone = matchMedia('(max-width: 959px)');
    let raf = 0;
    const check = () => {
      raf = 0;
      const b = fab.current?.getBoundingClientRect();
      if (!b) return;
      const gap = 6;
      setCovering(phone.matches && Array.from(document.querySelectorAll('main a, main button')).some((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height < 90 && r.right > b.left - gap && r.left < b.right + gap && r.bottom > b.top - gap && r.top < b.bottom + gap;
      }));
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(check); };
    queue();
    // The page's height changes as photos and prices load, which moves the buttons without a scroll.
    const ro = new ResizeObserver(queue);
    ro.observe(document.body);
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); removeEventListener('scroll', queue); removeEventListener('resize', queue); };
  }, [fab]);
  return covering;
}

/** Floating action button that fans out all contact channels. */
export function ContactFab() {
  const c = useContact();
  const { t: { contact: t } } = useI18n();
  const [open, setOpen] = useState(false);
  const main = useRef<HTMLButtonElement>(null);
  const aside = useCovering(main) && !open;
  const items = [
    { href: `tel:${c.phones[0]?.tel}`, cls: 'c-phone', icon: <IconPhone size={20} />, label: c.phones[0]?.label ?? t.call },
    c.line_url && { href: c.line_url, cls: 'c-line', icon: <IconLine />, label: 'LINE' },
    c.whatsapp && { href: c.whatsapp, cls: 'c-wa', icon: <IconWhatsapp />, label: 'WhatsApp' },
    c.facebook && { href: c.facebook, cls: 'c-fb', icon: <IconFacebook />, label: 'Facebook' },
    c.wechat_id && { href: '/#contact', cls: 'c-wc', icon: <IconWechat />, label: 'WeChat' },
  ].filter(Boolean) as { href: string; cls: string; icon: React.ReactNode; label: string }[];
  return (
    <div className={`fab ${open ? 'is-open' : ''} ${aside ? 'aside' : ''}`}>
      <div className="fab-items" aria-hidden={!open}>
        {items.map((it, i) => (
          <a
            key={it.label}
            href={it.href}
            className={`fab-item ${it.cls}`}
            style={{ transitionDelay: open ? `${i * 35}ms` : '0ms' }}
            tabIndex={open ? 0 : -1}
            target={it.href.startsWith('http') ? '_blank' : undefined}
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
          >
            <span className="fab-label">{it.label}</span>
            <span className="fab-ico">{it.icon}</span>
          </a>
        ))}
      </div>
      <button ref={main} type="button" className="fab-main" aria-expanded={open} aria-label={t.channels} onClick={() => setOpen((o) => !o)}>
        {open ? <IconClose size={24} /> : <IconPhone size={24} />}
      </button>
    </div>
  );
}
