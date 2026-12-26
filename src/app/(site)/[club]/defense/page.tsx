import type { Metadata } from 'next';
import { tabMeta } from '@/lib/seo';
import { DefencePage } from '@/site/ui/club/Defence';

export async function generateMetadata({ params }: { params: Promise<{ club: string }> }): Promise<Metadata> {
  const { club } = await params;
  return tabMeta(club, 'Defense & Goalkeeping', 'defense', 'goals conceded, xGA, saves and clean sheet stats by season');
}

export default function Page() {
  return <DefencePage />;
}

export const dynamicParams = false;
