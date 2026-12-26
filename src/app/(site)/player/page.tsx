import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PlayerView } from '@/site/ui/PlayerView';

// One static page serves every player through the query string, so there is no single address to index.
export const metadata: Metadata = {
  title: 'Player',
  description: 'Premier League player season: goals, assists, shots, percentiles and match log.',
  robots: { index: false, follow: true },
  alternates: { canonical: null },
};

export default function Page() {
  return <Suspense><PlayerView /></Suspense>;
}
