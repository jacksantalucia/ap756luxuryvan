import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { getI18n } from '@/lib/i18n/server';

export const generateMetadata = (): Metadata => ({ title: getI18n().t.meta.status, robots: { index: false, follow: false } });

export default function BookingStatusLayout({ children }: { children: ReactNode }) {
  return children;
}
