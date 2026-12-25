'use client';

import Link from 'next/link';
import type { Promo } from '@/lib/promo';
import { IconNext } from '../Icons';
import { useSeen } from './useSeen';
import './tickets.css';

/** Promotions as the coach ticket customers get after booking: dark body, red stub to tear off with the price on it. */
export default function PromoTickets({ promos }: { promos: Promo[] }) {
  const [ref, seen, waiting] = useSeen<HTMLElement>();
  if (!promos.length) return null;
  return (
    <section ref={ref} className={`section container pt-sec${seen ? ' in' : waiting ? ' wait' : ''}`}>
      <div className="sec-head">
        <span className="eyebrow"><i /> โปรโมชั่น</span>
        <h2>ข้อเสนอพิเศษ</h2>
      </div>
      <div className={`pt-list${promos.length === 1 ? ' one' : ''}`}>
        {promos.map((p) => (
          <Link key={p.id} href={p.href} className="pt" aria-label={`${p.title} จองเลย`}>
            <div className="pt-body">
              <div className="pt-brand"><b>AP756</b><i /><span>LUXURY VAN</span><em>ตั๋วโปรโมชั่น</em></div>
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
                <span className="pt-price">{p.priceLabel && <small>{p.priceLabel}</small>}<b style={{ ['--n' as string]: p.price.length }}>{p.price}</b></span>
              ) : (
                <span className="pt-price"><b className="txt">ข้อเสนอพิเศษ</b></span>
              )}
              <span className="pt-go">จองเลย <IconNext size={16} /></span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
