import type { CSSProperties } from 'react';
import { clampContrastHex, contrastRatio, inkFor, teamColorsFor } from '@/components/match/teamColors';
import type { Club, ClubMap } from './types';

/**
 * League theme layer. Components only read the `--*` tokens set by demo.css;
 * a league is a `[data-league]` block there plus one entry here.
 */
export const LEAGUES = {
  epl: { id: 'epl', name: 'Premier League', brand: 'EPL Stats', logo: '/epl-logo.svg' },
  laliga: { id: 'laliga', name: 'La Liga', brand: 'La Liga Stats', logo: null },
} as const;
export type LeagueId = keyof typeof LEAGUES;

// Surfaces the club line colours must stay readable on (light, dark).
const LIGHT = ['#ffffff', '#efecf3'];
const DARK = ['#25112f', '#321a3e'];

/** Club colour as a solid field: text on it always reaches 4.6:1. */
export function clubVars(color: string): CSSProperties {
  const ink = inkFor(color);
  const field =
    contrastRatio(color, ink) >= 4.6
      ? color
      : clampContrastHex(color, [ink], ink === '#ffffff' ? '#000000' : '#ffffff', 4.6);
  return {
    '--c': field,
    '--ci': ink,
    '--cl': clampContrastHex(color, LIGHT, '#000000', 3.1),
    '--cd': clampContrastHex(color, DARK, '#ffffff', 3.1),
  } as CSSProperties;
}

/** Home keeps its colour, away is swapped on a clash (same rule as the main site). */
export function matchColors(home: string | null, away: string | null, clubs: ClubMap) {
  const list = Object.values(clubs).map((c) => ({ slug: c.slug, color: c.color }));
  const c = teamColorsFor(home, away, list as Parameters<typeof teamColorsFor>[2]);
  return { home: clubVars(c.home), away: clubVars(c.away) };
}

export const clubName = (c: Club | undefined, lang: string, short = false) =>
  !c ? '' : lang === 'th' ? c.th : short ? c.short : c.name;
