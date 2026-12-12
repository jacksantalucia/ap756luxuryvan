'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { site } from '@/lib/site';

const LINKS = [
  { id: 'services', label: 'บริการ' },
  { id: 'routes', label: 'เส้นทางและราคา' },
  { id: 'fleet', label: 'รถของเรา' },
  { id: 'contact', label: 'ติดต่อ' },
];

/**
 * Site navbar: clear at the top of the page, a slim dark bar once the page scrolls.
 * A tail-light streak marks the section being read and slides to whichever link is pointed at.
 */
export default function Header() {
  const path = usePathname();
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
    LINKS.forEach((l) => { const el = document.getElementById(l.id); if (el) io.observe(el); });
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
  }, [mark]);

  return (
    <header className={`hn-nav ${solid ? 'solid' : ''}`}>
      <div className="container hn-nav-in">
        <Link href="/" className="hn-logo" aria-label={site.name}>
          <b>AP756</b>
          <span>LUXURY VAN</span>
        </Link>
        <nav ref={menu} className={`hn-menu ${mark ? 'lit' : ''}`} aria-label="เมนูหลัก" onPointerLeave={() => setOver('')}>
          {LINKS.map((l) => (
            <Link
              key={l.id}
              href={`/#${l.id}`}
              data-id={l.id}
              aria-current={active === l.id ? 'true' : undefined}
              onPointerEnter={() => setOver(l.id)}
              onFocus={() => setOver(l.id)}
              onBlur={() => setOver('')}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="hn-nav-book">
          <Link href="/my-booking" className="hn-nav-mine" aria-current={path === '/my-booking' ? 'page' : undefined}>การจองของฉัน</Link>
          <Link href="/booking" className="btn btn-sm">จองรถตู้</Link>
        </div>
      </div>
    </header>
  );
}
