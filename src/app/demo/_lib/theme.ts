import type { CSSProperties } from 'react';
import { clampContrastHex, contrastRatio, hexToRgb, inkFor } from '@/components/match/teamColors';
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

/**
 * Second and third kit colours, used only when two club colours clash. These are
 * colours each club has long worn (away shirts, or the other half of a striped
 * home shirt), not a claim about this season's away kit.
 */
const KITS: Record<string, string[]> = {
  arsenal: ['#FFD21F', '#10243F'],
  'aston-villa': ['#670E36', '#F2F2F2'],
  barnsley: ['#F2F2F2', '#111111'],
  'birmingham-city': ['#F2F2F2', '#E2231A'],
  'blackburn-rovers': ['#F2F2F2', '#C8102E'],
  blackpool: ['#F2F2F2', '#111111'],
  'bolton-wanderers': ['#F2F2F2', '#1B2A5C'],
  bournemouth: ['#1A1A1A', '#F2F2F2'],
  'bradford-city': ['#FFB81C', '#1A1A1A'],
  brentford: ['#1A1A1A', '#FFC20E'],
  brighton: ['#FFD100', '#F2F2F2'],
  burnley: ['#8CCCE5', '#F2F2F2'],
  'cardiff-city': ['#D11524', '#F2F2F2'],
  'charlton-athletic': ['#F2F2F2', '#1A1A1A'],
  chelsea: ['#FFDD00', '#F2F2F2'],
  'coventry-city': ['#1A1A1A', '#F2F2F2'],
  'crystal-palace': ['#C4122E', '#FFD400'],
  'derby-county': ['#1A1A1A', '#F2F2F2'],
  everton: ['#FFCF33', '#F2F2F2'],
  fulham: ['#CC0000', '#F2F2F2'],
  'huddersfield-town': ['#F2F2F2', '#1A1A1A'],
  'hull-city': ['#1A1A1A', '#F2F2F2'],
  'ipswich-town': ['#F2F2F2', '#8C1D2C'],
  'leeds-united': ['#1D428A', '#F2F2F2'],
  'leicester-city': ['#FDBE11', '#F2F2F2'],
  liverpool: ['#F6D64A', '#00A398', '#F2F2F2'],
  'luton-town': ['#1B2A5C', '#F2F2F2'],
  'man-city': ['#1C2C5B', '#9E1B32', '#F2F2F2'],
  'man-utd': ['#1A1A1A', '#F2F2F2'],
  middlesbrough: ['#F2F2F2', '#1A1A1A'],
  'newcastle-united': ['#F2F2F2', '#F3C13A'],
  'norwich-city': ['#00A650', '#F2F2F2'],
  'nottingham-forest': ['#F2F2F2', '#FFD21F'],
  'oldham-athletic': ['#F2F2F2', '#E2231A'],
  portsmouth: ['#F2F2F2', '#C8102E'],
  qpr: ['#C8102E', '#F2F2F2'],
  reading: ['#0B4EA2', '#F2F2F2'],
  'sheffield-united': ['#1A1A1A', '#F2F2F2'],
  'sheffield-wednesday': ['#FFD21F', '#F2F2F2'],
  southampton: ['#FFC20E', '#1B2A5C'],
  'stoke-city': ['#1B449C', '#F2F2F2'],
  sunderland: ['#1A1A1A', '#F2F2F2'],
  'swansea-city': ['#F2F2F2', '#E2231A'],
  'swindon-town': ['#F2F2F2', '#1B2A5C'],
  tottenham: ['#F2F2F2', '#FFDD00'],
  watford: ['#1A1A1A', '#ED2127'],
  'west-brom': ['#F2F2F2', '#FFD21F'],
  'west-ham': ['#7BC1E8', '#F2F2F2'],
  'wigan-athletic': ['#F2F2F2', '#1A1A1A'],
  wimbledon: ['#FFD21F', '#1B3F94'],
  wolves: ['#1A1A1A', '#F2F2F2'],
};

const CLASH = 110;
function dist(a: string, b: string) {
  const x = hexToRgb(a), y = hexToRgb(b);
  return x && y ? Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) : 999;
}
/** First of the club's own colours that is clear of every colour already in use. */
export function kitFor(club: Club, taken: string[]): string {
  const own = [club.color, ...(KITS[club.slug] ?? [])];
  const clear = (c: string) => Math.min(999, ...taken.map((t) => dist(c, t)));
  return own.find((c) => clear(c) >= CLASH) ?? own.reduce((a, c) => (clear(c) > clear(a) ? c : a));
}
/** One colour per club, in order; the first club always keeps its own. */
export function kitSet(list: (Club | undefined)[]): string[] {
  const out: string[] = [];
  for (const c of list) out.push(c ? kitFor(c, out) : '#777777');
  return out;
}

const NEUTRAL = '#6f6a76';
/** Home always keeps its colour; on a clash the away side changes to another of its own kit colours. */
export function matchHex(home: string | null, away: string | null, clubs: ClubMap) {
  const h = home ? clubs[home] : undefined;
  const a = away ? clubs[away] : undefined;
  const hc = h?.color ?? NEUTRAL;
  const ac = a ? kitFor(a, [hc]) : dist(hc, NEUTRAL) < CLASH ? '#d9d5de' : NEUTRAL;
  return { home: hc, away: ac };
}
export function matchColors(home: string | null, away: string | null, clubs: ClubMap) {
  const c = matchHex(home, away, clubs);
  return { home: clubVars(c.home), away: clubVars(c.away) };
}

export const clubName = (c: Club | undefined, lang: string, short = false) =>
  !c ? '' : lang === 'th' ? c.th : short ? c.short : c.name;
