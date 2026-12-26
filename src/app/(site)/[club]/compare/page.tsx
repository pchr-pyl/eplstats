import type { Metadata } from 'next';
import { tabMeta } from '@/lib/seo';
import { SeasonsComparePage } from '@/site/ui/club/SeasonsCompare';

export async function generateMetadata({ params }: { params: Promise<{ club: string }> }): Promise<Metadata> {
  const { club } = await params;
  return tabMeta(club, 'Season Pace', 'compare', 'match-by-match points pace compared across seasons');
}

export default function Page() {
  return <SeasonsComparePage />;
}

export const dynamicParams = false;
