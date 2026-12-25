'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { Promo } from '@/lib/promo';
import { IconNext } from '../Icons';
import { useSeen } from './useSeen';

/** One promotion at a time as a red poster: the price as large as the screen allows, the vehicle parked in front of it. */
export default function PromoPoster({ promos }: { promos: Promo[] }) {
  const [at, setAt] = useState(0);
  const [ref, seen] = useSeen<HTMLElement>();
  const p = promos[Math.min(at, promos.length - 1)];
  if (!p) return null;
  return (
    <section ref={ref} className={`pp${seen ? ' in' : ''}${p.price ? '' : ' pp-noprice'}`} aria-label="โปรโมชั่น">
      <div className="container pp-in">
        <div key={p.id} className="pp-stage">
          <div className="pp-top">
            <span className="pp-tag">โปรโมชั่น</span>
            <h2 aria-label={p.title}>{p.lead}</h2>
          </div>
          {p.price && (
            <div className="pp-price" aria-hidden="true">
              {p.priceLabel && <small>{p.priceLabel}</small>}
              <b style={{ ['--n' as string]: p.price.length }}>{p.price}</b>
            </div>
          )}
          {(p.photo || p.car) && (
            <div className={p.photo ? 'pp-photo' : 'pp-car'}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.photo ?? p.car!} alt={p.photo ? '' : p.carName} loading="lazy" />
            </div>
          )}
          <div className="pp-foot">
            {p.body && <p>{p.body}</p>}
            <Link href={p.href} className="pp-go">จองเลย <IconNext size={18} /></Link>
          </div>
        </div>
        {promos.length > 1 && (
          <div className="pp-tabs" role="group" aria-label="เลือกโปรโมชั่น">
            {promos.map((x, i) => (
              <button key={x.id} type="button" aria-pressed={x.id === p.id} onClick={() => setAt(i)}>
                <span>{x.lead}</span>
                {x.price && <b>{x.price}</b>}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
