'use client';

import { useState } from 'react';
import HeroShowcase from '@/components/HeroShowcase';
import type { Arrival } from '@/components/home-next/HeroArrival';
import type { Vehicle } from '@/lib/types';

const VERSIONS: { v: Arrival | 'now'; label: string }[] = [
  { v: 'drive', label: 'แบบที่ใช้อยู่' },
  { v: 'dark', label: 'โผล่จากความมืด' },
  { v: 'now', label: 'แบบก่อนหน้า' },
];

/** The hero's vehicle with a bar to pick how it arrives and to play it again. */
export default function ArriveLab({ fleet, start }: { fleet: Vehicle[]; start: Arrival | 'now' }) {
  const [v, setV] = useState(start);
  const [run, setRun] = useState(0);
  const pick = (next: Arrival | 'now') => {
    setV(next);
    setRun((n) => n + 1);
    history.replaceState(null, '', `?v=${next}`); // a refresh plays the same one
  };
  return (
    <>
      <HeroShowcase key={run} fleet={fleet} arrival={v === 'now' ? undefined : v} />
      <div className="ha-lab" role="group" aria-label="เลือกแบบที่รถเข้ามา">
        {VERSIONS.map((x) => <button key={x.v} type="button" className={`hn-pill ${x.v === v ? 'on' : ''}`} aria-pressed={x.v === v} onClick={() => pick(x.v)}>{x.label}</button>)}
        <button type="button" className="hn-pill" onClick={() => pick(v)}>↻ เล่นซ้ำ</button>
      </div>
    </>
  );
}
