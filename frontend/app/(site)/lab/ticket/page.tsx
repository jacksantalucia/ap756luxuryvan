import type { Metadata } from 'next';
import BookingTicket from '@/components/BookingTicket';
import { fallbackFleet } from '@/lib/fleet';

export const metadata: Metadata = { title: 'ตัวอย่างตั๋วโดยสาร', robots: { index: false, follow: false } };

const car = (slug: string) => fallbackFleet.find((v) => v.slug === slug)!;
const base = { key: 'SampleKeySampleKeySampleKey12345', return_at: null, passengers: 2 };

/** The ticket customers get after booking, with made-up bookings: the QR codes here open no real booking. */
const SAMPLES = [
  { ...base, code: 'APWB8S55LE', customer_name: 'สมศรี ใจดี', pickup_address: 'สนามบินสุวรรณภูมิ (BKK)', dropoff_address: 'พัทยา', pickup_at: '2027-01-08T09:00:00+07:00', vehicle: car('toyota-alphard-40') },
  { ...base, code: 'APLN4K72QD', customer_name: 'ณัฐวุฒิ ศรีสุวรรณรัตนกุล', passengers: 9, pickup_address: 'โรงแรมแมนดาริน โอเรียนเต็ล กรุงเทพ 48 ถนนเจริญกรุง แขวงบางรัก เขตบางรัก กรุงเทพมหานคร 10500', dropoff_address: 'อุทยานแห่งชาติเขาใหญ่ ตำบลหมูสี อำเภอปากช่อง จังหวัดนครราชสีมา 30130', pickup_at: '2027-01-15T06:30:00+07:00', return_at: '2027-01-17T18:00:00+07:00', vehicle: car('mercedes-benz-sprinter') },
  { ...base, code: 'APAG0XW3MN', customer_name: 'James Wilson', passengers: 4, pickup_address: 'Siam Paragon, Bangkok', dropoff_address: 'หัวหิน', pickup_at: '2027-01-20T13:15:00+07:00', vehicle: car('toyota-alphard-30') },
];

export default function TicketLab() {
  return (
    <div className="container page-pad ticket-lab">
      {SAMPLES.map((b) => <BookingTicket key={b.code} b={b} />)}
    </div>
  );
}
