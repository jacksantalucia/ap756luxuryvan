'use client';

import Link from 'next/link';
import { useI18n } from '@/lib/i18n/client';
import type { Promo } from '@/lib/promo';
import { IconNext } from '../Icons';
import { useSeen } from './useSeen';
import './tickets.css';

/** Promotions as the coach ticket customers get after booking: dark body, red stub to tear off with the price on it. */
export default function PromoTickets({ promos }: { promos: Promo[] }) {
  const { t: { promo: t } } = useI18n();
  const [ref, seen, waiting] = useSeen<HTMLElement>();
  if (!promos.length) return null;
  return (
    <section ref={ref} className={`section container pt-sec${seen ? ' in' : waiting ? ' wait' : ''}`}>
      <div className="sec-head">
        <span className="eyebrow"><i /> {t.eyebrow}</span>
        <h2>{t.title}</h2>
      </div>
      <div className={`pt-list${promos.length === 1 ? ' one' : ''}`}>
        {promos.map((p) => (
          <Link key={p.id} href={p.href} className="pt" aria-label={`${p.title} ${t.book}`}>
            <div className="pt-body">
              <div className="pt-brand"><b>AP756</b><i /><span>LUXURY VAN</span><em>{t.ticket}</em></div>
              <div className="pt-main">
                <div className="pt-copy">
                  <h3>{p.lead}</h3>
                  {p.body && <p>{p.body}</p>}
                </div>
                {(p.photo || p.car) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.photo ?? p.car!} alt="" className={p.photo ? 'pt-photo' : 'pt-car'} loading="lazy" />
                )}
              </div>
            </div>
            <div className="pt-stub">
              {p.price ? (
                <span className="pt-price">{p.priceLabel && !p.labelAfter && <small>{p.priceLabel}</small>}<b style={{ ['--n' as string]: p.price.length }}>{p.price}</b>{p.priceLabel && p.labelAfter && <small>{p.priceLabel}</small>}</span>
              ) : (
                <span className="pt-price"><b className="txt">{t.title}</b></span>
              )}
              <span className="pt-go">{t.book} <IconNext size={16} /></span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
