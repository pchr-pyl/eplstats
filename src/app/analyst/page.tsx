import type { Metadata } from 'next';
import { AppHeader } from '@/components/AppHeader';
import { AnalystClient } from '@/components/analyst/AnalystClient';
import { getAnalystIndex } from '@/lib/data';

export const metadata: Metadata = {
  title: 'Opta Analyst Stats — Premier League',
  description:
    'Premier League team and player statistics from The Analyst (Opta): attack, defence, possession, sequences, goalkeeping — totals and per-90 rates, sortable and filterable.',
  alternates: { canonical: '/analyst/' },
};

export default function AnalystPage() {
  return (
    <div className="hero-glow relative flex min-h-screen flex-col bg-bg">
      <AppHeader />
      <AnalystClient seasons={getAnalystIndex().seasons} />
    </div>
  );
}
