import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Board } from '@/site/ui/Board';

export const metadata: Metadata = {
  title: 'Tactical Board & Match Analyzer',
  description:
    'Interactive Premier League Football Tactical Board: real club squads, formations, drawing tools, multi-scene animations, project storage and PNG/SVG/Video export.',
  alternates: { canonical: '/tactical-board/' },
};

export default function Page() {
  return <Suspense><Board /></Suspense>;
}
