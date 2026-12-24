import type { Metadata } from 'next';
import { getClubIndex } from './data';

export const BASE_OG: NonNullable<Metadata['openGraph']> = {
  siteName: 'EPL Stats',
  type: 'website',
  locale: 'en_US',
  alternateLocale: 'th_TH',
  images: [
    {
      url: '/og.png',
      width: 1200,
      height: 630,
      alt: 'EPL Stats — Premier League club analytics',
    },
  ],
};

export function tabMeta(
  clubSlug: string,
  tab: string,
  path: string,
  what: string,
): Metadata {
  const entry = getClubIndex().find((c) => c.slug === clubSlug);
  if (!entry) return {};
  const title = `${entry.name} ${tab}`;
  const description = `${entry.name} ${what} — season-by-season Premier League data since 2014.`;
  return {
    title,
    description,
    alternates: { canonical: `/${clubSlug}/${path}/` },
    openGraph: { ...BASE_OG, title, description },
  };
}
