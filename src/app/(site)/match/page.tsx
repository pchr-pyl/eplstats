import type { Metadata } from 'next';
import { Suspense } from 'react';
import { MatchView } from '@/site/ui/MatchView';

// One static page serves every match through the query string, so there is no single address to index.
export const metadata: Metadata = {
  title: 'Match',
  description: 'Premier League match detail: line-ups, goals, shots, passing and team stats.',
  robots: { index: false, follow: true },
  alternates: { canonical: null },
};

export default function Page() {
  return <Suspense><MatchView /></Suspense>;
}
