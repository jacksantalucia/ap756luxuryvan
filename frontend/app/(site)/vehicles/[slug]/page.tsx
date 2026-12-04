import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import BackButton from '@/components/BackButton';
import { IconBag, IconCheck, IconNext, IconPhone, IconStar, IconUsers } from '@/components/Icons';
import SeatMap3D from '@/components/SeatMap3D';
import Van3D from '@/components/Van3D';
import { getFleet, getVehicle } from '@/lib/api';
import { baht } from '@/lib/pricing';
import { site } from '@/lib/site';
import { getSiteContent } from '@/lib/siteContent';

// Vehicles added in the CMS after the build are rendered on first visit;
// content and prices refresh every 60 seconds.
export const dynamicParams = true;
export const revalidate = 60;

export async function generateStaticParams() {
  const fleet = await getFleet();
  return fleet.map((v) => ({ slug: v.slug }));
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const v = await getVehicle(params.slug);
  return v ? { title: v.name, description: v.tagline ?? undefined } : {};
}

export default async function VehiclePage({ params }: { params: { slug: string } }) {
  const [v, content] = await Promise.all([getVehicle(params.slug), getSiteContent()]);
  if (!v) notFound();
  const phone = content.contact.phones[0] ?? site.phones[0];

  const p = v.pricing;

  return (
    <div className="vdetail">
      <section className="vhero">
        <div className="container">
          <div className="row vhero-top">
            <BackButton fallback="/#fleet" />
            {v.badge && <span className="bdg static">{v.badge}</span>}
          </div>
          <Van3D slug={v.slug} name={v.name} body={v.body_style} color={v.color} height={300} initialAngle={-35} />
        </div>
      </section>

      <section className="sheet">
        <div className="container sheet-in">
          <div className="sheet-handle" aria-hidden="true" />
          <div className="vd-grid">
            <div>
              <div className="mut small">{v.brand}</div>
              <div className="row">
                <h1 className="vd-title">{v.model}</h1>
                <span className="mut small rating">
                  {Array.from({ length: 5 }).map((_, i) => <IconStar key={i} />)} {v.rating.toFixed(1)}
                </span>
              </div>
              {v.tagline && <p className="rd small">{v.tagline}</p>}
              <p className="mut vd-desc">{v.description}</p>

              <div className="spec-grid">
                <div className="spec"><span className="mut">รุ่น</span><b className="rd">VIP</b></div>
                <div className="spec"><span className="mut"><IconUsers size={14} /> ที่นั่ง</span><b className="rd">{v.seats} คน</b></div>
                <div className="spec"><span className="mut">เกียร์</span><b className="rd">อัตโนมัติ</b></div>
                <div className="spec"><span className="mut"><IconBag size={14} /> กระเป๋า</span><b className="rd">{v.luggage} ใบ</b></div>
              </div>

              <h2 className="vd-h2">ลูกเล่นและสิ่งอำนวยความสะดวก</h2>
              <div className="chips">
                {v.amenities.map((a) => (
                  <span key={a} className="chip"><IconCheck size={14} /> {a}</span>
                ))}
              </div>

              <h2 className="vd-h2">อัตราค่าบริการ</h2>
              <div className="rate-grid">
                <div className="card rate"><span className="mut xs">เที่ยวเดียว (รวม {p.included_km} กม.)</span><b>{baht(p.base_fare)}</b><span className="mut xs">+{baht(p.price_per_km)}/กม. ต่อไป</span></div>
                <div className="card rate"><span className="mut xs">เหมาชั่วโมง (ขั้นต่ำ {p.min_hours} ชม.)</span><b>{baht(p.hourly_rate)}</b><span className="mut xs">ต่อชั่วโมง</span></div>
                <div className="card rate"><span className="mut xs">เหมารายวัน (10 ชม.)</span><b>{baht(p.daily_rate)}</b><span className="mut xs">ต่อวัน รวมน้ำมัน</span></div>
              </div>
            </div>

            <div>
              <SeatMap3D layout={v.seat_layout} seats={v.seats} />
            </div>
          </div>

          <div className="vd-cta">
            <div>
              <div className="vd-price">{baht(p.base_fare)}<span className="mut small">/เที่ยว</span></div>
              <div className="mut xs">ราคาเริ่มต้น · ประเมินราคาจริงในหน้าจอง</div>
            </div>
            <a href={`tel:${phone.tel}`} className="ib ib-lg" aria-label="โทร"><IconPhone size={22} /></a>
            <Link href={`/booking?vehicle=${v.slug}`} className="btn btn-arrow grow">
              จองรถรุ่นนี้
              <span className="btn-arrow-ico"><IconNext size={20} /></span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
