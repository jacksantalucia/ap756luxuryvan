'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n/client';
import { site } from '@/lib/site';
import LangSwitch from './LangSwitch';

const LINKS = ['services', 'routes', 'fleet', 'contact'] as const;

/**
 * Site navbar: clear at the top of the page, a slim dark bar once the page scrolls.
 * A tail-light streak marks the section being read and slides to whichever link is pointed at.
 */
export default function Header() {
  const path = usePathname();
  const { lang, t } = useI18n();
  const menu = useRef<HTMLElement>(null);
  const [active, setActive] = useState('');
  const [over, setOver] = useState('');
  const [solid, setSolid] = useState(false);

  useEffect(() => {
    setActive(path.startsWith('/vehicles') ? 'fleet' : '');
    const onScroll = () => setSolid(scrollY > 24);
    onScroll();
    addEventListener('scroll', onScroll, { passive: true });
    // The section crossing the middle of the screen is the one being read.
    const io = new IntersectionObserver(
      (list) => list.forEach((e) => setActive((a) => (e.isIntersecting ? e.target.id : a === e.target.id ? '' : a))),
      { rootMargin: '-45% 0px -54% 0px' },
    );
    LINKS.forEach((id) => { const el = document.getElementById(id); if (el) io.observe(el); });
    return () => { removeEventListener('scroll', onScroll); io.disconnect(); };
  }, [path]);

  // Move the streak under the link; it keeps its last place while fading out.
  const mark = over || active;
  useEffect(() => {
    const nav = menu.current;
    const place = () => {
      const a = mark && nav?.querySelector<HTMLElement>(`[data-id="${mark}"]`);
      if (!nav || !a) return;
      nav.style.setProperty('--x', `${a.offsetLeft}px`);
      nav.style.setProperty('--w', `${a.offsetWidth}px`);
    };
    place();
    addEventListener('resize', place);
    return () => removeEventListener('resize', place);
  }, [mark, lang]);

  return (
    <header className={`hn-nav ${solid ? 'solid' : ''}`}>
      <div className="container hn-nav-in">
        <Link href="/" className="hn-logo" aria-label={site.name}>
          <b>AP756</b>
          <span>LUXURY VAN</span>
        </Link>
        <nav ref={menu} className={`hn-menu ${mark ? 'lit' : ''}`} aria-label={t.nav.main} onPointerLeave={() => setOver('')}>
          {LINKS.map((id) => (
            <Link
              key={id}
              href={`/#${id}`}
              data-id={id}
              aria-current={active === id ? 'true' : undefined}
              onPointerEnter={() => setOver(id)}
              onFocus={() => setOver(id)}
              onBlur={() => setOver('')}
            >
              {t.nav[id]}
            </Link>
          ))}
        </nav>
        <div className="hn-nav-book">
          <LangSwitch />
          <Link href="/my-booking" className="hn-nav-mine" aria-current={path === '/my-booking' ? 'page' : undefined}>{t.nav.mine}</Link>
          <Link href="/booking" className="btn btn-sm">{t.nav.book}</Link>
        </div>
      </div>
    </header>
  );
}
