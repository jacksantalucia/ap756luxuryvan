import type { Metadata } from 'next';
import Link from 'next/link';
import HeroLights from '@/components/home-next/HeroLights';
import Services from '@/components/home-next/Services';
import TripBar from '@/components/home-next/TripBar';
import { IconNext } from '@/components/Icons';
import { getFleet, getSiteContent } from '@/lib/serverData';
import { destinationsFrom } from '@/lib/routes';
import { site } from '@/lib/site';
import ArriveLab from './ArriveLab';
import '../../home.css';
import './lab.css';

export const metadata: Metadata = { title: 'ต้นแบบ รถขับเข้ามาใน Hero', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

/** Try-out: the hero's vehicle drives onto the ring when the page opens. The homepage's hero otherwise; ?v= picks the version. */
export default async function HeroArriveLab({ searchParams }: { searchParams: { v?: string } }) {
  const [fleet, content] = await Promise.all([getFleet(), getSiteContent()]);
  const phone = content.contact.phones[0] ?? site.phones[0];
  const hero = content.hero;
  const start = searchParams.v === 'dark' || searchParams.v === 'now' ? searchParams.v : 'drive';
  return (
    <div className="hn-home">
      <section className="hero hn-hero">
        <div className="hero-bg" aria-hidden="true"><HeroLights bangkok /></div>
        <div className="container hn-hero-in">
          <div className="hero-in">
            <div className="hero-copy">
              <span className="eyebrow"><i /> {hero.eyebrow || 'VIP VAN WITH CHAUFFEUR'}</span>
              <h1>เช่ารถตู้ <span className="hn-vip">VIP</span><br />พร้อมคนขับ</h1>
              <p className="hero-sub">{hero.subtitle || 'รับส่งสนามบิน งานธุรกิจ และทริปส่วนตัว รถสะอาด ดูแลดี คนขับสุภาพ ขับขี่ปลอดภัย ราคาเป็นมิตร'}</p>
              <div className="hero-cta">
                <Link href="/booking" className="btn btn-arrow">จองรถตู้ตอนนี้<span className="btn-arrow-ico"><IconNext size={20} /></span></Link>
                <a href={`tel:${phone.tel}`} className="btn g">โทร {phone.label}</a>
              </div>
              <div className="hero-stats">
                <div><b>{fleet.length}</b><span>รุ่นรถ VIP</span></div>
                <div><b>24/7</b><span>บริการตลอดวัน</span></div>
                <div><b>4.9★</b><span>รีวิวลูกค้า</span></div>
              </div>
            </div>
            <div className="hn-showcase"><ArriveLab fleet={fleet} start={start} /></div>
          </div>
          <TripBar destinations={destinationsFrom(content.thai_journey.scenes)} vehicleNames={Object.fromEntries(fleet.map((v) => [v.slug, v.model]))} />
        </div>
      </section>
      <Services fromPrice={fleet.length ? Math.min(...fleet.map((v) => v.pricing.base_fare)) : 0} />
    </div>
  );
}
