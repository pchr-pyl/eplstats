import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import './globals.css';
import { ThemeProvider } from '@/components/ThemeProvider';
import { I18nProvider } from '@/i18n/I18nContext';
import { TrackView } from '@/components/TrackView';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  metadataBase: new URL('https://eplstats.pages.dev'),
  title: {
    default: 'EPL Stats — Premier League Club Analytics',
    template: '%s — EPL Stats',
  },
  description:
    'Free Premier League analytics: season-by-season goals, xG/xGA, goalkeeping, squad wages, manager eras and match logs for every PL club since 2014.',
  openGraph: {
    siteName: 'EPL Stats',
    type: 'website',
    locale: 'en_US',
    alternateLocale: 'th_TH',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'EPL Stats — Premier League club analytics' }],
  },
  twitter: { card: 'summary_large_image' },
};

const themeInitScript = `
  (function() {
    try {
      var theme = localStorage.getItem('mu-theme');
      if (theme !== 'dark' && theme !== 'light') {
        theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      }
      document.documentElement.dataset.theme = theme;
    } catch (e) {}
  })();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      data-theme="light"
      className="antialiased"
      suppressHydrationWarning
    >
      <body>
        <Script
          id="theme-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: themeInitScript }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'WebSite',
              name: 'EPL Stats',
              url: 'https://eplstats.pages.dev',
              description:
                'Free Premier League analytics: goals, xG, defense, squad wages, managers and match logs for every PL club since 2014.',
              inLanguage: ['en', 'th'],
            }),
          }}
        />
        <ThemeProvider>
          <I18nProvider>
            {children}
            <TrackView />
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
