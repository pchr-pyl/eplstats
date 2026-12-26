import type { Metadata } from 'next';
import { tabMeta } from '@/lib/seo';
import { AttackPage } from '@/site/ui/club/Attack';

export async function generateMetadata({ params }: { params: Promise<{ club: string }> }): Promise<Metadata> {
  const { club } = await params;
  return tabMeta(club, 'Attack', 'attack', 'goals, xG, shots and finishing stats by season');
}

export default function Page() {
  return <AttackPage />;
}

export const dynamicParams = false;
