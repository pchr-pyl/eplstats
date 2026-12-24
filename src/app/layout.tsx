import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { IBM_Plex_Sans_Thai_Looped, Trirong } from 'next/font/google';
import Script from 'next/script';
import './globals.css';
import { ThemeProvider } from '@/components/ThemeProvider';
import { I18nProvider } from '@/i18n/I18nContext';
import { FeedbackButton } from '@/components/FeedbackButton';
import { TrackView } from '@/components/TrackView';

const ibmPlex = IBM_Plex_Sans_Thai_Looped({
  variable: '--font-ibm-plex',
  weight: ['400', '500', '600', '700'],
  subsets: ['thai', 'latin'],
  display: 'swap',
});

const trirong = Trirong({
  variable: '--font-trirong',
  weight: ['500', '600', '700'],
  subsets: ['thai', 'latin'],
  display: 'swap',
});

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
      className={`${ibmPlex.variable} ${trirong.variable} antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-bg text-primary font-body">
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
            <a
              href="#main-content"
              className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-white"
            >
              Skip to main content
            </a>
            <div id="main-content" tabIndex={-1} className="outline-none">
              {children}
            </div>
            <footer className="border-t border-border bg-surface/80 px-4 py-4 text-xs text-muted sm:px-6 lg:px-10">
              <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
                <span>EPL Stats — Premier League analytics (2014–2027) · Asia/Bangkok (UTC+7)</span>
                <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-4">
                  <Link href="/" className="hover:text-primary">Home</Link>
                  <Link href="/insights/" className="hover:text-primary">Insights</Link>
                  <Link href="/analyst/" className="hover:text-primary">Analyst</Link>
                  <Link href="/clubs-compare/" className="hover:text-primary">Clubs Compare</Link>
                  <Link href="/europe/" className="hover:text-primary">Europe</Link>
                  <Link href="/tactical-board/" className="hover:text-primary">Tactical Board</Link>
                </nav>
              </div>
            </footer>
            <FeedbackButton />
            <TrackView />
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
