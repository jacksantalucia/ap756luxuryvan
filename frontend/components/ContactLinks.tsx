'use client';

import { useState } from 'react';
import { IconClose, IconCopy, IconFacebook, IconLine, IconPhone, IconWechat, IconWhatsapp } from './Icons';
import { useContact } from './SiteContext';

/** "+66 89 448 4888" from a wa.me link. */
function waLabel(url: string | null): string {
  const d = url?.match(/wa\.me\/(\d+)/)?.[1];
  return d ? `+${d.slice(0, 2)} ${d.slice(2, 4)} ${d.slice(4, 7)} ${d.slice(7)}` : 'WhatsApp';
}

export function ContactGrid() {
  const c = useContact();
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
            <small>โทรเลย 24 ชม.</small>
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
          <span><b>WeChat</b><small>{copied ? 'คัดลอก ID แล้ว ✓' : <>ID: {c.wechat_id} <IconCopy size={12} /></>}</small></span>
        </button>
      )}
    </div>
  );
}

/** Floating action button that fans out all contact channels. */
export function ContactFab() {
  const c = useContact();
  const [open, setOpen] = useState(false);
  const items = [
    { href: `tel:${c.phones[0]?.tel}`, cls: 'c-phone', icon: <IconPhone size={20} />, label: c.phones[0]?.label ?? 'โทร' },
    c.line_url && { href: c.line_url, cls: 'c-line', icon: <IconLine />, label: 'LINE' },
    c.whatsapp && { href: c.whatsapp, cls: 'c-wa', icon: <IconWhatsapp />, label: 'WhatsApp' },
    c.facebook && { href: c.facebook, cls: 'c-fb', icon: <IconFacebook />, label: 'Facebook' },
    c.wechat_id && { href: '/#contact', cls: 'c-wc', icon: <IconWechat />, label: 'WeChat' },
  ].filter(Boolean) as { href: string; cls: string; icon: React.ReactNode; label: string }[];
  return (
    <div className={`fab ${open ? 'is-open' : ''}`}>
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
      <button type="button" className="fab-main" aria-expanded={open} aria-label="ช่องทางติดต่อ" onClick={() => setOpen((o) => !o)}>
        {open ? <IconClose size={24} /> : <IconPhone size={24} />}
      </button>
    </div>
  );
}
