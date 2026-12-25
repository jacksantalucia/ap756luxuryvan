import Link from 'next/link';
import { getI18n } from '@/lib/i18n/server';
import { fill } from '@/lib/i18n/text';
import { baht } from '@/lib/pricing';
import type { Vehicle } from '@/lib/types';
import { IconBag, IconNext, IconStar, IconUsers } from './Icons';
import TiltCard from './TiltCard';
import Van3D from './Van3D';

export default function VehicleCard({ v, angle = -28 }: { v: Vehicle; angle?: number }) {
  const t = getI18n().t.vehicle;
  return (
    <TiltCard className="vcard-tilt">
      <Link href={`/vehicles/${v.slug}`} className="card vcard">
        {v.badge && <span className="bdg">{v.badge}</span>}
        <div className="vcard-stage">
          <Van3D slug={v.slug} name={v.name} body={v.body_style} color={v.color} height={170} autoRotate={false} interactive={false} initialAngle={angle} hint={false} />
        </div>
        <div className="vcard-head">
          <div className="vcard-title">
            <div className="vcard-brand">{v.brand}</div>
            <div className="vcard-name">{v.model}</div>
          </div>
          <span className="vcard-rating" aria-label={fill(t.rating, { n: v.rating.toFixed(1) })}>
            <IconStar /> {v.rating.toFixed(1)}
          </span>
        </div>
        <div className="vcard-specs">
          <span className="spec-chip"><IconUsers size={14} /> {fill(t.seats, { n: v.seats })}</span>
          <span className="spec-chip"><IconBag size={14} /> {fill(t.bags, { n: v.luggage })}</span>
        </div>
        <div className="vcard-foot">
          <span className="vcard-from">{t.from}</span>
          <span className="vcard-price">
            {baht(v.pricing.base_fare)}
            <small> {t.perTrip}</small>
          </span>
        </div>
        <span className="vcard-go" aria-hidden="true"><IconNext size={18} /></span>
      </Link>
    </TiltCard>
  );
}
