import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { cache } from 'react';

/** Mirrors data/built/storylines.json written by scripts/build/build_storylines.py. */
export interface Record_ { n: number; w: number; d: number; l: number; gf: number; ga: number; pts: number; ppg: number | null }
export interface StartSeason extends Record_ { season: string }
export type StartTag = 'best' | 'bestEq' | 'worst' | 'worstEq' | 'bestSince' | 'worstSince' | null;
export interface StartHistory {
  slug: string; n: number; current: StartSeason; history: StartSeason[];
  seasons: number; rank: number; tag: StartTag; since: string | null;
}
export interface ManagerSpell extends Record_ {
  name: string; nameTh: string | null; from: string; to: string | null; interim: boolean; total: number;
}
export interface ManagerTracker {
  slug: string; n: number; current: ManagerSpell; previous: ManagerSpell[];
  rankAmongFull: number; fullCompared: number; extreme: 'best' | 'worst' | null;
}
export interface Headline { score: number; slug: string; type: 'start' | 'manager'; en: string; th: string }
export interface StorylinesData {
  season: string; mw: number; generated: string; coverageFrom: string;
  headlines: Headline[]; starts: StartHistory[]; managers: ManagerTracker[];
}

export const getStorylines = cache((): StorylinesData | null => {
  const p = join(process.cwd(), 'data', 'built', 'storylines.json');
  return existsSync(p) ? (JSON.parse(readFileSync(p, 'utf-8')) as StorylinesData) : null;
});
