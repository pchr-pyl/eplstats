import type { Metadata } from 'next';
import { tabMeta } from '@/lib/seo';
import { SeasonDetailPage } from '@/site/ui/club/Season';

export async function generateMetadata({ params }: { params: Promise<{ club: string }> }): Promise<Metadata> {
  const { club } = await params;
  return tabMeta(club, 'Season Detail', 'season', 'per-match shots, shots conceded, goals, xG and possession for any season');
}

export default function Page() {
  return <SeasonDetailPage />;
}

export const dynamicParams = false;
