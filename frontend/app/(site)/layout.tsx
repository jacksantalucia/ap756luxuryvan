import type { Metadata, Viewport } from 'next';
import { Krona_One, Prompt } from 'next/font/google';
import { AgentRefCapture } from '@/components/AgentRefCapture';
import { NavTracker } from '@/components/BackButton';
import { ContactFab } from '@/components/ContactLinks';
import Header from '@/components/Header';
import { TabBar } from '@/components/Nav';
import { SiteProvider } from '@/components/SiteContext';
import { I18nProvider } from '@/lib/i18n/client';
import { LANG_INFO } from '@/lib/i18n/config';
import { clientText, getI18n } from '@/lib/i18n/server';
import { site } from '@/lib/site';
import { getSiteContent } from '@/lib/serverData';
import './globals.css';

const prompt = Prompt({
  subsets: ['thai', 'latin'],
  weight: ['300', '400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-prompt',
});

// Wide badge lettering for "VIP" in the homepage headline.
const krona = Krona_One({ subsets: ['latin'], weight: '400', display: 'swap', variable: '--font-krona' });

export function generateMetadata(): Metadata {
  const { lang, t } = getI18n();
  return {
    title: { default: `${site.name} | ${t.meta.tagline}`, template: `%s | ${site.name}` },
    description: t.meta.description,
    icons: { icon: '/favicon.svg' },
    openGraph: { title: site.name, description: t.meta.description, locale: LANG_INFO[lang].og, type: 'website' },
  };
}

export const viewport: Viewport = {
  themeColor: '#0d0d10',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { lang, t } = getI18n();
  const content = await getSiteContent(lang);
  return (
    <html lang={LANG_INFO[lang].html} className={`${prompt.variable} ${krona.variable}`}>
      <body>
        <I18nProvider lang={lang} t={clientText(t)}>
          <SiteProvider contact={content.contact}>
            <NavTracker />
            <AgentRefCapture />
            <Header />
            <main className="main">{children}</main>
            <ContactFab />
            <TabBar />
          </SiteProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
