'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { site } from '@/lib/site';
import { IconCalendar, IconChat, IconHome, IconPhone, IconVan } from './Icons';
import { useContact } from './SiteContext';

export function Logo() {
  return (
    <Link href="/" className="logo" aria-label={site.name}>
      <span className="logo-mark">
        <span>AP</span>
      </span>
      <span className="logo-text">
        <b>AP756</b>
        <small>LUXURY VAN</small>
      </span>
    </Link>
  );
}

export function Header() {
  const phone = useContact().phones[0] ?? site.phones[0];
  return (
    <header className="topbar">
      <div className="container topbar-in">
        <Logo />
        <nav className="topnav" aria-label="เมนูหลัก">
          <Link href="/#services">บริการ</Link>
          <Link href="/#fleet">รถของเรา</Link>
          <Link href="/#why">ทำไมต้องเรา</Link>
          <Link href="/#contact">ติดต่อ</Link>
        </nav>
        <div className="topbar-actions">
          <a href={`tel:${phone.tel}`} className="ib" aria-label={`โทร ${phone.label}`}>
            <IconPhone size={18} />
          </a>
          <Link href="/booking" className="btn btn-sm hide-mobile">จองรถตู้</Link>
        </div>
      </div>
    </header>
  );
}

export function TabBar() {
  const path = usePathname();
  const tabs = [
    { href: '/', label: 'หน้าแรก', icon: <IconHome size={22} />, on: path === '/' },
    { href: '/#fleet', label: 'รถของเรา', icon: <IconVan size={22} />, on: path.startsWith('/vehicles') },
    { href: '/booking', label: 'จองรถ', icon: <IconCalendar size={22} />, on: path.startsWith('/booking') || path.startsWith('/payment') },
    { href: '/#contact', label: 'ติดต่อ', icon: <IconChat size={22} />, on: false },
  ];
  return (
    <nav className="tabbar" aria-label="เมนูด้านล่าง">
      {tabs.map((t) => (
        <Link key={t.label} href={t.href} className={t.on ? 'on' : ''}>
          {t.icon}
          <span>{t.label}</span>
        </Link>
      ))}
    </nav>
  );
}
