import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ClubsCompare } from '@/site/ui/ClubsCompare';

export const metadata: Metadata = {
  title: 'Compare Clubs — Head-to-Head Stats & Squad Costs',
  description:
    'Compare Premier League clubs side by side: points, goals (GF/GA/GD), shots on target (SoT/SoTA), xG trends, wage bills, average squad age and top earners.',
  alternates: { canonical: '/clubs-compare/' },
};

export default function Page() {
  return <Suspense><ClubsCompare /></Suspense>;
}
