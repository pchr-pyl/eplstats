// Build-time data for /recap2026. Team table and match highlights are computed
// directly from local 2026 Premier League match logs (data/built/*/matches.json).
// Calendar-year individual player leaderboards come from verified StatMuse
// calendar-year queries (cross-checked with AS USA), because local player files
// are season aggregates rather than match-by-match calendar splits.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { getClubIndex, getMatches } from '@/lib/data';
import { playerKey } from './key';

const PUB = join(process.cwd(), 'public', 'data');

export interface RecapVenueSplit {
  mp: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  pts: number;
  ppg: number;
}

export interface RecapClubRow {
  rank: number;
  slug: string;
  mp: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
  ppg: number;
  cs: number;
  home: RecapVenueSplit;
  away: RecapVenueSplit;
  maxWin: number;
  maxWinRange: [string, string] | null;
  maxUnb: number;
  maxUnbRange: [string, string] | null;
  seasons: string[];
  span: 'full' | '2526' | '2627';
}

export interface RecapMatchItem {
  id: string | null;
  date: string;
  season: string;
  round: string | null;
  home: string;
  away: string;
  hg: number;
  ag: number;
  total: number;
  margin: number;
}

export interface RecapPlayerRow {
  rank: number;
  name: string;
  key: string;
  club: string;
  season?: string;
  goals?: number;
  assists?: number;
  v: number;
}

export interface RecapCarrierRow {
  rank: number;
  name: string;
  key: string;
  club: string;
  season?: string;
  ga: number;
  teamGoals: number;
  share: number;
  halfYear?: boolean;
}

export interface Recap2026Data {
  meta: {
    from: string;
    to: string;
    matches: number;
    s2526: number;
    s2627: number;
    totalGoals: number;
    avgGoals: number;
    homeWins: number;
    draws: number;
    awayWins: number;
    clubsCount: number;
    fullYearCount: number;
    halfYearCount: number;
  };
  table: RecapClubRow[];
  attackingKings: {
    goals: RecapPlayerRow[];
    assists: RecapPlayerRow[];
    ga: RecapPlayerRow[];
  };
  carriers: RecapCarrierRow[];
  highlights: {
    highestScoring: RecapMatchItem[];
    biggestWins: RecapMatchItem[];
    bestAttack: { slug: string; gf: number; mp: number; perMatch: number }[];
    bestDefense: { slug: string; ga: number; mp: number; perMatch: number }[];
    mostCleanSheets: { slug: string; cs: number; mp: number }[];
    bestHome: { slug: string; pts: number; mp: number; ppg: number; w: number; d: number; l: number }[];
    bestAway: { slug: string; pts: number; mp: number; ppg: number; w: number; d: number; l: number }[];
    longestWin: { slug: string; n: number; from: string; to: string }[];
    longestUnbeaten: { slug: string; n: number; from: string; to: string }[];
  };
}

const p = (
  rank: number,
  name: string,
  club: string,
  v: number,
  extra?: { season?: string; goals?: number; assists?: number },
): RecapPlayerRow => ({
  rank,
  name,
  key: playerKey(name),
  club,
  v,
  ...extra,
});

// Verified 2026 calendar-year Premier League attacking leaderboards
// Source: StatMuse calendar-year PL queries; scorers cross-checked with AS USA.
const ATTACKING_KINGS: Recap2026Data['attackingKings'] = {
  goals: [
    p(1, 'Erling Haaland', 'man-city', 24),
    p(2, 'João Pedro', 'chelsea', 18),
    p(3, 'Dominic Calvert-Lewin', 'leeds-united', 17),
    p(4, 'Morgan Gibbs-White', 'nottingham-forest', 16),
    p(5, 'Igor Thiago', 'brentford', 15),
  ],
  assists: [
    p(1, 'Bruno Fernandes', 'man-utd', 19),
    p(2, 'Jarrod Bowen', 'west-ham', 10, { season: '2025-2026' }),
    p(2, 'Dominik Szoboszlai', 'liverpool', 10),
    p(2, 'Florian Wirtz', 'liverpool', 10),
    p(5, 'Maxim De Cuyper', 'brighton', 9),
  ],
  ga: [
    p(1, 'Bruno Fernandes', 'man-utd', 31, { goals: 12, assists: 19 }),
    p(2, 'Erling Haaland', 'man-city', 29, { goals: 24, assists: 5 }),
    p(3, 'João Pedro', 'chelsea', 23, { goals: 18, assists: 5 }),
    p(3, 'Morgan Gibbs-White', 'nottingham-forest', 23, { goals: 16, assists: 7 }),
    p(5, 'Dominic Calvert-Lewin', 'leeds-united', 19, { goals: 17, assists: 2 }),
    p(5, 'Igor Thiago', 'brentford', 19, { goals: 15, assists: 4 }),
  ],
};

