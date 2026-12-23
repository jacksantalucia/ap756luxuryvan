import type { Metadata } from 'next';
import Link from 'next/link';
import Services from '@/components/home-next/Services';
import { JourneyBright } from '@/components/home/JourneyTrial';
import ThaiClassic from '@/components/home/ThaiClassic';
import ThaiDrive from '@/components/home/ThaiDrive';
import ThaiJourney from '@/components/home/ThaiJourney';
import ThaiNight from '@/components/home/ThaiNight';
import VehicleCard from '@/components/VehicleCard';
import { getFleet, getSiteContent } from '@/lib/serverData';
import '../../home.css';

export const metadata: Metadata = { title: 'ต้นแบบ Thai Journey', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

const VERSIONS = [
  { v: 'classic', label: 'แบบที่ใช้อยู่', Band: ThaiClassic },
  { v: 'bright', label: 'แบบสว่าง', Band: JourneyBright },
  { v: 'night', label: 'ธีมดำ-แดง', Band: ThaiNight },
  { v: 'old', label: 'แบบก่อนหน้า', Band: ThaiJourney },
  { v: 'drive', label: 'แบบขับต่อเนื่อง', Band: ThaiDrive },
];

/** Try-outs of the Thai Journey band, between the same sections it sits between on the homepage. Switch with ?v=. */
export default async function JourneyLab({ searchParams }: { searchParams: { v?: string } }) {
  const [fleet, content] = await Promise.all([getFleet(), getSiteContent()]);
  const stops = content.thai_journey.scenes;
  const { v, Band } = VERSIONS.find((x) => x.v === searchParams.v) ?? VERSIONS[0];
  return (
    <div className="hn-home">
      <nav className="container" aria-label="เลือกแบบ" style={{ paddingTop: 22 }}>
        <div className="hn-pills">
          {VERSIONS.map((x) => <Link key={x.v} href={`/lab/journey?v=${x.v}`} className={`hn-pill ${x.v === v ? 'on' : ''}`} aria-current={x.v === v ? 'page' : undefined}>{x.label}</Link>)}
        </div>
      </nav>
      <Services fromPrice={fleet.length ? Math.min(...fleet.map((f) => f.pricing.base_fare)) : 0} />
      <Band key={v} stops={stops} />
      <section className="section container hn-fleet">
        <div className="sec-head">
          <span className="eyebrow"><i /> รถของเรา</span>
          <h2>เลือกรถตู้ VIP ที่ใช่</h2>
        </div>
        <div className="grid-fleet">{fleet.map((f, i) => <VehicleCard key={f.slug} v={f} angle={-24 - i * 6} />)}</div>
      </section>
    </div>
  );
}
