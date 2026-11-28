import type { Metadata } from 'next';
import { Suspense } from 'react';
import BookingForm from './BookingForm';

export const metadata: Metadata = { title: 'จองรถตู้ VIP' };

export default function BookingPage() {
  return (
    <Suspense fallback={<div className="container page-pad mut">กำลังโหลด…</div>}>
      <BookingForm />
    </Suspense>
  );
}
