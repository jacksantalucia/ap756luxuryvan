import Link from 'next/link';
import { ContactPanel } from '@/components/ContactLinks';
import HeroShowcase from '@/components/HeroShowcase';
import HomeMotion from '@/components/home/HomeMotion';
import ThaiJourney from '@/components/home/ThaiJourney';
import Bento from '@/components/home-next/Bento';
import HeroLights from '@/components/home-next/HeroLights';
import HnMotion from '@/components/home-next/HnMotion';
import RouteMap3D from '@/components/home-next/RouteMap3D';
import TripBar from '@/components/home-next/TripBar';
import { IconCard, IconNext, IconQr } from '@/components/Icons';
import TripStrip from '@/components/TripStrip';
import VehicleCard from '@/components/VehicleCard';
import { getFleet } from '@/lib/api';
import { destinationsFrom } from '@/lib/routes';
import { site } from '@/lib/site';
import { getSiteContent, safeHref } from '@/lib/siteContent';
import './home.css';

export default async function Home() {
  const [fleet, content] = await Promise.all([getFleet(), getSiteContent()]);
  const phone = content.contact.phones[0] ?? site.phones[0];
  const hero = content.hero;
  const destinations = destinationsFrom(content.thai_journey.scenes);
  const vehicleNames = Object.fromEntries(fleet.map((v) => [v.slug, v.model]));
  const fromPrice = fleet.length ? Math.min(...fleet.map((v) => v.pricing.base_fare)) : 0;

  return (
    <div className="hn-home">
      {/* ANNOUNCEMENTS (CMS) */}
      {content.announcements.length > 0 && (
        <div className="announce">
          {content.announcements.slice(0, 2).map((a) => {
            const href = safeHref(a.link_url);
            const inner = (
              <>
                <b>{a.title}</b>
                {a.body && <span> {a.body}</span>}
                {href && <span className="announce-go"> <IconNext size={14} /></span>}
              </>
            );
            return href ? (
              <Link key={a.id} href={href} className="announce-item container">{inner}</Link>
            ) : (
              <div key={a.id} className="announce-item container">{inner}</div>
            );
          })}
        </div>
      )}

      {/* HERO: night road + trip bar */}
      <section className="hero hn-hero">
        <div className="hero-bg" aria-hidden="true">
          <HeroLights bangkok />
        </div>
        <div className="container hn-hero-in">
          <TripStrip />
          <div className="hero-in">
            <div className="hero-copy">
              <span className="eyebrow">
                <i /> {hero.eyebrow || 'VIP VAN WITH CHAUFFEUR'}
              </span>
              {hero.title && hero.title !== 'เช่ารถตู้ VIP พร้อมคนขับ' ? (
                <h1>
                  {hero.title.split(/(VIP)/).map((part, i) => (part === 'VIP' ? <span key={i} className="hn-vip">VIP</span> : part))}
                </h1>
              ) : (
                <h1>
                  เช่ารถตู้ <span className="hn-vip">VIP</span>
                  <br />
                  พร้อมคนขับ
                </h1>
              )}
              <p className="hero-sub">
                {hero.subtitle || 'รับส่งสนามบิน งานธุรกิจ และทริปส่วนตัว รถสะอาด ดูแลดี คนขับสุภาพ ขับขี่ปลอดภัย ราคาเป็นมิตร'}
              </p>
              <div className="hero-cta">
                <Link href="/booking" className="btn btn-arrow">
                  จองรถตู้ตอนนี้
                  <span className="btn-arrow-ico"><IconNext size={20} /></span>
                </Link>
                <a href={`tel:${phone.tel}`} className="btn g">
                  โทร {phone.label}
                </a>
              </div>
              <div className="hero-stats">
                <div><b>{fleet.length}</b><span>รุ่นรถ VIP</span></div>
                <div><b>24/7</b><span>บริการตลอดวัน</span></div>
                <div><b>4.9★</b><span>รีวิวลูกค้า</span></div>
              </div>
            </div>
            <div className="hn-showcase">
              <HeroShowcase fleet={fleet} />
            </div>
          </div>
          <TripBar destinations={destinations} vehicleNames={vehicleNames} />
        </div>
      </section>

      {/* SERVICES + WHY as one bento grid */}
      <section id="services" className="section container">
        <div className="sec-head">
          <span className="eyebrow"><i /> บริการและมาตรฐาน</span>
          <h2>ทุกการเดินทาง ระดับ VIP</h2>
        </div>
        <Bento fromPrice={fromPrice} />
      </section>

      {/* ROUTE MAP */}
      {destinations.length > 0 && (
        <section id="routes" className="section container">
          <div className="sec-head">
            <span className="eyebrow"><i /> ไปได้ทั่วไทย</span>
            <h2>เลือกปลายทาง รู้ราคาทันที</h2>
          </div>
          <RouteMap3D destinations={destinations} vehicleNames={vehicleNames} />
        </section>
      )}

      <ThaiJourney stops={content.thai_journey.scenes} />

      {/* FLEET */}
      <section id="fleet" className="section container hn-fleet">
        <div className="sec-head row">
          <div>
            <span className="eyebrow"><i /> รถของเรา</span>
            <h2>เลือกรถตู้ VIP ที่ใช่</h2>
          </div>
          <Link href="/booking" className="rd small">จองเลย →</Link>
        </div>
        <div className="grid-fleet">
          {fleet.map((v, i) => (
            <VehicleCard key={v.slug} v={v} angle={-24 - i * 6} />
          ))}
        </div>
      </section>

      {/* HOW */}
      <section className="section container hn-how">
        <div className="sec-head">
          <span className="eyebrow"><i /> จองง่ายใน 3 ขั้นตอน</span>
          <h2>จองออนไลน์ รู้ราคาทันที</h2>
        </div>
        <ol className="steps">
          <li><b>1</b><div><h3>กรอกเส้นทางและเวลา</h3><p className="mut small">พิมพ์ที่อยู่ หรือวางลิงก์ปักหมุดจาก Google Maps</p></div></li>
          <li><b>2</b><div><h3>เลือกรถ ดูราคาอัตโนมัติ</h3><p className="mut small">ระบบคำนวณราคาตามระยะทาง เวลา และรุ่นรถ</p></div></li>
          <li><b>3</b><div><h3>ชำระเงินออนไลน์</h3><p className="mut small">ThaiQR พร้อมเพย์ หรือบัตรเครดิต/เดบิต ปลอดภัย</p></div></li>
        </ol>
        <div className="paybar card">
          <span className="mut small">รองรับการชำระเงิน</span>
          <div className="paybar-items">
            <span className="paychip"><IconQr size={18} /> ThaiQR PromptPay</span>
            <span className="paychip"><IconCard size={18} /> Visa / Mastercard / JCB</span>
          </div>
        </div>
      </section>

      {/* PROMOTIONS (CMS) */}
      {content.promotions.length > 0 && (
        <section className="section container">
          <div className="sec-head">
            <span className="eyebrow"><i /> โปรโมชั่น</span>
            <h2>ข้อเสนอพิเศษ</h2>
          </div>
          <div className="grid-3">
            {content.promotions.map((p) => {
              const href = safeHref(p.link_url) ?? '/booking';
              return (
                <Link key={p.id} href={href} className="card promo">
                  {p.image_url && safeHref(p.image_url) && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={safeHref(p.image_url)} alt="" className="promo-img" loading="lazy" />
                  )}
                  <h3>{p.title}</h3>
                  {p.body && <p className="mut small">{p.body}</p>}
                  <span className="rd small svc-link">ดูรายละเอียด <IconNext size={14} /></span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* FAQ (CMS) */}
      {content.faqs.length > 0 && (
        <section id="faq" className="section container">
          <div className="sec-head">
            <span className="eyebrow"><i /> คำถามที่พบบ่อย</span>
            <h2>มีคำถาม? เรามีคำตอบ</h2>
          </div>
          <div className="faq">
            {content.faqs.map((f) => (
              <details key={f.id} className="card faq-item">
                <summary>{f.title}</summary>
                {f.body && <p className="mut">{f.body}</p>}
              </details>
            ))}
          </div>
        </section>
      )}

      <section id="contact" className="section container">
        <ContactPanel />
      </section>

      <HomeMotion />
      <HnMotion />

      <footer className="footer container">
        <nav className="footer-links" aria-label="ลิงก์ท้ายเว็บ">
          <Link href="/booking">จองรถตู้</Link>
          <Link href="/agent">ร่วมเป็น Agent</Link>
        </nav>
        <div className="mut xs">
          © {new Date().getFullYear()} {site.name} · {site.tagline}
        </div>
      </footer>
    </div>
  );
}
