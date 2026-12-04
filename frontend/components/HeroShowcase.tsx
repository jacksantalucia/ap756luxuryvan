'use client';

import Link from 'next/link';
import { useState } from 'react';
import { baht } from '@/lib/pricing';
import type { Vehicle } from '@/lib/types';
import { IconUsers } from './Icons';
import Van3D from './Van3D';

/** Hero 3D van with a model switcher. */
export default function HeroShowcase({ fleet }: { fleet: Vehicle[] }) {
  const [idx, setIdx] = useState(Math.min(1, fleet.length - 1));
  const v = fleet[idx];
  if (!v) return null;

  return (
    <div className="showcase">
      <div className="showcase-ring" aria-hidden="true" />
      <Van3D key={v.slug} slug={v.slug} name={v.name} body={v.body_style} color={v.color} height={300} />
      <div className="showcase-info card glass">
        <div>
          <div className="mut xs">{v.brand}</div>
          <div className="showcase-name">{v.model}</div>
          <div className="mut xs"><IconUsers size={12} /> {v.seats} ที่นั่ง · เริ่ม {baht(v.pricing.base_fare)}</div>
        </div>
        <Link href={`/vehicles/${v.slug}`} className="btn btn-sm">ดูรายละเอียด</Link>
      </div>
      <div className="showcase-pick" role="tablist" aria-label="เลือกรุ่นรถ">
        {fleet.map((f, i) => (
          <button key={f.slug} role="tab" aria-selected={i === idx} className={`chip ${i === idx ? 'on' : ''}`} onClick={() => setIdx(i)}>
            {f.model.replace(' VIP', '')}
          </button>
        ))}
      </div>
    </div>
  );
}
