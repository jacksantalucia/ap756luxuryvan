'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { IconCalendar, IconChat, IconHome, IconTicket, IconVan } from './Icons';

export function TabBar() {
  const path = usePathname();
  const tabs = [
    { href: '/', label: 'หน้าแรก', icon: <IconHome size={22} />, on: path === '/' },
    { href: '/#fleet', label: 'รถของเรา', icon: <IconVan size={22} />, on: path.startsWith('/vehicles') },
    { href: '/booking', label: 'จองรถ', icon: <IconCalendar size={22} />, on: path === '/booking' },
    { href: '/my-booking', label: 'การจองของฉัน', icon: <IconTicket size={22} />, on: path === '/my-booking' || path.startsWith('/booking/') || path.startsWith('/payment') },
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
