import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getAnalystIndex } from '@/lib/data';
import { Opta } from '@/site/ui/Opta';

export const metadata: Metadata = {
  title: 'Opta Analyst Stats — Premier League',
  description:
    'Premier League team and player statistics from The Analyst (Opta): attack, defence, possession, sequences, goalkeeping — totals and per-90 rates, sortable and filterable.',
  alternates: { canonical: '/analyst/' },
};

export default function Page() {
  return <Suspense><Opta seasons={getAnalystIndex().seasons.map((s) => s.season).sort()} /></Suspense>;
}
