'use client';

import { useMemo } from 'react';
import { useClubOptional } from '@/components/ClubProvider';
import type { ClubIndexEntry } from '@/lib/types';

export type TeamSide = 'home' | 'away';

export const HOME_HEX = '#c81e24';
export const AWAY_HEX = '#7f9fc4';
export const sideHex = (s: TeamSide) => (s === 'home' ? HOME_HEX : AWAY_HEX);

export function hexToRgb(hex: string): [number, number, number] | null {
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Readable text color to sit on top of `hex` (white on dark, near-black on light). */
export function inkFor(hex: string): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return '#ffffff';
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  return lum > 0.62 ? '#111827' : '#ffffff';
}

/** `#rrggbb` + alpha byte — for tinted backgrounds. Returns input unchanged if not 6-hex. */
export function withAlpha(hex: string, alphaHex: string): string {
  return /^#?[0-9a-f]{6}$/i.test(hex.trim()) ? `${hex.trim()}${alphaHex}` : hex;
}

export interface TeamColors {
  home: string;
  away: string;
  inks: Record<TeamSide, string>;
}

// High-contrast substitutes used when home/away brand hues are indistinguishable.
// Same palette + distance threshold as ClubsCompare's pickedColorMap.
const DISTINCT_PALETTE = [
  '#dc2626',
  '#2563eb',
  '#0d9488',
  '#d97706',
  '#7c3aed',
  '#059669',
  '#db2777',
  '#0284c7',
  '#ea580c',
  '#4f46e5',
];

const COLOR_COLLISION_DIST = 88;

function rgbDist(a: [number, number, number], b: [number, number, number]) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** Resolve each side's club color from the clubs index (ClubProvider ctx or explicit list).
 *  Home always keeps its own club color; when the away color is too close
 *  (rgb distance < 88), away is swapped for the first palette color that
 *  contrasts with home. */
export function teamColorsFor(
  homeSlug: string | null | undefined,
  awaySlug: string | null | undefined,
  clubs: ClubIndexEntry[] | null | undefined,
): TeamColors {
  const pick = (slug: string | null | undefined, fallback: string) => {
    const c = slug ? clubs?.find((x) => x.slug === slug) : null;
    return c?.color || c?.brandLight || fallback;
  };
  const home = pick(homeSlug, HOME_HEX);
  let away = pick(awaySlug, AWAY_HEX);
  const homeRgb = hexToRgb(home);
  const awayRgb = hexToRgb(away);
  if (homeRgb && awayRgb && rgbDist(homeRgb, awayRgb) < COLOR_COLLISION_DIST) {
    const alt = DISTINCT_PALETTE.find((p) => {
      const rgb = hexToRgb(p);
      return rgb != null && rgbDist(homeRgb, rgb) >= COLOR_COLLISION_DIST;
    });
    if (alt) away = alt;
  }
  return { home, away, inks: { home: inkFor(home), away: inkFor(away) } };
}

export function useTeamColors(
  homeSlug: string | null | undefined,
  awaySlug: string | null | undefined,
  clubs?: ClubIndexEntry[] | null,
): TeamColors {
  const ctx = useClubOptional();
  const list = clubs ?? ctx?.clubs ?? null;
  return useMemo(
    () => teamColorsFor(homeSlug, awaySlug, list),
    [homeSlug, awaySlug, list],
  );
}
