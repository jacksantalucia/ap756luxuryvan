import type { Metadata } from 'next';
import Film from '@/components/film/Film';
import { filmCar } from '@/components/film/scenes';
import { destinationsFrom } from '@/lib/routes';
import { getFleet, getSiteContent } from '@/lib/serverData';
import { site } from '@/lib/site';
import './film.css';

// Lab: a landing page told as a car film the visitor scrolls through, on live CMS/API data.
// Not linked, not indexed; the real homepage is unchanged.
export const metadata: Metadata = {
  title: 'ต้นแบบหน้าแรกแบบภาพยนตร์',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

export default async function FilmLab() {
  const [fleet, content] = await Promise.all([getFleet(), getSiteContent()]);
  const vehicles = fleet.filter((v) => filmCar(v));
  // The newest model opens the film.
  vehicles.sort((a, b) => Number(b.slug === 'toyota-alphard-40') - Number(a.slug === 'toyota-alphard-40'));
  return (
    <Film
      vehicles={vehicles}
      title={content.hero.title ?? site.tagline}
      subtitle={content.hero.subtitle ?? null}
      destinations={destinationsFrom(content.thai_journey.scenes)}
      phone={content.contact.phones[0] ?? site.phones[0]}
      lineUrl={content.contact.line_url}
    />
  );
}
