import type { Metadata } from 'next';
import { tabMeta } from '@/lib/seo';
import { HistoryPage } from '@/site/ui/club/History';

export async function generateMetadata({ params }: { params: Promise<{ club: string }> }): Promise<Metadata> {
  const { club } = await params;
  return tabMeta(club, 'All Seasons', 'history', 'league places, points, goals, xG and top scorers side by side');
}

export default function Page() {
  return <HistoryPage />;
}

export const dynamicParams = false;
