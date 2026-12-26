import type { Metadata } from 'next';
import { getHomeData } from '@/site/lib/data';
import { Home } from '@/site/ui/Home';

export const metadata: Metadata = {
  alternates: { canonical: '/' },
};

export default function Page() {
  return <Home data={getHomeData()} />;
}
