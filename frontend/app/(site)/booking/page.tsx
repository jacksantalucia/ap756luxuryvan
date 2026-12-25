import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getI18n } from '@/lib/i18n/server';
import BookingForm from './BookingForm';

export const generateMetadata = (): Metadata => ({ title: getI18n().t.meta.booking });

export default function BookingPage() {
  return (
    <Suspense fallback={<div className="container page-pad mut">{getI18n().t.common.loading}</div>}>
      <BookingForm />
    </Suspense>
  );
}
