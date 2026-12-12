import type { Metadata, Viewport } from 'next';
import { Prompt } from 'next/font/google';
import { AgentRefCapture } from '@/components/AgentRefCapture';
import { NavTracker } from '@/components/BackButton';
import { ContactFab } from '@/components/ContactLinks';
import Header from '@/components/Header';
import { TabBar } from '@/components/Nav';
import { SiteProvider } from '@/components/SiteContext';
import { site } from '@/lib/site';
import { getSiteContent } from '@/lib/siteContent';
import './globals.css';

const prompt = Prompt({
  subsets: ['thai', 'latin'],
  weight: ['300', '400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-prompt',
});

export const metadata: Metadata = {
  title: { default: `${site.name} | ${site.tagline}`, template: `%s | ${site.name}` },
  description: site.description,
  icons: { icon: '/favicon.svg' },
  openGraph: { title: site.name, description: site.description, locale: 'th_TH', type: 'website' },
};

export const viewport: Viewport = {
  themeColor: '#0d0d10',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const content = await getSiteContent();
  return (
    <html lang="th" className={prompt.variable}>
      <body>
        <SiteProvider contact={content.contact}>
          <NavTracker />
          <AgentRefCapture />
          <Header />
          <main className="main">{children}</main>
          <ContactFab />
          <TabBar />
        </SiteProvider>
      </body>
    </html>
  );
}
