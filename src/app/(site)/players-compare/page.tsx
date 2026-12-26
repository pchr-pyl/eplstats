import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PlayersCompare } from '@/site/ui/PlayersCompare';

export const metadata: Metadata = {
  title: 'Compare Players — Premier League Player vs Player',
  description:
    'Compare any two Premier League outfield players across clubs and eras: percentile radar & pizza charts, league scatter context, career trajectories and statistical twins.',
  alternates: { canonical: '/players-compare/' },
};

export default function Page() {
  return <Suspense><PlayersCompare /></Suspense>;
}
