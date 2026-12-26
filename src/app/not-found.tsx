import type { Metadata } from 'next';
import { SiteFrame } from '@/site/SiteFrame';
import { Lost } from '@/site/ui/Lost';

export const metadata: Metadata = {
  title: 'Page Not Found',
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};

export default function NotFound() {
  return <SiteFrame><Lost /></SiteFrame>;
}
