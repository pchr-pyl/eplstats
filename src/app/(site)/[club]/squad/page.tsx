import type { Metadata } from 'next';
import { tabMeta } from '@/lib/seo';
import { SquadPage } from '@/site/ui/club/Squad';

export async function generateMetadata({ params }: { params: Promise<{ club: string }> }): Promise<Metadata> {
  const { club } = await params;
  return tabMeta(club, 'Squad & Wages', 'squad', 'squad wages, player ages, contracts and season stats');
}

export default function Page() {
  return <SquadPage />;
}

export const dynamicParams = false;
