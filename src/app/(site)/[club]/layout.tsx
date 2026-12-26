import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getClubIndex } from '@/lib/data';
import { BASE_OG } from '@/lib/seo';
import { getClubData, plClubs } from '@/site/lib/data';
import { ClubFrame } from '@/site/ui/club/Section';

export const dynamicParams = false;

export function generateStaticParams() {
  return getClubIndex().map((c) => ({ club: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ club: string }>;
}): Promise<Metadata> {
  const { club } = await params;
  const entry = getClubIndex().find((c) => c.slug === club);
  if (!entry) return {};
  const title = `${entry.name} — Stats, xG, Wages & Managers`;
  const description = `${entry.name} Premier League analytics: season-by-season results, goals, xG/xGA, goalkeeping, squad wages, match logs and manager records since 2014.`;
  return {
    title: {
      default: title,
      template: '%s — EPL Stats',
    },
    description,
    alternates: { canonical: `/${club}/` },
    openGraph: { ...BASE_OG, title, description },
    icons: { icon: `/logos/${club}.png`, apple: `/logos/${club}.png` },
  };
}

export default async function ClubLayout({ children, params }: { children: React.ReactNode; params: Promise<{ club: string }> }) {
  const { club } = await params;
  const entry = getClubIndex().find((c) => c.slug === club);
  if (!entry) notFound();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'SportsTeam',
            name: entry.name,
            sport: 'Soccer',
            url: `https://eplstats.pages.dev/${club}/`,
            logo: `https://eplstats.pages.dev/logos/${club}.png`,
            memberOf: {
              '@type': 'SportsLeague',
              name: 'Premier League',
            },
          }),
        }}
      />
      <ClubFrame slug={club} data={plClubs().some((c) => c.slug === club) ? getClubData(club) : null}>{children}</ClubFrame>
    </>
  );
}
