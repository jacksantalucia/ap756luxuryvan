'use client';

import { ADMIN_BASE, ap } from '@/lib/admin/paths';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '@/lib/admin/api';
import { AuthProvider, useAuth } from './auth';
import { ICal, ICms, IDash, IGrid, IHistory, IKey, ILogout, IMenu, IMoney, IOrders, IServer, IUsers, IWheel, IShield, IExternal, IChat, ISliders, ITicket, IHandshake, IPercent } from './icons';
import { Loading, ToastProvider } from './ui';

interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
  perm: string[];
  badge?: 'review' | 'unread' | 'tickets' | 'agents' | 'commissions' | 'cash';
}

const NAV: { title: string; items: NavItem[] }[] = [
  {
    title: 'ภาพรวม',
    items: [{ href: ap(), label: 'แดชบอร์ด', icon: <IDash />, perm: ['dashboard.view'] }],
  },
  {
    title: 'งานบริการ',
    items: [
      { href: ap('/orders'), label: 'คำสั่งจอง / ยืนยันราคา', icon: <IOrders />, perm: ['orders.view'], badge: 'review' },
      { href: ap('/dispatch'), label: 'Smart Dispatch', icon: <ICal />, perm: ['dispatch.view'] },
      { href: ap('/drivers'), label: 'คนขับรถ', icon: <IWheel />, perm: ['drivers.view'] },
      { href: ap('/customers'), label: 'ลูกค้า', icon: <IUsers />, perm: ['customers.view'] },
      { href: ap('/approvals'), label: 'อนุมัติ OT / ค่าใช้จ่าย', icon: <IHistory />, perm: ['drivers.manage', 'finance.manage'] },
      { href: ap('/driver-cash'), label: 'เงินสดจากคนขับ', icon: <IMoney />, perm: ['finance.view', 'drivers.manage'], badge: 'cash' },
    ],
  },
  {
    title: 'Omnichannel',
    items: [
      { href: ap('/inbox'), label: 'กล่องข้อความรวม', icon: <IChat />, perm: ['omni.view'], badge: 'unread' },
      { href: ap('/tickets'), label: 'Ticket จากแชท', icon: <ITicket />, perm: ['omni.tickets'], badge: 'tickets' },
      { href: ap('/omnichannel'), label: 'แจ้งเตือน / ช่องทาง', icon: <ISliders />, perm: ['omni.view'] },
    ],
  },
  {
    title: 'Agent',
    items: [
      { href: ap('/agents'), label: 'Agents', icon: <IHandshake />, perm: ['agents.view'], badge: 'agents' },
      { href: ap('/commissions'), label: 'ค่าคอมมิชชั่น', icon: <IPercent />, perm: ['agents.view'], badge: 'commissions' },
    ],
  },
  {
    title: 'ธุรกิจ',
    items: [
      { href: ap('/finance'), label: 'การเงิน / บัญชี', icon: <IMoney />, perm: ['finance.view'] },
      { href: ap('/cms'), label: 'เนื้อหาเว็บไซต์ (CMS)', icon: <ICms />, perm: ['cms.manage'] },
    ],
  },
  {
    title: 'IT',
    items: [
      { href: ap('/it'), label: 'IT Dashboard', icon: <IServer />, perm: ['system.view'] },
      { href: ap('/it/users'), label: 'ผู้ใช้งาน', icon: <IShield />, perm: ['users.manage'] },
      { href: ap('/it/roles'), label: 'User Matrix', icon: <IGrid />, perm: ['roles.manage'] },
      { href: ap('/it/audit'), label: 'Audit Log', icon: <IHistory />, perm: ['audit.view'] },
    ],
  },
];

