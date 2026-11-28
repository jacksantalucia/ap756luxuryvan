import type { Metadata, Viewport } from 'next';
import { Prompt } from 'next/font/google';
import './driver.css';

const prompt = Prompt({ subsets: ['thai', 'latin'], weight: ['400', '500', '600', '700'], display: 'swap', variable: '--font-prompt' });

export const metadata: Metadata = {
  title: { default: 'AP756 Driver', template: '%s | AP756 Driver' },
  robots: { index: false, follow: false },
  manifest: '/driver.webmanifest',
  icons: { icon: '/favicon.svg', apple: '/favicon.svg' },
  appleWebApp: { capable: true, title: 'AP756 Driver', statusBarStyle: 'black-translucent' },
};

export const viewport: Viewport = { themeColor: '#c8102e', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

/** Separate root layout for the Driver Portal (mobile-first, red & white). */
export default function DriverRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={prompt.variable}>
      <body className="drv">{children}</body>
    </html>
  );
}
