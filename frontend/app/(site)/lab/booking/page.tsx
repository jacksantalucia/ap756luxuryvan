import type { Metadata } from 'next';
import BookingLab from './BookingLab';

export const metadata: Metadata = { title: 'ตัวอย่างหน้าการจอง', robots: { index: false, follow: false } };

export default function BookingLabPage() {
  return <BookingLab />;
}
