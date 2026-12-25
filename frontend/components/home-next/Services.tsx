import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { getI18n } from '@/lib/i18n/server';
import { withVip } from '@/lib/i18n/text';
import { IconBriefcase, IconCheck, IconNext, IconPalm, IconPin, IconPlane, IconShield, IconSparkle, IconTag } from '@/components/Icons';
import type { Dict } from '@/lib/i18n/th';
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

const services = (t: Dict['services']): Service[] => [
  {
    href: '/booking?service=airport',
    title: t.airport,
    icon: <IconPlane size={24} strokeWidth={1.8} />,
    scene: <AirportScene sign={t.airportSign} />,
    highlight: t.airportKey,
    text: t.airportText,
    cta: t.airportCta,
  },
  {
    href: '/booking?service=business',
    title: t.business,
    icon: <IconBriefcase size={23} strokeWidth={1.8} />,
    scene: <CityScene />,
    text: t.businessText,
    cta: t.businessCta,
  },
  {
    href: '/booking?service=private',
    title: t.private,
    icon: <IconPalm size={24} strokeWidth={1.8} />,
    scene: <TripScene />,
    text: t.privateText,
    cta: t.privateCta,
  },
];

const standards = (t: Dict['services']) => [
  { key: 'driver', icon: <IconWheel size={21} />, title: t.driver, text: t.driverText },
  { key: 'clean', icon: <IconSparkle size={20} strokeWidth={1.7} />, title: t.clean, text: t.cleanText },
  { key: 'shield', icon: <IconShield size={20} strokeWidth={1.7} />, title: t.insurance, text: t.insuranceText },
];

export default function Services({ fromPrice }: { fromPrice: number }) {
  const t = getI18n().t.services;
  const cards = services(t);
  return (
    <section id="services" className="section container sv">
      <div className="sec-head sv-head">
        <span className="eyebrow"><i /> {t.eyebrow}</span>
        <h2>{withVip(t.title, 'sv-vip')}</h2>
      </div>

      <h3 className="sv-label">{t.services}</h3>
      <ServiceRail labels={cards.map((s) => s.title)}>
        {cards.map((s, i) => (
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

      <h3 className="sv-label sv-label-std">{t.standards}</h3>
      <ul className="sv-std sv-rv">
        <li className="sv-cell sv-gps" style={{ '--i': 0 } as CSSProperties}>
          <GpsMap />
          <div className="sv-gps-copy">
            <span className="sv-mini"><IconPin size={20} strokeWidth={1.7} /></span>
            <div>
              <h4>{t.gps}</h4>
              <p>{t.gpsText}</p>
            </div>
          </div>
        </li>
        <li className="sv-cell sv-price" style={{ '--i': 1 } as CSSProperties}>
          <Link href="/booking">
            <span className="sv-mini"><IconTag size={19} strokeWidth={1.7} /></span>
            <div className="sv-price-copy">
              <small>{t.priceFrom}</small>
              {fromPrice > 0 && <Rolling value={fromPrice} />}
              <p>{t.priceText}</p>
            </div>
            <span className="sv-price-go" aria-hidden="true"><IconNext size={16} /></span>
          </Link>
        </li>
        {standards(t).map((s, i) => (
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