// Verified 2026 calendar-year Biggest Team Carriers (G+A >= 12, single-club verified sample).
// Denominator (club 2026 PL goals) is cross-checked directly against the locally computed table.
const CARRIER_SEEDS: { rank: number; name: string; club: string; ga: number; season?: string; halfYear?: boolean }[] = [
  { rank: 1, name: 'Jarrod Bowen', club: 'west-ham', ga: 13, season: '2025-2026', halfYear: true },
  { rank: 2, name: 'Bruno Fernandes', club: 'man-utd', ga: 31 },
  { rank: 3, name: 'Morgan Gibbs-White', club: 'nottingham-forest', ga: 23 },
  { rank: 4, name: 'Erling Haaland', club: 'man-city', ga: 29 },
  { rank: 5, name: 'Dominic Calvert-Lewin', club: 'leeds-united', ga: 19 },
];

let cached: Recap2026Data | null = null;

export function getRecap2026Data(): Recap2026Data {
  if (cached) return cached;

  const index = getClubIndex();
  const nameToSlug = new Map<string, string>([
    ["nott'ham forest", 'nottingham-forest'],
    ['manchester utd', 'man-utd'],
    ['newcastle utd', 'newcastle-united'],
  ]);
  for (const c of index) {
    nameToSlug.set(c.name.toLowerCase(), c.slug);
    if (c.shortName) nameToSlug.set(c.shortName.toLowerCase(), c.slug);
  }

  const clubs: Omit<RecapClubRow, 'rank'>[] = [];
  const uniqueMatches = new Map<string, RecapMatchItem>();

  for (const c of index) {
    const ms = getMatches(c.slug)
      .filter(
        (m) =>
          m.competition === 'Premier League' &&
          (m.date ?? '').startsWith('2026-') &&
          m.gf != null &&
          m.ga != null,
      )
      .sort((a, b) => a.date.localeCompare(b.date));

    if (!ms.length) continue;

    let mp = 0, w = 0, d = 0, l = 0, gf = 0, ga = 0, cs = 0;
    const home = { mp: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, ppg: 0 };
    const away = { mp: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, ppg: 0 };
    const seasons = new Set<string>();

    let maxWin = 0, curWin = 0, curWinStart = '';
    let maxWinRange: [string, string] | null = null;
    let maxUnb = 0, curUnb = 0, curUnbStart = '';
    let maxUnbRange: [string, string] | null = null;

    for (const m of ms) {
      const mGf = m.gf!;
      const mGa = m.ga!;
      seasons.add(m.season);
      mp += 1;
      gf += mGf;
      ga += mGa;
      if (mGa === 0) cs += 1;

      const pts = mGf > mGa ? 3 : mGf === mGa ? 1 : 0;
      if (mGf > mGa) {
        w += 1;
        curWin += 1;
        if (!curWinStart) curWinStart = m.date;
        if (curWin > maxWin) {
          maxWin = curWin;
          maxWinRange = [curWinStart, m.date];
        }
        curUnb += 1;
        if (!curUnbStart) curUnbStart = m.date;
        if (curUnb > maxUnb) {
          maxUnb = curUnb;
          maxUnbRange = [curUnbStart, m.date];
        }
      } else if (mGf === mGa) {
        d += 1;
        curWin = 0;
        curWinStart = '';
        curUnb += 1;
        if (!curUnbStart) curUnbStart = m.date;
        if (curUnb > maxUnb) {
          maxUnb = curUnb;
          maxUnbRange = [curUnbStart, m.date];
        }
      } else {
        l += 1;
        curWin = 0;
        curWinStart = '';
        curUnb = 0;
        curUnbStart = '';
      }

      if (m.venue === 'Home') {
        home.mp += 1;
        home.gf += mGf;
        home.ga += mGa;
        home.pts += pts;
        if (mGf > mGa) home.w += 1;
        else if (mGf === mGa) home.d += 1;
        else home.l += 1;

        const oppSlug = nameToSlug.get((m.opponent ?? '').toLowerCase());
        if (oppSlug) {
          const mid = m.detailId ?? m.matchId ?? null;
          const hasPage = !!mid && existsSync(join(PUB, 'match', `${mid}.json`));
          uniqueMatches.set(`${m.date}|${c.slug}|${oppSlug}`, {
            id: hasPage ? mid : null,
            date: m.date,
            season: m.season,
            round: m.round ?? null,
            home: c.slug,
            away: oppSlug,
            hg: mGf,
            ag: mGa,
            total: mGf + mGa,
            margin: Math.abs(mGf - mGa),
          });
        }
      } else if (m.venue === 'Away') {
        away.mp += 1;
        away.gf += mGf;
        away.ga += mGa;
        away.pts += pts;
        if (mGf > mGa) away.w += 1;
        else if (mGf === mGa) away.d += 1;
        else away.l += 1;
      }
    }

    home.ppg = home.mp ? home.pts / home.mp : 0;
    away.ppg = away.mp ? away.pts / away.mp : 0;
    const pts = w * 3 + d;
    const sortedSeasons = [...seasons].sort();
    const span: RecapClubRow['span'] =
      sortedSeasons.length >= 2 ? 'full' : sortedSeasons[0] === '2025-2026' ? '2526' : '2627';

    clubs.push({
      slug: c.slug,
      mp,
      w,
      d,
      l,
      gf,
      ga,
      gd: gf - ga,
      pts,
      ppg: pts / mp,
      cs,
      home,
      away,
      maxWin,
      maxWinRange,
      maxUnb,
      maxUnbRange,
      seasons: sortedSeasons,
      span,
    });
  }

  clubs.sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.slug.localeCompare(b.slug));
  const table: RecapClubRow[] = clubs.map((r, i) => ({ ...r, rank: i + 1 }));
  const bySlug = new Map(table.map((r) => [r.slug, r]));

  const matchList = [...uniqueMatches.values()];
  const dates = matchList.map((m) => m.date).sort();
  const totalGoals = matchList.reduce((acc, m) => acc + m.total, 0);
  const s2526 = matchList.filter((m) => m.season === '2025-2026').length;
  const s2627 = matchList.filter((m) => m.season === '2026-2027').length;
  const homeWins = matchList.filter((m) => m.hg > m.ag).length;
  const draws = matchList.filter((m) => m.hg === m.ag).length;
  const awayWins = matchList.filter((m) => m.hg < m.ag).length;

  const fullYear = table.filter((r) => r.span === 'full');

  const carriers: RecapCarrierRow[] = CARRIER_SEEDS.map((c) => {
    const teamGoals = bySlug.get(c.club)?.gf ?? 0;
    return {
      rank: c.rank,
      name: c.name,
      key: playerKey(c.name),
      club: c.club,
      season: c.season,
      ga: c.ga,
      teamGoals,
      share: teamGoals ? (c.ga / teamGoals) * 100 : 0,
      halfYear: c.halfYear,
    };
  });

  const highestScoring = [...matchList]
    .filter((m) => m.total >= 7)
    .sort((a, b) => b.total - a.total || b.margin - a.margin || b.date.localeCompare(a.date));

  const biggestWins = [...matchList]
    .filter((m) => m.margin >= 5)
    .sort((a, b) => b.margin - a.margin || b.total - a.total || b.date.localeCompare(a.date));

  const bestAttack = [...fullYear]
    .sort((a, b) => b.gf - a.gf || a.mp - b.mp)
    .slice(0, 3)
    .map((r) => ({ slug: r.slug, gf: r.gf, mp: r.mp, perMatch: r.gf / r.mp }));

  const minGa = Math.min(...fullYear.map((r) => r.ga));
  const bestDefense = fullYear
    .filter((r) => r.ga === minGa)
    .sort((a, b) => a.rank - b.rank)
    .map((r) => ({ slug: r.slug, ga: r.ga, mp: r.mp, perMatch: r.ga / r.mp }));

  const maxCs = Math.max(...fullYear.map((r) => r.cs));
  const mostCleanSheets = fullYear
    .filter((r) => r.cs === maxCs)
    .sort((a, b) => a.rank - b.rank)
    .map((r) => ({ slug: r.slug, cs: r.cs, mp: r.mp }));

  const bestHome = [...fullYear]
    .sort((a, b) => b.home.pts - a.home.pts || b.home.ppg - a.home.ppg || (b.home.gf - b.home.ga) - (a.home.gf - a.home.ga))
    .slice(0, 3)
    .map((r) => ({ slug: r.slug, pts: r.home.pts, mp: r.home.mp, ppg: r.home.ppg, w: r.home.w, d: r.home.d, l: r.home.l }));

  const bestAway = [...fullYear]
    .sort((a, b) => b.away.pts - a.away.pts || b.away.ppg - a.away.ppg || (b.away.gf - b.away.ga) - (a.away.gf - a.away.ga))
    .slice(0, 3)
    .map((r) => ({ slug: r.slug, pts: r.away.pts, mp: r.away.mp, ppg: r.away.ppg, w: r.away.w, d: r.away.d, l: r.away.l }));

  const longestWin = [...fullYear]
    .filter((r) => r.maxWinRange)
    .sort((a, b) => b.maxWin - a.maxWin || a.rank - b.rank)
    .slice(0, 3)
    .map((r) => ({ slug: r.slug, n: r.maxWin, from: r.maxWinRange![0], to: r.maxWinRange![1] }));

  const longestUnbeaten = [...fullYear]
    .filter((r) => r.maxUnbRange)
    .sort((a, b) => b.maxUnb - a.maxUnb || a.rank - b.rank)
    .slice(0, 3)
    .map((r) => ({ slug: r.slug, n: r.maxUnb, from: r.maxUnbRange![0], to: r.maxUnbRange![1] }));

  cached = {
    meta: {
      from: dates[0] ?? '2026-01-01',
      to: dates.at(-1) ?? '2026-12-30',
      matches: matchList.length,
      s2526,
      s2627,
      totalGoals,
      avgGoals: matchList.length ? totalGoals / matchList.length : 0,
      homeWins,
      draws,
      awayWins,
      clubsCount: table.length,
      fullYearCount: fullYear.length,
      halfYearCount: table.length - fullYear.length,
    },
    table,
    attackingKings: ATTACKING_KINGS,
    carriers,
    highlights: {
      highestScoring,
      biggestWins,
      bestAttack,
      bestDefense,
      mostCleanSheets,
      bestHome,
      bestAway,
      longestWin,
      longestUnbeaten,
    },
  };

  return cached;
}
