'use client';

import { useEffect, useState } from 'react';
import FlipVan360 from '@/components/FlipVan360';
import PhotoVan360 from '@/components/PhotoVan360';
import { ALPHARD_40_VIEW, alphard40View, vanPhotos, type VanPhoto } from '@/lib/fleet';

/** The site's ALPHARD 40 turn: 32 real photos, one every 11.25°. */
const PHOTOS = vanPhotos['toyota-alphard-40'];
/** The same photos with the two generated in-between views per gap: a view every 3.75°. */
const ALL: VanPhoto[] = Array.from({ length: 96 }, (_, i) => ({
  src: alphard40View(i),
  yaw: i * 3.75,
  ...ALPHARD_40_VIEW,
  tween: i % 3 !== 0,
}));

type Mode = 'all' | 'photos';

function Heading({ title, mode, onChange }: { title: string; mode: Mode; onChange: (m: Mode) => void }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, margin: '0 0 10px' }}>
      <h2 style={{ fontSize: 16, margin: 0 }}>{title}</h2>
      <div className="seg" role="tablist" aria-label={`ภาพที่ใช้ ${title}`}>
        <button role="tab" aria-selected={mode === 'all'} className={mode === 'all' ? 'on' : ''} onClick={() => onChange('all')}>
          มีภาพคั่น ทุก 3.75°
        </button>
        <button role="tab" aria-selected={mode === 'photos'} className={mode === 'photos' ? 'on' : ''} onClick={() => onChange('photos')}>
          ภาพจริงล้วน ทุก 11.25°
        </button>
      </div>
    </div>
  );
}

const note = { margin: '8px 0 0' };

export default function Alphard360Lab() {
  const [flipMode, setFlipMode] = useState<Mode>('photos');
  const [blendMode, setBlendMode] = useState<Mode>('all');
  const [height, setHeight] = useState(300);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const pick = () => setHeight(mq.matches ? 420 : 300);
    pick();
    mq.addEventListener('change', pick);
    return () => mq.removeEventListener('change', pick);
  }, []);

  return (
    <>
      <Heading title="แบบทีละภาพ" mode={flipMode} onChange={setFlipMode} />
      <FlipVan360 key={`flip-${flipMode}`} photos={flipMode === 'all' ? ALL : PHOTOS} alt="Toyota ALPHARD 40" height={height} />
      <p className="mut small" style={note}>
        {flipMode === 'all'
          ? 'สลับทีละภาพ ไม่ผสมกัน ใช้ภาพจริง 32 ภาพ และภาพคั่นที่สร้างจากภาพจริงอีก 2 ภาพต่อช่วง รถหยุดบนภาพจริงเสมอ'
          : 'แบบที่ใช้บนเว็บตอนนี้ สลับทีละภาพ ใช้ภาพจริง 32 ภาพล้วน แบบเดียวกับไฟล์ preview_360.html'}
      </p>

      <div style={{ height: 28 }} />
      <Heading title="แบบผสมภาพ" mode={blendMode} onChange={setBlendMode} />
      <PhotoVan360 key={`blend-${blendMode}`} photos={blendMode === 'all' ? ALL : PHOTOS} alt="Toyota ALPHARD 40" height={height} initialYaw={45} />
      <p className="mut small" style={note}>
        {blendMode === 'all'
          ? 'ค่อย ๆ ผสมภาพที่อยู่ติดกันระหว่างหมุน ใช้ภาพชุดเดียวกับแบบทีละภาพ รถหยุดบนภาพจริงเสมอ'
          : 'ค่อย ๆ ผสมภาพจริงที่อยู่ติดกัน (ห่างกัน 11.25°) ระหว่างหมุน'}
      </p>
    </>
  );
}
