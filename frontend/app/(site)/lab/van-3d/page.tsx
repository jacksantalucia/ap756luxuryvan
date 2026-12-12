import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Metadata } from 'next';
import Van3D from '@/components/Van3D';
import VanModel3D from '@/components/VanModel3D';

// Prototype page for comparing a real-time 3D model with the photo 360°. Not linked, not indexed.
export const metadata: Metadata = {
  title: 'ต้นแบบโมเดล 3D',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

const MODEL = '/models/alphard-40.glb';

export default function Van3DLabPage() {
  // Drop a real model at public/models/alphard-40.glb and it is used instead of the stand-in.
  const hasModel = existsSync(join(process.cwd(), 'public', MODEL));
  return (
    <section style={{ padding: '96px 0 64px' }}>
      <div className="container">
        <span className="eyebrow">
          <i />
          ต้นแบบ · ไม่แสดงบนเว็บจริง
        </span>
        <h1 style={{ fontSize: 26, margin: '10px 0 6px' }}>โมเดล 3D เทียบกับภาพถ่าย 360°</h1>
        <p style={{ color: 'var(--muted)', fontSize: 14, maxWidth: 720, margin: '0 0 22px' }}>
          {hasModel
            ? 'ด้านบนคือโมเดล 3D จากไฟล์ alphard-40.glb ลากหมุน ซูม และเปลี่ยนสีได้'
            : 'ด้านบนคือรถตัวอย่างที่ขึ้นรูปด้วยโค้ด (ยังไม่ใช่ Alphard จริง) ไว้ลองความลื่น การลากหมุน การซูม และการเปลี่ยนสี พอได้ไฟล์โมเดลจริง (.glb) วางไว้ที่ public/models/alphard-40.glb หน้านี้จะใช้ไฟล์นั้นแทนอัตโนมัติ'}
        </p>

        <h2 style={{ fontSize: 16, margin: '0 0 10px' }}>โมเดล 3D (เรนเดอร์สด)</h2>
        <VanModel3D src={hasModel ? MODEL : undefined} height={420} showFps />

        <h2 style={{ fontSize: 16, margin: '28px 0 10px' }}>ภาพถ่าย 360° (ที่ใช้อยู่ตอนนี้)</h2>
        <Van3D slug="toyota-alphard-40" height={420} />
      </div>
    </section>
  );
}
