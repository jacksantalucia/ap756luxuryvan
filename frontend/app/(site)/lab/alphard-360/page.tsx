import type { Metadata } from 'next';
import Alphard360Lab from './Alphard360Lab';

// Prototype: the ALPHARD 40 turn shown two ways, one sharp photo at a time (what the site uses) and cross-fading
// neighbours, each with or without the generated in-between views. Not linked, not indexed.
export const metadata: Metadata = {
  title: 'ต้นแบบภาพหมุน ALPHARD 40',
  robots: { index: false, follow: false },
};

export default function Alphard360LabPage() {
  return (
    <section style={{ padding: '96px 0 64px' }}>
      <div className="container">
        <span className="eyebrow">
          <i />
          ต้นแบบ · ไม่แสดงบนเว็บจริง
        </span>
        <h1 style={{ fontSize: 26, margin: '10px 0 6px' }}>เทียบวิธีแสดงภาพหมุน ALPHARD 40</h1>
        <p style={{ color: 'var(--muted)', fontSize: 14, maxWidth: 720, margin: '0 0 22px' }}>
          ทั้งสองแบบใช้ภาพชุดเดียวกับบนเว็บ (ภาพตัดพื้นหลังชุดที่แก้แล้ว 32 ภาพ วางในกรอบเดียวกันตามกล้อง) ต่างกันแค่วิธีแสดงระหว่างหมุน แบบทีละภาพที่ใช้ภาพจริงล้วนคือแบบที่ใช้บนเว็บตอนนี้
        </p>
        <Alphard360Lab />
      </div>
    </section>
  );
}
