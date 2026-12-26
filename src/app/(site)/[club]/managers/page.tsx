import type { Metadata } from 'next';
import { getManagers } from '@/lib/data';
import { tabMeta } from '@/lib/seo';
import { ManagersPage } from '@/site/ui/club/Managers';

export async function generateMetadata({ params }: { params: Promise<{ club: string }> }): Promise<Metadata> {
  const { club } = await params;
  const metadata = tabMeta(club, 'Managers', 'managers', 'manager eras, records, points per match and match-by-match logs');
  if (!getManagers(club).length) return { ...metadata, robots: { index: false } };
  return metadata;
}

export default function Page() {
  return <ManagersPage />;
}

export const dynamicParams = false;
