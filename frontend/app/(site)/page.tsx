import Link from 'next/link';
import { ContactPanel } from '@/components/ContactLinks';
import HeroShowcase from '@/components/HeroShowcase';
import HomeMotion from '@/components/home/HomeMotion';
import ThaiJourney from '@/components/home/ThaiJourney';
import {
  IconBriefcase,
  IconCard,
  IconNext,
  IconPalm,
  IconPlane,
  IconQr,
  IconShield,
  IconSmile,
  IconSparkle,
  IconTag,
} from '@/components/Icons';
import TiltCard from '@/components/TiltCard';
import VehicleCard from '@/components/VehicleCard';
import { getFleet } from '@/lib/api';
import { site } from '@/lib/site';
import { getSiteContent, safeHref } from '@/lib/siteContent';

export default async function Home() {
  const [fleet, content] = await Promise.all([getFleet(), getSiteContent()]);
  const phone = content.contact.phones[0] ?? site.phones[0];
  const hero = content.hero;

  const services = [
    { key: 'airport', icon: <IconPlane size={26} />, title: 'รับส่งสนามบิน', desc: 'สุวรรณภูมิ ดอนเมือง อู่ตะเภา ติดตามเที่ยวบิน รอรับพร้อมป้ายชื่อ' },
    { key: 'business', icon: <IconBriefcase size={26} />, title: 'งานธุรกิจ', desc: 'รับรองลูกค้า VIP ประชุม สัมมนา ดูงาน ตรงเวลา ภาพลักษณ์มืออาชีพ' },
    { key: 'private', icon: <IconPalm size={26} />, title: 'ทริปส่วนตัว', desc: 'เที่ยวต่างจังหวัด ครอบครัว ทริปกอล์ฟ เหมารายวัน ไปได้ทั่วไทย' },
  ];

  const why = [
    { icon: <IconSparkle size={24} />, title: 'รถสะอาด ดูแลดี', desc: 'ทำความสะอาดและฆ่าเชื้อทุกเที่ยว เช็กสภาพตามระยะ' },
    { icon: <IconSmile size={24} />, title: 'คนขับสุภาพ', desc: 'แต่งกายเรียบร้อย บริการด้วยใจ ชำนาญเส้นทาง' },
    { icon: <IconShield size={24} />, title: 'ขับขี่ปลอดภัย', desc: 'ประกันภัยชั้น 1 ติดตาม GPS ตลอดการเดินทาง' },
    { icon: <IconTag size={24} />, title: 'ราคาเป็นมิตร', desc: 'ประเมินราคาอัตโนมัติ โปร่งใส ไม่มีค่าใช้จ่ายแอบแฝง' },
  ];

  return (
    <>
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

      {/* HERO */}
      <section className="hero">
        <div className="hero-bg" aria-hidden="true" />
        <div className="container hero-in">
          <div className="hero-copy">
            <span className="eyebrow">
              <i /> {hero.eyebrow || 'VIP VAN WITH CHAUFFEUR'}
            </span>
            {hero.title && hero.title !== 'เช่ารถตู้ VIP พร้อมคนขับ' ? (
              <h1>
                {hero.title.split(/(VIP)/).map((part, i) => (part === 'VIP' ? <span key={i} className="grad">VIP</span> : part))}
              </h1>
            ) : (
              <h1>
                เช่ารถตู้ <span className="grad">VIP</span>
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
          <HeroShowcase fleet={fleet} />
        </div>
      </section>

      {/* SERVICES */}
      <section id="services" className="section container">
        <div className="sec-head">
          <span className="eyebrow"><i /> บริการของเรา</span>
          <h2>เดินทางอย่างมีระดับ ทุกโอกาส</h2>
        </div>
        <div className="grid-3">
          {services.map((s) => (
            <TiltCard key={s.key}>
              <Link href={`/booking?service=${s.key}`} className="card svc">
                <span className="svc-ico">{s.icon}</span>
                <h3>{s.title}</h3>
                <p className="mut">{s.desc}</p>
                <span className="rd small svc-link">
                  จองบริการนี้ <IconNext size={14} />
                </span>
              </Link>
            </TiltCard>
          ))}
        </div>
      </section>

      {/* ROAD TRIP: pinned scroll band through the province scenes chosen in the CMS */}
      <ThaiJourney stops={content.thai_journey.scenes} />

      {/* FLEET */}
      <section id="fleet" className="section container">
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

      {/* WHY */}
      <section id="why" className="section container">
        <div className="why card">
          <div className="sec-head">
            <span className="eyebrow"><i /> ทำไมต้อง AP756</span>
            <h2>มาตรฐานบริการระดับ VIP</h2>
          </div>
          <div className="grid-4">
            {why.map((w) => (
              <div key={w.title} className="why-item">
                <span className="why-ico">{w.icon}</span>
                <div>
                  <b>{w.title}</b>
                  <p className="mut small">{w.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* HOW */}
      <section className="section container">
        <div className="sec-head">
          <span className="eyebrow"><i /> จองง่ายใน 3 ขั้นตอน</span>
          <h2>จองออนไลน์ รู้ราคาทันที</h2>
        </div>
        <ol className="steps">
          <li><b>1</b><div><h3>กรอกเส้นทางและเวลา</h3><p className="mut small">พิมพ์ที่อยู่ หรือวางลิงก์ปักหมุดจาก Google Maps</p></div></li>
          <li><b>2</b><div><h3>เลือกรถ ดูราคาอัตโนมัติ</h3><p className="mut small">ระบบคำนวณราคาตามระยะทาง เวลา และรุ่นรถ</p></div></li>
          <li><b>3</b><div><h3>ชำระเงินผ่าน BEAM</h3><p className="mut small">ThaiQR พร้อมเพย์ หรือบัตรเครดิต/เดบิต ปลอดภัย</p></div></li>
        </ol>
        <div className="paybar card">
          <span className="mut small">รองรับการชำระเงิน</span>
          <div className="paybar-items">
            <span className="paychip"><IconQr size={18} /> ThaiQR PromptPay</span>
            <span className="paychip"><IconCard size={18} /> Visa / Mastercard / JCB</span>
            <span className="paychip beam">BEAM</span>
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

      {/* CONTACT */}
      <section id="contact" className="section container">
        <ContactPanel />
      </section>

      <HomeMotion />

      <footer className="footer container">
        <nav className="footer-links" aria-label="ลิงก์ท้ายเว็บ">
          <Link href="/booking">จองรถตู้</Link>
          <Link href="/agent">ร่วมเป็น Agent</Link>
        </nav>
        <div className="mut xs">
          © {new Date().getFullYear()} {site.name} · {site.tagline}
        </div>
      </footer>
    </>
  );
}
