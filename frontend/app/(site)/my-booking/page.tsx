import type { Metadata } from 'next';
import { getI18n } from '@/lib/i18n/server';
import MyBookings from './MyBookings';

export const generateMetadata = (): Metadata => ({ title: getI18n().t.meta.mine, robots: { index: false, follow: false } });

export default function MyBookingPage() {
  return <MyBookings />;
}
