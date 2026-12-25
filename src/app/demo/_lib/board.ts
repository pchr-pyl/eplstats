// Clubs and squads for the tactical board. Same result as getTacticalBootstrapData(), which
// opens every match file ever published; this one opens only the season it needs.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { getClubIndex, getMatches } from '@/lib/data';
import { makeShortName } from '@/lib/tactical/serverData';
import type { PlayerRoleGroup, RosterPlayer, TacticalBootstrapData, TacticalClub } from '@/lib/tactical/types';
import type { MatchDetailData, PlayersSeason, SquadSeason } from '@/lib/types';

const PUB = join(process.cwd(), 'public', 'data');
const read = <T,>(...path: string[]): T | null => {
  const f = join(PUB, ...path);
  return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf-8')) as T) : null;
};
const nameKey = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const SUB: [PlayerRoleGroup, string[]][] = [
  ['GK', ['GK']], ['DF', ['CB', 'LB', 'RB', 'LWB', 'RWB', 'DF', 'D']], ['MF', ['DM', 'CM', 'AM', 'LM', 'RM', 'MF', 'M']], ['FW', ['CF', 'ST', 'LW', 'RW', 'FW', 'F']],
];
function role(raw?: string | null, sub?: string | null): PlayerRoleGroup {
  const exact = SUB.find(([, l]) => l.includes((sub ?? '').toUpperCase()));
  if (exact) return exact[0];
  const p = (raw ?? '').toUpperCase();
  if (p.includes('GK') || p === 'G') return 'GK';
  return (['DF', 'MF', 'FW'] as const).find((r) => p.startsWith(r) || p === r[0]) ?? (['DF', 'MF'] as const).find((r) => p.includes(r)) ?? 'FW';
}
function onColour(hex: string): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.65 ? '#111827' : '#ffffff';
}

/** Shirt number and position from the line-ups of the season's match files. */
function shirtNumbers(season: string) {
  const ids = new Set<string>();
  for (const c of getClubIndex()) {
    if (!c.seasons.includes(season)) continue;
    for (const m of getMatches(c.slug)) if (m.season === season) for (const id of [m.matchId, m.detailId]) if (id) ids.add(id);
  }
  // matches that only FotMob had are filed under its own ids
  for (const f of readdirSync(join(PUB, 'match'))) if (f.startsWith('fotmob-')) ids.add(f.slice(0, -5));
  const out = new Map<string, Map<string, { number: string; pos?: string }>>();
  for (const id of [...ids].sort()) {
    const m = read<MatchDetailData>('match', `${id}.json`);
    if (!m?.lineups || m.season !== season) continue;
    for (const side of ['home', 'away'] as const) {
      const slug = m[side]?.slug;
      if (!slug) continue;
      if (!out.has(slug)) out.set(slug, new Map());
      const club = out.get(slug)!;
      for (const p of [...(m.lineups[side].xi ?? []), ...(m.lineups[side].bench ?? [])]) {
        const number = (p.number ?? '').trim(), key = nameKey(p.name ?? '');
        if (key && number && !club.has(key)) club.set(key, { number, pos: p.pos ?? undefined });
      }
    }
  }
  return out;
}

export function getBoardData(): TacticalBootstrapData {
  const index = getClubIndex();
  const season = index.map((c) => c.latest).sort().at(-1)!;
  const numbers = shirtNumbers(season);
  const clubs: TacticalClub[] = [];
  const rosters: Record<string, RosterPlayer[]> = {};
  const now = (s: string) => (s === season ? 0 : 1);
  for (const c of [...index].sort((a, b) => now(a.latest) - now(b.latest) || a.name.localeCompare(b.name))) {
    const seen = new Map<string, RosterPlayer>();
    const base = (name: string, key: string, pos: PlayerRoleGroup, subPos: string | null): RosterPlayer => ({
      id: `${c.slug}:${key.replace(/\s+/g, '-')}`, name, shortName: makeShortName(name), number: numbers.get(c.slug)?.get(key)?.number ?? '',
      pos, subPos, clubSlug: c.slug, nation: null, age: null, starts: null, min: null, gls: null, ast: null, source: 'epl-data',
    });
    for (const p of read<SquadSeason>(c.slug, `squad-${c.latest}.json`)?.players ?? []) {
      if (!p.name) continue;
      const key = nameKey(p.name), sub = p.subPos ?? numbers.get(c.slug)?.get(key)?.pos ?? null;
      seen.set(key, { ...base(p.name, key, role(p.pos, sub), sub), nation: p.country ?? null, age: p.age != null ? Math.round(p.age) : null });
    }
    for (const p of read<PlayersSeason>(c.slug, `players-${c.latest}.json`)?.players ?? []) {
      if (!p.player) continue;
      const key = nameKey(p.player), sub = numbers.get(c.slug)?.get(key)?.pos ?? null;
      const had = seen.get(key);
      seen.set(key, {
        ...(had ?? { ...base(p.player, key, role(p.pos, sub), sub), nation: p.nation ?? null }),
        age: p.age ?? had?.age ?? null, starts: p.starts, min: p.min, gls: p.gls, ast: p.ast,
      });
    }
    if (!seen.size) continue;
    const color = c.color || '#da291c';
    clubs.push({
      slug: c.slug, name: c.name, shortName: c.shortName ?? c.name, nameTh: c.nameTh ?? null, color, secondaryColor: onColour(color),
      logo: c.logo ?? `/logos/${c.slug}.png`, latestSeason: c.latest, isCurrentPl: c.latest === season,
    });
    rosters[c.slug] = [...seen.values()].sort((a, b) => (b.min ?? -1) - (a.min ?? -1) || a.name.localeCompare(b.name));
  }
  return { season, clubs, rosters };
}
