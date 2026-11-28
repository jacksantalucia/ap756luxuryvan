'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { ICal, ICheckSq, IClock, IDoc } from './icons';

const TABS = [
  { href: '/driver', label: 'งาน', icon: <ICal /> },
  { href: '/driver/status', label: 'สถานะ', icon: <ICheckSq /> },
  { href: '/driver/expenses', label: 'ค่าใช้จ่าย', icon: <IDoc /> },
  { href: '/driver/time', label: 'เวลา/OT', icon: <IClock /> },
];

const ToastCtx = createContext<(msg: string, err?: boolean) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

/** Driver Portal frame: page content + bottom tab bar + toast. */
export default function DriverShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [toast, setToast] = useState<{ msg: string; err?: boolean } | null>(null);
  const show = useCallback((msg: string, err?: boolean) => {
    setToast({ msg, err });
    setTimeout(() => setToast(null), err ? 4500 : 2600);
  }, []);
  // Full-screen job pages have their own bottom actions instead of the tab bar.
  const hideTabs = /^\/driver\/jobs\//.test(path) || path.startsWith('/driver/account');
  const isOn = (href: string) => (href === '/driver' ? path === '/driver' : path.startsWith(href));

  return (
    <ToastCtx.Provider value={show}>
      <div className={`app ${hideTabs ? 'no-tab' : ''}`}>{children}</div>
      {!hideTabs && (
        <div className="tabbar">
          <nav aria-label="เมนู">
            {TABS.map((t) => (
              <Link key={t.href} href={t.href} className={isOn(t.href) ? 'on' : ''} aria-current={isOn(t.href) ? 'page' : undefined}>
                {t.icon}
                {t.label}
              </Link>
            ))}
          </nav>
        </div>
      )}
      {toast && (
        <div className={`toast ${toast.err ? 'err' : ''}`} role="status">
          {toast.msg}
        </div>
      )}
    </ToastCtx.Provider>
  );
}
