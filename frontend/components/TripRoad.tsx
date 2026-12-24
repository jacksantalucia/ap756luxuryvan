import type { CSSProperties } from 'react';
import { sideView } from '@/lib/fleet';
import type { TripStage } from '@/lib/tripStage';
import { IconVan } from './Icons';
import './trip-road.css';

/**
 * The booking's stops as a road, with the customer's own car standing on it where the trip is.
 * The red line is the trail of its tail lights. `from` leaves out the first stops, for lists.
 */
export default function TripRoad({ slug, stage, from = 0 }: { slug: string; stage: TripStage; from?: number }) {
  if (stage.at === null) return null;
  const photo = sideView(slug);
  const steps = stage.steps.slice(from);
  const cls = ['road', stage.at % 1 !== 0 && 'is-moving', stage.tone === 'live' && 'is-live', from > 0 && 'is-small'].filter(Boolean).join(' ');
  return (
    <div className={cls} style={{ '--at': stage.at - from, '--n': steps.length } as CSSProperties}>
      <div className={`road-car${photo ? '' : ' no-photo'}`} aria-hidden="true">
        {photo ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.src} width={photo.w} height={photo.h} alt="" style={{ marginBottom: `${-photo.under}%` }} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="road-mirror" src={photo.src} width={photo.w} height={photo.h} alt="" style={{ marginTop: `${-photo.under}%` }} />
          </>
        ) : <span className="road-pin"><IconVan size={22} /></span>}
      </div>
      <div className="road-line" aria-hidden="true"><i /></div>
      <ol className="road-stops" aria-label="การเดินทาง">
        {steps.map((s) => (
          <li key={s.label} className={s.state} aria-current={s.state === 'now' ? 'step' : undefined}><span>{s.label}</span></li>
        ))}
      </ol>
    </div>
  );
}
