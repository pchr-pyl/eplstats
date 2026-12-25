import type { Metadata } from 'next';
import { Anuphan, Kanit, Sofia_Sans_Extra_Condensed } from 'next/font/google';
import './demo.css';
import './parts.css';
import { allClubs, allSeasons } from './_lib/data';
import { Shell } from './_ui/Shell';

// All three are SIL Open Font License, self-hosted at build time by next/font.
const score = Sofia_Sans_Extra_Condensed({ variable: '--f-score', weight: ['700', '900'], subsets: ['latin', 'latin-ext'], display: 'swap' });
const thai = Kanit({ variable: '--f-thai', weight: ['600'], subsets: ['thai'], display: 'swap', preload: false });
const text = Anuphan({ variable: '--f-text', weight: ['400', '500', '700'], subsets: ['latin', 'latin-ext', 'thai'], display: 'swap' });

export const metadata: Metadata = {
  title: { absolute: 'EPL Stats — redesign demo' },
  description: 'Design demo of EPL Stats using live site data.',
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return (
    <Shell clubs={allClubs()} seasons={allSeasons()} fonts={`${score.variable} ${thai.variable} ${text.variable}`}>
      {children}
    </Shell>
  );
}