const TITLES: [RegExp, string][] = [
  [/^\/orders\/.+/, 'รายละเอียดคำสั่งจอง'],
  [/^\/orders/, 'คำสั่งจอง'],
  [/^\/customers\/.+/, 'ข้อมูลลูกค้า'],
  [/^\/customers/, 'ลูกค้า'],
  [/^\/dispatch/, 'Smart Dispatch'],
  [/^\/inbox/, 'กล่องข้อความรวม'],
  [/^\/omnichannel/, 'Omnichannel'],
  [/^\/tickets/, 'Ticket จากแชท'],
  [/^\/agents/, 'Agents'],
  [/^\/commissions/, 'ค่าคอมมิชชั่น'],
  [/^\/driver-cash/, 'เงินสดจากคนขับ'],
  [/^\/approvals/, 'อนุมัติ OT / ค่าใช้จ่าย'],
  [/^\/drivers/, 'คนขับรถ'],
  [/^\/finance/, 'การเงิน / บัญชี'],
  [/^\/cms/, 'เนื้อหาเว็บไซต์'],
  [/^\/it\/users/, 'ผู้ใช้งาน'],
  [/^\/it\/roles/, 'User Matrix'],
  [/^\/it\/audit/, 'Audit Log'],
  [/^\/it/, 'IT Dashboard'],
  [/^\/account/, 'บัญชีของฉัน'],
  [/^\/?$/, 'แดชบอร์ด'],
];

