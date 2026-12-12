import type { Metadata } from 'next';
import MyBookings from './MyBookings';

export const metadata: Metadata = { title: 'การจองของฉัน', robots: { index: false, follow: false } };

export default function MyBookingPage() {
  return <MyBookings />;
}
