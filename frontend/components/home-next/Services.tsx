import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { IconBriefcase, IconCheck, IconNext, IconPalm, IconPin, IconPlane, IconShield, IconSparkle, IconTag } from '@/components/Icons';
import ServiceMotion from './ServiceMotion';
import ServiceRail from './ServiceRail';
import { AirportScene, CityScene, GpsMap, TripScene } from './ServiceScenes';

/**
 * Homepage "บริการและมาตรฐาน" (services & standards) section, styles prefixed sv- in
 * app/(site)/home.css. Same words as the bento it replaced (Bento.tsx): three service cards,
 * each with its own moving scene, then the five standards in one panel whose hairlines light
 * up under the pointer.
 */

/** Steering wheel for the driver standard, in the same line style as components/Icons.tsx. */
function IconWheel({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="2.2" />
      <path d="M3.3 10.5c3 .9 5.6 1.4 6.5 1.5M20.7 10.5c-3 .9-5.6 1.4-6.5 1.5M12 14.2V21" />
    </svg>
  );
}

/** The starting price rolls up from 0 when the panel scrolls in. */
function Rolling({ value }: { value: number }) {
  const text = value.toLocaleString('th-TH');
  return (
    <span className="sv-roll">
      <span className="sv-sr">฿{text}</span>
      <span aria-hidden="true">฿</span>
      {[...text].map((ch, i) =>
        /\d/.test(ch) ? (
          <span key={i} className="sv-digit" style={{ '--d': ch, '--i': i } as CSSProperties} aria-hidden="true">
            <i>
              {'0123456789'.split('').map((n) => (
                <b key={n}>{n}</b>
              ))}
            </i>
          </span>
        ) : (
          <span key={i} aria-hidden="true">{ch}</span>
        ),
      )}
    </span>
  );
}

type Service = {
  href: string;
  title: string;
  icon: ReactNode;
  scene: ReactNode;
  highlight?: string;
  text: string;
  cta: string;
};

const SERVICES: Service[] = [
  {
    href: '/booking?service=airport',
    title: 'รับส่งสนามบิน',
    icon: <IconPlane size={24} strokeWidth={1.8} />,
    scene: <AirportScene />,
    highlight: 'รอรับพร้อมป้ายชื่อ',
    text: 'สุวรรณภูมิ ดอนเมือง อู่ตะเภา ทั้งรับและส่ง',
    cta: 'จองรับส่งสนามบิน',
  },
  {
    href: '/booking?service=business',
    title: 'งานธุรกิจ',
    icon: <IconBriefcase size={23} strokeWidth={1.8} />,
    scene: <CityScene />,
    text: 'รับรองลูกค้า VIP ประชุม สัมมนา',
    cta: 'จองงานธุรกิจ',
  },
  {
    href: '/booking?service=private',
    title: 'ทริปส่วนตัว',
    icon: <IconPalm size={24} strokeWidth={1.8} />,
    scene: <TripScene />,
    text: 'เที่ยวต่างจังหวัด เหมารายวัน ทั่วไทย',
    cta: 'จองทริปส่วนตัว',
  },
];

const STANDARDS = [
  { key: 'driver', icon: <IconWheel size={21} />, title: 'คนขับสุภาพ', text: 'แต่งกายเรียบร้อย ชำนาญเส้นทาง' },
  { key: 'clean', icon: <IconSparkle size={20} strokeWidth={1.7} />, title: 'รถสะอาด', text: 'ฆ่าเชื้อทุกเที่ยว เช็กสภาพตามระยะ' },
  { key: 'shield', icon: <IconShield size={20} strokeWidth={1.7} />, title: 'ประกันภัยชั้น 1', text: 'อุ่นใจทุกการเดินทาง' },
];

export default function Services({ fromPrice }: { fromPrice: number }) {
  return (
    <section id="services" className="section container sv">
      <div className="sec-head sv-head">
        <span className="eyebrow"><i /> บริการและมาตรฐาน</span>
        <h2>
          ทุกการเดินทาง ระดับ <span className="sv-vip">VIP</span>
        </h2>
      </div>

      <h3 className="sv-label">บริการ</h3>
      <ServiceRail labels={SERVICES.map((s) => s.title)}>
        {SERVICES.map((s, i) => (
          <li key={s.href} className="sv-slot" style={{ '--i': i } as CSSProperties}>
            <Link href={s.href} className="sv-card">
              {s.scene}
              <div className="sv-body">
                <div className="sv-top">
                  <span className="sv-medal">{s.icon}</span>
                  <span className="sv-no" aria-hidden="true">0{i + 1}</span>
                </div>
                <h4>{s.title}</h4>
                {s.highlight && (
                  <p className="sv-key"><IconCheck size={15} strokeWidth={2.4} /> {s.highlight}</p>
                )}
                <p className="sv-desc">{s.text}</p>
                <span className="sv-cta">
                  {s.cta}
                  <span className="sv-arrow" aria-hidden="true"><IconNext size={17} /></span>
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ServiceRail>

      <h3 className="sv-label sv-label-std">มาตรฐาน</h3>
      <ul className="sv-std sv-rv">
        <li className="sv-cell sv-gps" style={{ '--i': 0 } as CSSProperties}>
          <GpsMap />
          <div className="sv-gps-copy">
            <span className="sv-mini"><IconPin size={20} strokeWidth={1.7} /></span>
            <div>
              <h4>ติดตาม GPS ตลอดการเดินทาง</h4>
              <p>ทีมงานเห็นตำแหน่งรถทุกนาที ปลอดภัยทุกกิโลเมตร</p>
            </div>
          </div>
        </li>
        <li className="sv-cell sv-price" style={{ '--i': 1 } as CSSProperties}>
          <Link href="/booking">
            <span className="sv-mini"><IconTag size={19} strokeWidth={1.7} /></span>
            <div className="sv-price-copy">
              <small>เริ่มต้น</small>
              {fromPrice > 0 && <Rolling value={fromPrice} />}
              <p>ประเมินราคาอัตโนมัติ ไม่มีค่าใช้จ่ายแอบแฝง</p>
            </div>
            <span className="sv-price-go" aria-hidden="true"><IconNext size={16} /></span>
          </Link>
        </li>
        {STANDARDS.map((s, i) => (
          <li key={s.key} className={`sv-cell sv-${s.key}`} style={{ '--i': i + 2 } as CSSProperties}>
            <span className="sv-mini">{s.icon}</span>
            <div>
              <h4>{s.title}</h4>
              <p>{s.text}</p>
            </div>
          </li>
        ))}
      </ul>

      <ServiceMotion />
    </section>
  );
}
