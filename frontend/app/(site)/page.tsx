import Link from 'next/link';
import { ContactPanel } from '@/components/ContactLinks';
import HeroShowcase from '@/components/HeroShowcase';
import HomeMotion from '@/components/home/HomeMotion';
import ThaiClassic from '@/components/home/ThaiClassic';
import HeroLights from '@/components/home-next/HeroLights';
import HnMotion from '@/components/home-next/HnMotion';
import Services from '@/components/home-next/Services';
import TripBar from '@/components/home-next/TripBar';
import { IconCard, IconNext, IconQr } from '@/components/Icons';
import PromoTickets from '@/components/promo/PromoTickets';
import TripStrip from '@/components/TripStrip';
import VehicleCard from '@/components/VehicleCard';
import { getI18n } from '@/lib/i18n/server';
import { fill, withVip } from '@/lib/i18n/text';
import { getFleet, getSiteContent } from '@/lib/serverData';
import { readPromo } from '@/lib/promo';
import { destinationsFrom } from '@/lib/routes';
import { site } from '@/lib/site';
import { safeHref } from '@/lib/siteContent';
import './home.css';

export default async function Home() {
  const { lang, t: { home: t, meta, price } } = getI18n();
  const [fleet, content] = await Promise.all([getFleet(lang), getSiteContent(lang)]);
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
              {/* the default headline is shown with its line break */}
              <h1>{withVip(hero.title && hero.title !== t.heroTitle.replace('\n', ' ') ? hero.title : t.heroTitle, 'hn-vip')}</h1>
              <p className="hero-sub">{hero.subtitle || t.heroSub}</p>
              <div className="hero-cta">
                <Link href="/booking" className="btn btn-arrow">
                  {t.book}
                  <span className="btn-arrow-ico"><IconNext size={20} /></span>
                </Link>
                <a href={`tel:${phone.tel}`} className="btn g">
                  {fill(t.call, { phone: phone.label })}
                </a>
              </div>
              <div className="hero-stats">
                <div><b>{fleet.length}</b><span>{t.statModels}</span></div>
                <div><b>24/7</b><span>{t.statService}</span></div>
                <div><b>4.9★</b><span>{t.statReviews}</span></div>
              </div>
            </div>
            <div className="hn-showcase">
              <HeroShowcase fleet={fleet} arrival="drive" once />
            </div>
          </div>
          <TripBar id="routes" destinations={destinations} vehicleNames={vehicleNames} />
        </div>
      </section>

      {/* SERVICES: three service cards, then the standards panel */}
      <Services fromPrice={fromPrice} />

      {/* Its marker is placed under the names of the provinces, so another language starts it afresh. */}
      <ThaiClassic key={lang} stops={content.thai_journey.scenes} />

      {/* FLEET */}
      <section id="fleet" className="section container hn-fleet">
        <div className="sec-head row">
          <div>
            <span className="eyebrow"><i /> {t.fleet}</span>
            <h2>{t.fleetTitle}</h2>
          </div>
          <Link href="/booking" className="rd small">{t.bookNow}</Link>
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
          <span className="eyebrow"><i /> {t.how}</span>
          <h2>{t.howTitle}</h2>
        </div>
        <ol className="steps">
          <li><b>1</b><div><h3>{t.step1}</h3><p className="mut small">{t.step1Text}</p></div></li>
          <li><b>2</b><div><h3>{t.step2}</h3><p className="mut small">{t.step2Text}</p></div></li>
          <li><b>3</b><div><h3>{t.step3}</h3><p className="mut small">{t.step3Text}</p></div></li>
        </ol>
        <div className="paybar card">
          <span className="mut small">{t.accepts}</span>
          <div className="paybar-items">
            <span className="paychip"><IconQr size={18} /> ThaiQR PromptPay</span>
            <span className="paychip"><IconCard size={18} /> Visa / Mastercard / JCB</span>
          </div>
        </div>
      </section>

      {/* PROMOTIONS (CMS): tickets to tear off */}
      <PromoTickets promos={content.promotions.map((p) => readPromo(p, fleet))} />

      {/* FAQ (CMS) */}
      {content.faqs.length > 0 && (
        <section id="faq" className="section container">
          <div className="sec-head">
            <span className="eyebrow"><i /> {t.faq}</span>
            <h2>{t.faqTitle}</h2>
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
        <nav className="footer-links" aria-label={t.footer}>
          <Link href="/booking">{t.footerBook}</Link>
          <Link href="/agent">{t.footerAgent}</Link>
        </nav>
        <div className="mut xs">
          © {new Date().getFullYear()} {site.name} · {meta.tagline}
        </div>
      </footer>
    </div>
  );
}
