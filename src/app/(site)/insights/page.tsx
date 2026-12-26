import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Insights } from '@/site/ui/Insights';

export const metadata: Metadata = {
  title: 'Premier League Insights',
  description:
    'Weekly EPL insights: 20-club attack vs defense power quadrant, points races, xG finishing luck, goal timing distribution, drama index, home/away splits and 38-game projections.',
  alternates: { canonical: '/insights/' },
};

export default function Page() {
  return <Suspense><Insights /></Suspense>;
}
