'use client';

import type { CSSProperties } from 'react';
import { roadCar, type RoadCar } from '@/lib/fleet';
import { useI18n } from '@/lib/i18n/client';
import type { TripStage } from '@/lib/tripStage';
import { IconVan } from './Icons';
import './trip-road.css';

/** A rim cut from the car's own picture, so it can turn on its axle. */
function Wheel({ car, x }: { car: RoadCar; x: number }) {
  const ry = (car.rim * car.w) / car.h;
  return (
    <i
      className="road-wheel"
      style={{
        left: `${(x - car.rim) * 100}%`, top: `${(car.axle - ry) * 100}%`, width: `${car.rim * 200}%`,
        backgroundImage: `url(${car.src})`, backgroundSize: `${50 / car.rim}% auto`,
        backgroundPosition: `${((x - car.rim) / (1 - 2 * car.rim)) * 100}% ${((car.axle - ry) / (1 - 2 * ry)) * 100}%`,
      }}
    />
  );
}

/**
 * The booking's stops as dots on one thin line, with the customer's own car standing on it at the one the trip has reached.
 * That stop is wider than the others, so the car never covers two of them. `from` leaves out the first stops, for lists.
 */
export default function TripRoad({ slug, stage, from = 0 }: { slug: string; stage: TripStage; from?: number }) {
  const { t } = useI18n();
  if (stage.at === null) return null;
  const car = roadCar(slug);
  const steps = stage.steps.slice(from);
  const here = stage.at - from;
  const last = steps.length - 1;
  const over = steps[last].state === 'done';
  const cls = [
    'road',
    stage.moving && 'is-moving',
    stage.tone === 'live' && !stage.moving && 'is-waiting',
    // No stop after this one: the light runs on the stretch up to it instead.
    here === last && !over && 'is-last',
    over && 'is-over',
    from > 0 && 'is-small',
  ].filter(Boolean).join(' ');

  return (
    <div className={cls} style={{ '--at': here, '--n': steps.length } as CSSProperties}>
      <div className={`road-car${car ? '' : ' no-photo'}`} aria-hidden="true">
        {car ? (
          <div className="road-body" style={{ '--head': `${car.head * 100}%`, '--tail': `${car.tail * 100}%` } as CSSProperties}>
            <span className="road-beam" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={car.src} width={car.w} height={car.h} alt="" />
            {car.wheels.map((x) => <Wheel key={x} car={car} x={x} />)}
            <span className="road-lamps" />
          </div>
        ) : <span className="road-pin"><IconVan size={22} /></span>}
      </div>
      {/* The key starts the light again at every stop, in step with the ring of the stop it runs to. */}
      <div className="road-line" aria-hidden="true"><i />{!over && <b key={here} />}</div>
      <ol className="road-stops" aria-label={t.stage.road}>
        {steps.map((s, i) => (
          <li key={i} className={`${s.state}${i === here ? ' here' : i === here + 1 ? ' next' : ''}`} style={{ '--i': i } as CSSProperties} aria-current={i === here ? 'step' : undefined}>
            <i className="road-dot" aria-hidden="true" />
            <span>{s.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