export default function Shell({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <ToastProvider>
        <Frame>{children}</Frame>
      </ToastProvider>
    </AuthProvider>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const { session, can, logout } = useAuth();
  // Depending on render phase usePathname may give the public (secret) or internal (/admin) path.
  const raw = usePathname();
  const path = ADMIN_BASE !== '/admin' && (raw === '/admin' || raw.startsWith('/admin/')) ? ADMIN_BASE + raw.slice(6) : raw;
  const rel = path.slice(ADMIN_BASE.length) || '/';
  const [open, setOpen] = useState(false);
  const [reviewCount, setReviewCount] = useState<number | null>(null);

  useEffect(() => setOpen(false), [path]);

  useEffect(() => {
    if (!session || !can('orders.view')) return;
    // Pages fire "orders:refresh" after changing an order, so the badge is not stale until the next navigation.
    const load = () => api.get<{ counts: { review: number } }>('/orders?per_page=1').then((r) => setReviewCount(r.counts.review)).catch(() => {});
    load();
    window.addEventListener('orders:refresh', load);
    return () => window.removeEventListener('orders:refresh', load);
  }, [session, can, path]);

  // Unread chats badge: refreshed on navigation and every 30 s.
  const [unread, setUnread] = useState<number | null>(null);
  const [tickets, setTickets] = useState<number | null>(null);
  useEffect(() => {
    if (!session || !can('omni.view')) return;
    const load = () => api.get<{ unread: number; tickets: number }>('/omni/summary').then((r) => { setUnread(r.unread); setTickets(r.tickets); }).catch(() => {});
    load();
    const t = setInterval(() => document.visibilityState === 'visible' && load(), 30000);
    window.addEventListener('omni:refresh', load);
    return () => {
      clearInterval(t);
      window.removeEventListener('omni:refresh', load);
    };
  }, [session, can, path]);

  // Agent Program badges: applications to review and commissions ready to approve.
  const [agentBadges, setAgentBadges] = useState<{ pending_agents: number; ready_commissions: number } | null>(null);
  useEffect(() => {
    if (!session || !can('agents.view')) return;
    const load = () => api.get<{ pending_agents: number; ready_commissions: number }>('/agents/summary').then(setAgentBadges).catch(() => {});
    load();
    window.addEventListener('agents:refresh', load);
    return () => window.removeEventListener('agents:refresh', load);
  }, [session, can, path]);

  // Cash from drivers: handovers to count, overdue cash and trips closed with a balance.
  const [cashTodo, setCashTodo] = useState<number | null>(null);
  useEffect(() => {
    if (!session || !can('finance.view', 'drivers.manage')) return;
    const load = () => api.get<{ todo: number }>('/driver-cash/summary').then((r) => setCashTodo(r.todo)).catch(() => {});
    load();
    window.addEventListener('cash:refresh', load);
    return () => window.removeEventListener('cash:refresh', load);
  }, [session, can, path]);

  if (!session) return <Loading label="กำลังตรวจสอบสิทธิ์…" />;

  const isOn = (href: string) => (href === ap() ? path === ap() : path === href || path.startsWith(href + '/')) && !(href === ap('/it') && path !== ap('/it'));
  const title = TITLES.find(([re]) => re.test(rel))?.[1] ?? 'AP756';
  const initials = session.user.name.trim().slice(0, 1).toUpperCase();

  return (
    <div className={`shell ${open ? 'open' : ''}`}>
      <div className="scrim" onClick={() => setOpen(false)} />
      <aside className="side" aria-label="เมนูหลัก">
        <Link href={ap()} className="brand">
          <span className="brand-mark">AP</span>
          <span>
            <b>AP756</b>
            <span>BACK OFFICE</span>
          </span>
        </Link>
        <nav className="nav">
          {NAV.map((g) => {
            const items = g.items.filter((i) => can(...i.perm));
            if (!items.length) return null;
            return (
              <div className="nav-group" key={g.title}>
                <div className="nav-title">{g.title}</div>
                {items.map((i) => (
                  <Link key={i.href} href={i.href} className={isOn(i.href) ? 'on' : ''} aria-current={isOn(i.href) ? 'page' : undefined}>
                    {i.icon}
                    <span>{i.label}</span>
                    {i.badge === 'cash' && cashTodo ? <span className="count" title="รอตรวจรับ เลยกำหนด หรือเก็บไม่ได้">{cashTodo}</span> : null}
                    {i.badge === 'review' && reviewCount ? <span className="count" title="รอยืนยันราคา">{reviewCount}</span> : null}
                    {i.badge === 'unread' && unread ? <span className="count" title="ข้อความยังไม่ได้อ่าน">{unread}</span> : null}
                    {i.badge === 'tickets' && tickets ? <span className="count" title="Ticket ที่ยังไม่เสร็จ">{tickets}</span> : null}
                    {i.badge === 'agents' && agentBadges?.pending_agents ? <span className="count" title="ใบสมัครรออนุมัติ">{agentBadges.pending_agents}</span> : null}
                    {i.badge === 'commissions' && agentBadges?.ready_commissions ? <span className="count" title="ค่าคอมพร้อมอนุมัติ">{agentBadges.ready_commissions}</span> : null}
                  </Link>
                ))}
              </div>
            );
          })}
          <div className="nav-group">
            <div className="nav-title">ทางลัด</div>
            <a href="/" target="_blank" rel="noopener noreferrer">
              <IExternal />
              <span>เปิดหน้าเว็บไซต์</span>
            </a>
          </div>
        </nav>
        <div className="side-foot">
          <div className="me">
            <span className="avatar">{initials}</span>
            <div className="grow">
              <b>{session.user.name}</b>
              <span>{session.user.role?.name}</span>
            </div>
          </div>
          <nav className="nav">
            <Link href={ap('/account')} className={path.startsWith(ap('/account')) ? 'on' : ''}>
              <IKey />
              <span>เปลี่ยนรหัสผ่าน</span>
            </Link>
            <a
              href="#logout"
              onClick={(e) => {
                e.preventDefault();
                logout();
              }}
            >
              <ILogout />
              <span>ออกจากระบบ</span>
            </a>
          </nav>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <button className="ibtn burger" onClick={() => setOpen(true)} aria-label="เปิดเมนู">
            <IMenu />
          </button>
          <h1 className="grow">{title}</h1>
          <span className="badge red hide-sm">{session.user.role?.name}</span>
          <ThemeSwitch />
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}

/** Dark / light glass theme. The choice is kept in this browser only (the layout's inline script applies it before paint). */
function ThemeSwitch() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  useEffect(() => {
    setTheme(document.documentElement.dataset.adminTheme === 'light' ? 'light' : 'dark');
  }, []);
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.adminTheme = next;
    try {
      localStorage.setItem('ap756-admin-theme', next);
    } catch {
      /* private mode: the theme still switches for this visit */
    }
    setTheme(next);
  };
  return (
    <button className="theme-switch" onClick={toggle} role="switch" aria-checked={theme === 'light'} aria-label={theme === 'dark' ? 'เปลี่ยนเป็นธีมสว่าง' : 'เปลี่ยนเป็นธีมมืด'} title={theme === 'dark' ? 'ธีมสว่าง' : 'ธีมมืด'}>
      <span aria-hidden="true">
        {theme === 'dark' ? (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /></svg>
        ) : (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="12" cy="12" r="4.5" fill="currentColor" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
        )}
      </span>
    </button>
  );
}
