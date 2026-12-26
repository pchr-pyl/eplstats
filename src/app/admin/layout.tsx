import type { Metadata } from 'next';
import { IBM_Plex_Sans_Thai_Looped, Trirong } from 'next/font/google';

const ibmPlex = IBM_Plex_Sans_Thai_Looped({
  variable: '--font-ibm-plex',
  weight: ['400', '500', '600', '700'],
  subsets: ['thai', 'latin'],
  display: 'swap',
});

const trirong = Trirong({
  variable: '--font-trirong',
  weight: ['500', '600', '700'],
  subsets: ['thai', 'latin'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Admin',
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${ibmPlex.variable} ${trirong.variable} min-h-screen bg-bg font-body text-primary`}>{children}</div>;
}
