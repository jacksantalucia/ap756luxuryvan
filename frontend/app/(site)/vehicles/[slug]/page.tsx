import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import BackButton from '@/components/BackButton';
import { IconBag, IconCheck, IconNext, IconPhone, IconStar, IconUsers } from '@/components/Icons';
import SeatMap3D from '@/components/SeatMap3D';
import Van3D from '@/components/Van3D';
import { getI18n } from '@/lib/i18n/server';
import { fill } from '@/lib/i18n/text';
import { getSiteContent, getVehicle } from '@/lib/serverData';
import { baht } from '@/lib/pricing';
import { site } from '@/lib/site';

// Rendered per visit, because the language is in a cookie. The data behind it is kept for 60 seconds (lib/serverData.ts).
export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const v = await getVehicle(params.slug, getI18n().lang);
  return v ? { title: v.name, description: v.tagline ?? undefined } : {};
}

export default async function VehiclePage({ params }: { params: { slug: string } }) {
  const { lang, t: { vehicle: t } } = getI18n();
  const [v, content] = await Promise.all([getVehicle(params.slug, lang), getSiteContent(lang)]);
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
                <div className="spec"><span className="mut">{t.class}</span><b className="rd">VIP</b></div>
                <div className="spec"><span className="mut"><IconUsers size={14} /> {t.seatsLabel}</span><b className="rd">{fill(t.seatsValue, { n: v.seats })}</b></div>
                <div className="spec"><span className="mut">{t.gearbox}</span><b className="rd">{t.automatic}</b></div>
                <div className="spec"><span className="mut"><IconBag size={14} /> {t.luggage}</span><b className="rd">{fill(t.luggageValue, { n: v.luggage })}</b></div>
              </div>

              <h2 className="vd-h2">{t.amenities}</h2>
              <div className="chips">
                {v.amenities.map((a) => (
                  <span key={a} className="chip"><IconCheck size={14} /> {a}</span>
                ))}
              </div>

              <h2 className="vd-h2">{t.rates}</h2>
              <div className="rate-grid">
                <div className="card rate"><span className="mut xs">{fill(t.transfer, { n: p.included_km })}</span><b>{baht(p.base_fare)}</b><span className="mut xs">{fill(t.transferExtra, { price: baht(p.price_per_km) })}</span></div>
                <div className="card rate"><span className="mut xs">{fill(t.hourly, { n: p.min_hours })}</span><b>{baht(p.hourly_rate)}</b><span className="mut xs">{t.perHour}</span></div>
                <div className="card rate"><span className="mut xs">{t.daily}</span><b>{baht(p.daily_rate)}</b><span className="mut xs">{t.perDay}</span></div>
              </div>
            </div>

            <div>
              <SeatMap3D layout={v.seat_layout} seats={v.seats} />
            </div>
          </div>

          <div className="vd-cta">
            <div>
              <div className="vd-price">{baht(p.base_fare)}<span className="mut small">{t.trip}</span></div>
              <div className="mut xs">{t.fromNote}</div>
            </div>
            <a href={`tel:${phone.tel}`} className="ib ib-lg" aria-label={t.call}><IconPhone size={22} /></a>
            <Link href={`/booking?vehicle=${v.slug}`} className="btn btn-arrow grow">
              {t.book}
              <span className="btn-arrow-ico"><IconNext size={20} /></span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
