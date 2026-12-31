import type { Metadata } from 'next';
import { getRecap2026Data } from '@/site/lib/recap2026';
import { Recap2026 } from '@/site/ui/Recap2026';

export const metadata: Metadata = {
  title: 'Best of 2026 — Premier League Year in Review',
  description:
    'Verified 2026 calendar-year Premier League stats (1 Jan – 31 Dec 2026): Attacking Kings, 23-club table, Team Carriers, xG over/underperformers, comebacks & late drama, streaks & two-half swings, Top-5 mini-league, Giant Killers, xG upsets, hat-tricks & discipline.',
  alternates: { canonical: '/recap2026/' },
};

export default function Page() {
  return <Recap2026 data={getRecap2026Data()} />;
}
