import type { Metadata } from 'next';
import { tabMeta } from '@/lib/seo';
import { MiscPage } from '@/site/ui/club/Games';

export async function generateMetadata({ params }: { params: Promise<{ club: string }> }): Promise<Metadata> {
  const { club } = await params;
  return tabMeta(club, 'Misc Stats', 'misc', 'fouls, cards, offsides and discipline stats per match');
}

export default function Page() {
  return <MiscPage />;
}

export const dynamicParams = false;
