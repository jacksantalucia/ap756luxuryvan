import type { Metadata } from 'next';
import Bento from '@/components/home-next/Bento';
import Services from '@/components/home-next/Services';
import { getFleet } from '@/lib/api';
import '../../home.css';

// Before/after of the "บริการและมาตรฐาน" homepage section: the new one (now on the homepage)
// above, the bento it replaced underneath. Not linked, not indexed.
export const metadata: Metadata = {
  title: 'เทียบส่วนบริการและมาตรฐาน',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

export default async function ServicesNextLab() {
  const fleet = await getFleet();
  const fromPrice = fleet.length ? Math.min(...fleet.map((v) => v.pricing.base_fare)) : 0;

  return (
    <div className="hn-home">
      <div className="container" style={{ paddingTop: 24 }}>
        <span className="eyebrow">
          <i />
          หน้าเทียบ · ไม่ได้ลิงก์จากเว็บ
        </span>
        <p style={{ color: 'var(--muted)', fontSize: 14, maxWidth: 720, margin: '8px 0 0' }}>
          ส่วน &ldquo;บริการและมาตรฐาน&rdquo; แบบใหม่ที่ใช้บนหน้าแรกแล้ว กับแบบเดิมด้านล่างไว้เทียบ
        </p>
      </div>

      <Services fromPrice={fromPrice} />

      <section className="section container" style={{ marginTop: 40, borderTop: '1px dashed var(--line-2)' }}>
        <div className="sec-head">
          <span className="eyebrow"><i /> แบบเดิม (ไว้เทียบ)</span>
          <h2>ทุกการเดินทาง ระดับ VIP</h2>
        </div>
        <Bento fromPrice={fromPrice} />
      </section>
    </div>
  );
}
