import { Anuphan, Kanit, Sofia_Sans_Extra_Condensed } from 'next/font/google';
import './site.css';
import './parts.css';
import { allClubs, allSeasons } from './lib/data';
import { Shell } from './ui/Shell';

// All three are SIL Open Font License, self-hosted at build time by next/font.
const score = Sofia_Sans_Extra_Condensed({ variable: '--f-score', weight: ['700', '900'], subsets: ['latin', 'latin-ext'], display: 'swap' });
const thai = Kanit({ variable: '--f-thai', weight: ['600'], subsets: ['thai'], display: 'swap', preload: false });
const text = Anuphan({ variable: '--f-text', weight: ['400', '500', '700'], subsets: ['latin', 'latin-ext', 'thai'], display: 'swap' });

/** Header, club strip, menu and footer around every public page. */
export function SiteFrame({ children }: { children: React.ReactNode }) {
  return (
    <Shell clubs={allClubs()} seasons={allSeasons()} fonts={`${score.variable} ${thai.variable} ${text.variable}`}>
      {children}
    </Shell>
  );
}
