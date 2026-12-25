'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { Promo } from '@/lib/promo';
import { IconNext } from '../Icons';
import { useSeen } from './useSeen';

const DIGITS = '0123456789';
const STEP = 70;

/** One flap of the board. When `go` changes it turns through a few digits and stops on its own character. */
function Flap({ ch, go, wait }: { ch: string; go: number; wait: number }) {
  const [now, setNow] = useState(ch);
  const [was, setWas] = useState(ch);
  const last = useRef(ch);
  const digit = DIGITS.includes(ch);
  useEffect(() => {
    if (!go || !digit) return;
    let left = 7 + wait * 3;
    const end = DIGITS.indexOf(ch);
    const t = setInterval(() => {
      left -= 1;
      const next = DIGITS[(((end - left) % 10) + 10) % 10];
      setWas(last.current);
      last.current = next;
      setNow(next);
      if (left <= 0) clearInterval(t);
    }, STEP);
    return () => clearInterval(t);
  }, [go, ch, digit, wait]);
  return (
    <span className={`pf${ch === ',' ? ' pf-c' : ''}`}>
      <i className="pf-t">{now}</i>
      <i className="pf-b">{was}</i>
      <i key={`a${now}`} className="pf-t pf-fall">{was}</i>
      <i key={`b${now}`} className="pf-b pf-land">{now}</i>
    </span>
  );
}

function Row({ p, on, big }: { p: Promo; on: boolean; big: boolean }) {
  const [go, setGo] = useState(0);
  useEffect(() => { if (on && !matchMedia('(prefers-reduced-motion: reduce)').matches) setGo((n) => n + 1); }, [on]);
  return (
    <Link href={p.href} className={`pb-row${big ? ' big' : ''}`} aria-label={`${p.title} จองเลย`}
      onMouseEnter={() => { if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setGo((n) => n + 1); }}>
      <span className="pb-what">
        <b>{p.lead}</b>
        {p.body && <span>{p.body}</span>}
      </span>
      {(p.photo || p.car) && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.photo ?? p.car!} alt="" className={p.photo ? 'pb-photo' : 'pb-car'} loading="lazy" />
      )}
      {p.price && (
        <span className="pb-price" aria-hidden="true">
          {p.priceLabel && <small>{p.priceLabel}</small>}
          <span className="pb-flaps">{[...p.price].map((c, i) => <Flap key={i} ch={c} go={go} wait={i} />)}</span>
        </span>
      )}
      <span className="pb-go">จอง <IconNext size={16} /></span>
    </Link>
  );
}

/** Promotions on an airport-style split-flap board; the price flaps turn when it comes into view and under the pointer. */
export default function PromoBoard({ promos }: { promos: Promo[] }) {
  const [ref, seen] = useSeen<HTMLElement>();
  if (!promos.length) return null;
  return (
    <section ref={ref} className="section container">
      <div className="sec-head">
        <span className="eyebrow"><i /> โปรโมชั่น</span>
        <h2>ข้อเสนอพิเศษ</h2>
      </div>
      <div className="pb">
        <div className="pb-head" aria-hidden="true"><span>เส้นทาง / บริการ</span><span>ราคา</span></div>
        {promos.map((p) => <Row key={p.id} p={p} on={seen} big={promos.length === 1} />)}
      </div>
    </section>
  );
}
