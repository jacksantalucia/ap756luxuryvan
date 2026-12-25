'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useI18n } from '@/lib/i18n/client';
import { IconCalendar, IconChat, IconHome, IconTicket, IconVan } from './Icons';

export function TabBar() {
  const path = usePathname();
  const { t: { nav } } = useI18n();
  const tabs = [
    { href: '/', label: nav.home, icon: <IconHome size={22} />, on: path === '/' },
    { href: '/#fleet', label: nav.fleet, icon: <IconVan size={22} />, on: path.startsWith('/vehicles') },
    { href: '/booking', label: nav.bookTab, icon: <IconCalendar size={22} />, on: path === '/booking' },
    { href: '/my-booking', label: nav.mine, icon: <IconTicket size={22} />, on: path === '/my-booking' || path.startsWith('/booking/') || path.startsWith('/payment') },
    { href: '/#contact', label: nav.contact, icon: <IconChat size={22} />, on: false },
  ];
  return (
    <nav className="tabbar" aria-label={nav.bottom}>
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} className={t.on ? 'on' : ''}>
          {t.icon}
          <span>{t.label}</span>
        </Link>
      ))}
    </nav>
  );
}
