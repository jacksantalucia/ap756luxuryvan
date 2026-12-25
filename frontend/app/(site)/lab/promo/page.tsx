import type { Metadata } from 'next';
import Link from 'next/link';
import PromoBoard from '@/components/promo/PromoBoard';
import PromoPoster from '@/components/promo/PromoPoster';
import PromoTickets from '@/components/promo/PromoTickets';
import { baht } from '@/lib/pricing';
import { readPromo } from '@/lib/promo';
import { getFleet, getSiteContent } from '@/lib/serverData';
import type { CmsEntry } from '@/lib/siteContent';
import '@/components/promo/promo.css';
import './lab.css';

export const metadata: Metadata = { title: 'ต้นแบบ โปรโมชั่น', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

/** Try-out: three looks for the homepage's promotions. ?n=3 adds two examples to the promotions that are on now. */
export default async function PromoLab({ searchParams }: { searchParams: { n?: string } }) {
  const [fleet, content] = await Promise.all([getFleet(), getSiteContent()]);
  const many = searchParams.n === '3';
  const of = (slug: string) => fleet.find((v) => v.slug === slug);
  const [van, lounge] = [of('mercedes-benz-sprinter'), of('toyota-alphard-40')];
  const examples: CmsEntry[] = [
    ...(van ? [{ id: -1, title: `(ตัวอย่าง) เหมาวันทั้งคณะ เริ่ม ${baht(van.pricing.daily_rate)}`, body: `${van.name} พร้อมคนขับ`, link_url: '/booking', image_url: null }] : []),
    ...(lounge ? [{ id: -2, title: `(ตัวอย่าง) เช่ารายชั่วโมง เริ่ม ${baht(lounge.pricing.hourly_rate)}`, body: `${lounge.name} พร้อมคนขับ`, link_url: '/booking', image_url: null }] : []),
  ];
  const promos = [...content.promotions, ...(many ? examples : [])].slice(0, many ? 3 : undefined).map((p) => readPromo(p, fleet));
  const Name = ({ n, children }: { n: number; children: string }) => <p className="container promo-lab-name"><b>แบบ {n}</b> {children}</p>;
  return (
    <div className="hn-home promo-lab">
      <div className="container promo-lab-pick">
        <span>ดูตอนมี</span>
        <Link href="/lab/promo" scroll={false} className={`chip sm${many ? '' : ' on'}`}>โปรจริงตอนนี้ ({content.promotions.length})</Link>
        <Link href="/lab/promo?n=3" scroll={false} className={`chip sm${many ? ' on' : ''}`}>หลายโปร (มีตัวอย่าง)</Link>
      </div>
      <Name n={1}>โปสเตอร์ราคา</Name>
      <PromoPoster key={`p${many}`} promos={promos} />
      <Name n={2}>ตั๋วโปรโมชั่น</Name>
      <PromoTickets key={`t${many}`} promos={promos} />
      <Name n={3}>ป้ายพลิกแบบสนามบิน</Name>
      <PromoBoard key={`b${many}`} promos={promos} />
    </div>
  );
}
