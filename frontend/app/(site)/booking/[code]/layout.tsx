import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = { title: 'สถานะการจอง', robots: { index: false, follow: false } };

export default function BookingStatusLayout({ children }: { children: ReactNode }) {
  return children;
}
