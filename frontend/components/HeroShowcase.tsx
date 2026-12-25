'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useI18n } from '@/lib/i18n/client';
import { fill } from '@/lib/i18n/text';
import { baht } from '@/lib/pricing';
import type { Vehicle } from '@/lib/types';
import HeroArrival, { type Arrival } from './home-next/HeroArrival';
import { IconUsers } from './Icons';
import Van3D from './Van3D';

/** Hero 3D van with a model switcher. With `arrival` the first vehicle drives onto the ring when the page opens. */
export default function HeroShowcase({ fleet, arrival, once }: { fleet: Vehicle[]; arrival?: Arrival; once?: boolean }) {
  const { t: { hero: t } } = useI18n();
  const [idx, setIdx] = useState(Math.min(1, fleet.length - 1));
  const v = fleet[idx];
  if (!v) return null;
  const viewer = <Van3D key={v.slug} slug={v.slug} name={v.name} body={v.body_style} color={v.color} height={300} />;

  return (
    <div className="showcase">
      <div className="showcase-ring" aria-hidden="true" />
      {arrival ? <HeroArrival kind={arrival} slug={v.slug} once={once}>{viewer}</HeroArrival> : viewer}
      <div className="showcase-info card glass">
        <div>
          <div className="mut xs">{v.brand}</div>
          <div className="showcase-name">{v.model}</div>
          <div className="mut xs"><IconUsers size={12} /> {fill(t.seatsFrom, { n: v.seats, price: baht(v.pricing.base_fare) })}</div>
        </div>
        <Link href={`/vehicles/${v.slug}`} className="btn btn-sm">{t.details}</Link>
      </div>
      <div className="showcase-pick" role="tablist" aria-label={t.pick}>
        {fleet.map((f, i) => (
          <button key={f.slug} role="tab" aria-selected={i === idx} className={`chip ${i === idx ? 'on' : ''}`} onClick={() => setIdx(i)}>
            {f.model.replace(' VIP', '')}
          </button>
        ))}
      </div>
    </div>
  );
}
