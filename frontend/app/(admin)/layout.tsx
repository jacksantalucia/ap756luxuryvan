import type { Metadata, Viewport } from 'next';
import { Prompt } from 'next/font/google';
import './admin.css';

const prompt = Prompt({
  subsets: ['thai', 'latin'],
  weight: ['300', '400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-prompt',
});

export const metadata: Metadata = {
  title: { default: 'AP756 Back Office', template: '%s | AP756 Back Office' },
  robots: { index: false, follow: false },
  icons: { icon: '/favicon.svg' },
};

export const viewport: Viewport = { themeColor: '#ffffff', width: 'device-width', initialScale: 1 };

/** Separate root layout: the back office never loads the public site's dark theme. */
export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={prompt.variable}>
      <body className="adm">{children}</body>
    </html>
  );
}
