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

export const viewport: Viewport = { themeColor: '#0b0608', width: 'device-width', initialScale: 1 };

// Applies the saved glass theme before first paint (dark by default), so the page never flashes the wrong theme.
const THEME_SCRIPT = `try{var t=localStorage.getItem('ap756-admin-theme');document.documentElement.dataset.adminTheme=t==='light'?'light':'dark'}catch(e){}`;

/** Separate root layout: the back office never loads the public site's dark theme. */
export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={prompt.variable} data-admin-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="adm">{children}</body>
    </html>
  );
}
