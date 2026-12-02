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

export const viewport: Viewport = { themeColor: '#0b0608', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

// Applies the saved glass theme before first paint (dark by default).
const THEME_SCRIPT = `try{var t=localStorage.getItem('ap756-drv-theme');document.documentElement.dataset.drvTheme=t==='light'?'light':'dark'}catch(e){}`;

/** Separate root layout for the Driver Portal (mobile-first, frosted glass, dark by default). */
export default function DriverRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={prompt.variable} data-drv-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="drv">{children}</body>
    </html>
  );
}
