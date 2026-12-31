// Build-time data for /recap2026. Team table, xG performance, comeback/late drama,
// streaks, two-half swings, home/away & Top-5 mini-league, xG upsets, hat-tricks,
// penalties, cards, and match highlights are computed directly from local 2026
// Premier League match logs (data/built/*/matches.json) and match event logs
// (public/data/match/*.json). Individual calendar-year Goals/Assists/G+A leaderboards
// come from verified StatMuse calendar-year queries (cross-checked with AS USA),
// because local player files store season aggregates rather than calendar splits.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getClubIndex, getMatches, getPlayers } from '@/lib/data';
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

export interface RecapXgClubRow {
  slug: string;
  mp: number;
  xgMp: number;
  span: 'full' | '2526' | '2627';
  gf: number;
  xg: number;
  attDiff: number; // gf - xg
  ga: number;
  xga: number;
  defDiff: number; // xga - ga (positive = prevented more than expected)
}

export interface RecapGoalMoment {
  id: string | null;
  date: string;
  minute: string;
  player: string;
  key: string;
  playerSeason: string | null;
  club: string;
  home: string;
  away: string;
  hg: number;
  ag: number;
  type: string;
}

export interface RecapStreakItem {
  slug: string;
  n: number;
  from: string;
  to: string;
}

export interface RecapTwoHalfRow {
  slug: string;
  h1Mp: number;
  h1Pts: number;
  h1Ppg: number;
  h2Mp: number;
  h2Pts: number;
  h2Ppg: number;
  delta: number;
}

export interface RecapMonthRow {
  ym: string;
  matches: number;
  goals: number;
  avg: number;
}

export interface RecapMiniRow {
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
}

export interface RecapXgUpset {
  id: string | null;
  date: string;
  home: string;
  away: string;
  hg: number;
  ag: number;
  hxg: number;
  axg: number;
  winner: string;
  loser: string;
  xgDiff: number; // winner xG - loser xG (negative)
  source: string;
}

export interface RecapHatTrick {
  id: string | null;
  date: string;
  player: string;
  key: string;
  playerSeason: string | null;
  club: string;
  home: string;
  away: string;
  hg: number;
  ag: number;
  goals: number;
  minutes: string[];
}

export interface RecapPlayerStat {
  player: string;
  key: string;
  club: string;
  playerSeason: string | null;
  v: number;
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
    xgCovered: number;
    xgUnderstat: number;
    xgFotmob: number;
    eventCovered: number;
    goalEventsMatched: number;
    penGoalsTotal: number;
    yellowTotal: number;
    directRedTotal: number;
    secondYellowTotal: number;
  };
  table: RecapClubRow[];
  attackingKings: {
    goals: RecapPlayerRow[];
    assists: RecapPlayerRow[];
    ga: RecapPlayerRow[];
  };
  carriers: RecapCarrierRow[];
  xgPerf: {
    clubs: RecapXgClubRow[];
  };
  drama: {
    ptsFromBehind: { slug: string; pts: number; wins: number }[];
    ptsDropped: { slug: string; pts: number }[];
    late85For: { slug: string; n: number }[];
    late85Against: { slug: string; n: number }[];
    late90For: { slug: string; n: number }[];
    late90Against: { slug: string; n: number }[];
    earliestGoals: RecapGoalMoment[];
    latestWinners: RecapGoalMoment[];
  };
  streaks: {
    win: RecapStreakItem[];
    unbeaten: RecapStreakItem[];
    cleanSheet: RecapStreakItem[];
    winless: RecapStreakItem[];
    twoHalf: RecapTwoHalfRow[];
    months: RecapMonthRow[];
  };
  venues: {
    homeAway: {
      slug: string;
      hMp: number;
      hW: number;
      hD: number;
      hL: number;
      hPts: number;
      hPpg: number;
      aMp: number;
      aW: number;
      aD: number;
      aL: number;
      aPts: number;
      aPpg: number;
      split: number;
    }[];
    top5Slugs: string[];
    top5Matches: number;
    top5Mini: RecapMiniRow[];
    giantKillers: RecapMiniRow[];
  };
  chaos: {
    xgUpsets: RecapXgUpset[];
    hatTricks: RecapHatTrick[];
    penScoredClub: { slug: string; n: number }[];
    penConcededClub: { slug: string; n: number }[];
    penScoredPlayer: RecapPlayerStat[];
    yellowClub: { slug: string; n: number }[];
    redClub: { slug: string; n: number; direct: number; secondYellow: number }[];
    yellowPlayer: RecapPlayerStat[];
    redPlayer: RecapPlayerStat[];
  };
  highlights: {
    highestScoring: RecapMatchItem[];
    biggestWins: RecapMatchItem[];
    bestAttack: { slug: string; gf: number; mp: number; perMatch: number }[];
    bestDefense: { slug: string; ga: number; mp: number; perMatch: number }[];
    mostCleanSheets: { slug: string; cs: number; mp: number }[];
    bestHome: { slug: string; pts: number; mp: number; ppg: number; w: number; d: number; l: number }[];
    bestAway: { slug: string; pts: number; mp: number; ppg: number; w: number; d: number; l: number }[];
    longestWin: RecapStreakItem[];
    longestUnbeaten: RecapStreakItem[];
  };
}

interface RawMatchEvent {
  minute?: string;
  sort?: number;
  type: string;
  side: 'home' | 'away';
  player?: string;
}

interface RawMatchFile {
  events?: RawMatchEvent[];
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

/** Canonical minute parser (immune to provider sort-field differences between fbref and FotMob). */
function parseMinute(minStr: string | undefined): { base: number; added: number; sortKey: number } {
  const m = String(minStr ?? '').trim().match(/^(\d+)(?:\+(\d+))?$/);
  if (!m) return { base: 999, added: 0, sortKey: 99900 };
  const base = Number.parseInt(m[1], 10);
  const added = m[2] ? Number.parseInt(m[2], 10) : 0;
  return { base, added, sortKey: base * 100 + added };
}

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

  // Player-season lookup so every PlayerLink resolves to an existing player page.
  const playerSeasonCache = new Map<string, Set<string>>();
  const hasPlayer = (club: string, season: string, key: string): boolean => {
    const ck = `${club}|${season}`;
    let set = playerSeasonCache.get(ck);
    if (!set) {
      const list = getPlayers(club).seasons[season]?.players ?? [];
      set = new Set(list.map((pl) => playerKey(pl.player)));
      playerSeasonCache.set(ck, set);
    }
    return set.has(key);
  };
  const resolvePlayerSeason = (club: string, key: string, preferred?: string): string | null => {
    if (preferred && hasPlayer(club, preferred, key)) return preferred;
    if (hasPlayer(club, '2026-2027', key)) return '2026-2027';
    if (hasPlayer(club, '2025-2026', key)) return '2025-2026';
    return null;
  };

  interface UniqueMatch extends RecapMatchItem {
    hxg: number | null;
    axg: number | null;
    xgSource: string | null;
  }

  const clubs: Omit<RecapClubRow, 'rank'>[] = [];
  const xgClubRows: RecapXgClubRow[] = [];
  const csStreaks: RecapStreakItem[] = [];
  const winlessStreaks: RecapStreakItem[] = [];
  const twoHalfRows: RecapTwoHalfRow[] = [];
  const uniqueMatches = new Map<string, UniqueMatch>();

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
    let xgMp = 0, xgGf = 0, xgGa = 0, xgSum = 0, xgaSum = 0;
    let h1Mp = 0, h1Pts = 0, h2Mp = 0, h2Pts = 0;
    const home = { mp: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, ppg: 0 };
    const away = { mp: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, ppg: 0 };
    const seasons = new Set<string>();

    let maxWin = 0, curWin = 0, curWinStart = '';
    let maxWinRange: [string, string] | null = null;
    let maxUnb = 0, curUnb = 0, curUnbStart = '';
    let maxUnbRange: [string, string] | null = null;
    let maxCs = 0, curCs = 0, curCsStart = '';
    let maxCsRange: [string, string] | null = null;
    let maxWl = 0, curWl = 0, curWlStart = '';
    let maxWlRange: [string, string] | null = null;

    for (const m of ms) {
      const mGf = m.gf!;
      const mGa = m.ga!;
      seasons.add(m.season);
      mp += 1;
      gf += mGf;
      ga += mGa;
      if (mGa === 0) cs += 1;

      if (m.xg != null && m.xga != null) {
        xgMp += 1;
        xgGf += mGf;
        xgGa += mGa;
        xgSum += m.xg;
        xgaSum += m.xga;
      }

      const pts = mGf > mGa ? 3 : mGf === mGa ? 1 : 0;
      if (m.season === '2025-2026') {
        h1Mp += 1;
        h1Pts += pts;
      } else if (m.season === '2026-2027') {
        h2Mp += 1;
        h2Pts += pts;
      }

      if (mGf > mGa) {
        w += 1;
        curWin += 1;
        if (!curWinStart) curWinStart = m.date;
        if (curWin > maxWin) { maxWin = curWin; maxWinRange = [curWinStart, m.date]; }
        curUnb += 1;
        if (!curUnbStart) curUnbStart = m.date;
        if (curUnb > maxUnb) { maxUnb = curUnb; maxUnbRange = [curUnbStart, m.date]; }
        curWl = 0; curWlStart = '';
      } else if (mGf === mGa) {
        d += 1;
        curWin = 0; curWinStart = '';
        curUnb += 1;
        if (!curUnbStart) curUnbStart = m.date;
        if (curUnb > maxUnb) { maxUnb = curUnb; maxUnbRange = [curUnbStart, m.date]; }
        curWl += 1;
        if (!curWlStart) curWlStart = m.date;
        if (curWl > maxWl) { maxWl = curWl; maxWlRange = [curWlStart, m.date]; }
      } else {
        l += 1;
        curWin = 0; curWinStart = '';
        curUnb = 0; curUnbStart = '';
        curWl += 1;
        if (!curWlStart) curWlStart = m.date;
        if (curWl > maxWl) { maxWl = curWl; maxWlRange = [curWlStart, m.date]; }
      }

      if (mGa === 0) {
        curCs += 1;
        if (!curCsStart) curCsStart = m.date;
        if (curCs > maxCs) { maxCs = curCs; maxCsRange = [curCsStart, m.date]; }
      } else {
        curCs = 0; curCsStart = '';
      }

      if (m.venue === 'Home') {
        home.mp += 1; home.gf += mGf; home.ga += mGa; home.pts += pts;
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
            hxg: m.xg ?? null,
            axg: m.xga ?? null,
            xgSource: m.xg != null ? (m.xgSource ?? 'Understat') : null,
          });
        }
      } else if (m.venue === 'Away') {
        away.mp += 1; away.gf += mGf; away.ga += mGa; away.pts += pts;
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
      slug: c.slug, mp, w, d, l, gf, ga, gd: gf - ga, pts, ppg: pts / mp, cs,
      home, away, maxWin, maxWinRange, maxUnb, maxUnbRange, seasons: sortedSeasons, span,
    });

    if (xgMp > 0) {
      xgClubRows.push({
        slug: c.slug,
        mp,
        xgMp,
        span,
        gf: xgGf,
        xg: xgSum,
        attDiff: xgGf - xgSum,
        ga: xgGa,
        xga: xgaSum,
        defDiff: xgaSum - xgGa,
      });
    }

    if (maxCsRange && maxCs > 0) csStreaks.push({ slug: c.slug, n: maxCs, from: maxCsRange[0], to: maxCsRange[1] });
    if (maxWlRange && maxWl > 0) winlessStreaks.push({ slug: c.slug, n: maxWl, from: maxWlRange[0], to: maxWlRange[1] });

    if (span === 'full' && h1Mp > 0 && h2Mp > 0) {
      const h1Ppg = h1Pts / h1Mp;
      const h2Ppg = h2Pts / h2Mp;
      twoHalfRows.push({
        slug: c.slug, h1Mp, h1Pts, h1Ppg, h2Mp, h2Pts, h2Ppg, delta: h2Ppg - h1Ppg,
      });
    }
  }

  clubs.sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.slug.localeCompare(b.slug));
  const table: RecapClubRow[] = clubs.map((r, i) => ({ ...r, rank: i + 1 }));
  const bySlug = new Map(table.map((r) => [r.slug, r]));
  const rankOf = (slug: string) => bySlug.get(slug)?.rank ?? 99;

  const matchList = [...uniqueMatches.values()].sort((a, b) => a.date.localeCompare(b.date) || a.home.localeCompare(b.home));
  const dates = matchList.map((m) => m.date).sort();
  const totalGoals = matchList.reduce((acc, m) => acc + m.total, 0);
  const s2526 = matchList.filter((m) => m.season === '2025-2026').length;
  const s2627 = matchList.filter((m) => m.season === '2026-2027').length;
  const homeWins = matchList.filter((m) => m.hg > m.ag).length;
  const draws = matchList.filter((m) => m.hg === m.ag).length;
  const awayWins = matchList.filter((m) => m.hg < m.ag).length;
  const xgCoveredList = matchList.filter((m) => m.hxg != null && m.axg != null);
  const xgUnderstat = xgCoveredList.filter((m) => m.xgSource === 'Understat').length;
  const xgFotmob = xgCoveredList.filter((m) => m.xgSource === 'FotMob').length;

  const fullYear = table.filter((r) => r.span === 'full');

  /* ---------- Event-level analysis across all 374 match files ---------- */

  let eventCovered = 0;
  let goalEventsMatched = 0;
  let penGoalsTotal = 0;
  let yellowTotal = 0;
  let directRedTotal = 0;
  let secondYellowTotal = 0;

  const ptsBehind = new Map<string, { pts: number; wins: number }>();
  const ptsDrop = new Map<string, number>();
  const late85For = new Map<string, number>();
  const late85Ag = new Map<string, number>();
  const late90For = new Map<string, number>();
  const late90Ag = new Map<string, number>();
  const earliestGoals: (RecapGoalMoment & { sortKey: number })[] = [];
  const latestWinners: (RecapGoalMoment & { sortKey: number })[] = [];

  const hatTricks: RecapHatTrick[] = [];
  const penScoredClub = new Map<string, number>();
  const penConcededClub = new Map<string, number>();
  const penScoredPlayer = new Map<string, { player: string; club: string; v: number; season: string }>();
  const yellowClub = new Map<string, number>();
  const redClub = new Map<string, { direct: number; secondYellow: number }>();
  const yellowPlayer = new Map<string, { player: string; club: string; v: number; season: string }>();
  const redPlayer = new Map<string, { player: string; club: string; v: number; season: string }>();

  const inc = (map: Map<string, number>, k: string, by = 1) => map.set(k, (map.get(k) ?? 0) + by);
  const incPlayer = (
    map: Map<string, { player: string; club: string; v: number; season: string }>,
    player: string,
    club: string,
    season: string,
  ) => {
    const key = `${playerKey(player)}|${club}`;
    const cur = map.get(key);
    if (cur) {
      cur.v += 1;
      if (season > cur.season) cur.season = season;
    } else {
      map.set(key, { player, club, v: 1, season });
    }
  };

  for (const m of matchList) {
    if (!m.id) continue;
    const path = join(PUB, 'match', `${m.id}.json`);
    if (!existsSync(path)) continue;
    const mf = JSON.parse(readFileSync(path, 'utf-8')) as RawMatchFile;
    const evs = mf.events ?? [];
    if (!evs.length) continue;
    eventCovered += 1;

    // Goals sorted canonically by minute (base*100 + added, stable original index)
    const goalEvs = evs
      .map((e, idx) => ({ e, idx, pm: parseMinute(e.minute) }))
      .filter(({ e }) => e.type === 'goal' || e.type === 'pen_goal' || e.type === 'own_goal')
      .sort((a, b) => a.pm.sortKey - b.pm.sortKey || a.idx - b.idx);

    goalEventsMatched += goalEvs.length;

    let hs = 0, as_ = 0;
    let hTrailed = false, aTrailed = false;
    let hLed = false, aLed = false;
    const wSide: 'home' | 'away' | null = m.hg > m.ag ? 'home' : m.ag > m.hg ? 'away' : null;
    let decisive: (RecapGoalMoment & { sortKey: number }) | null = null;

    const hatMap = new Map<string, { player: string; club: string; mins: string[] }>();

    for (const { e, pm } of goalEvs) {
      const prevH = hs, prevA = as_;
      if (e.side === 'home') hs += 1;
      else as_ += 1;

      if (hs < as_) { hTrailed = true; aLed = true; }
      else if (hs > as_) { aTrailed = true; hLed = true; }

      const scorerClub = e.side === 'home' ? m.home : m.away;
      const concClub = e.side === 'home' ? m.away : m.home;
      const pname = (e.player ?? '').trim();
      const pkey = playerKey(pname);

      if (pm.base >= 85) {
        inc(late85For, scorerClub);
        inc(late85Ag, concClub);
      }
      if (pm.base >= 90) {
        inc(late90For, scorerClub);
        inc(late90Ag, concClub);
      }

      if (pm.base <= 1) {
        earliestGoals.push({
          id: m.id,
          date: m.date,
          minute: String(e.minute ?? '1'),
          player: pname,
          key: pkey,
          playerSeason: resolvePlayerSeason(scorerClub, pkey, m.season),
          club: scorerClub,
          home: m.home,
          away: m.away,
          hg: m.hg,
          ag: m.ag,
          type: e.type,
          sortKey: pm.sortKey,
        });
      }

      if (wSide === 'home') {
        if (prevH <= prevA && hs > as_) {
          decisive = {
            id: m.id, date: m.date, minute: String(e.minute ?? ''), player: pname, key: pkey,
            playerSeason: resolvePlayerSeason(m.home, pkey, m.season),
            club: m.home, home: m.home, away: m.away, hg: m.hg, ag: m.ag, type: e.type, sortKey: pm.sortKey,
          };
        } else if (hs <= as_) {
          decisive = null;
        }
      } else if (wSide === 'away') {
        if (prevA <= prevH && as_ > hs) {
          decisive = {
            id: m.id, date: m.date, minute: String(e.minute ?? ''), player: pname, key: pkey,
            playerSeason: resolvePlayerSeason(m.away, pkey, m.season),
            club: m.away, home: m.home, away: m.away, hg: m.hg, ag: m.ag, type: e.type, sortKey: pm.sortKey,
          };
        } else if (as_ <= hs) {
          decisive = null;
        }
      }

      if ((e.type === 'goal' || e.type === 'pen_goal') && pname) {
        const hk = `${scorerClub}|${pkey}`;
        const cur = hatMap.get(hk);
        if (cur) cur.mins.push(String(e.minute ?? ''));
        else hatMap.set(hk, { player: pname, club: scorerClub, mins: [String(e.minute ?? '')] });
      }
    }

    if (decisive && decisive.sortKey >= 9000) latestWinners.push(decisive);

    for (const v of hatMap.values()) {
      if (v.mins.length >= 3) {
        const pkey = playerKey(v.player);
        hatTricks.push({
          id: m.id,
          date: m.date,
          player: v.player,
          key: pkey,
          playerSeason: resolvePlayerSeason(v.club, pkey, m.season),
          club: v.club,
          home: m.home,
          away: m.away,
          hg: m.hg,
          ag: m.ag,
          goals: v.mins.length,
          minutes: v.mins,
        });
      }
    }

    const hPts = m.hg > m.ag ? 3 : m.hg === m.ag ? 1 : 0;
    const aPts = m.ag > m.hg ? 3 : m.hg === m.ag ? 1 : 0;
    if (hTrailed && hPts > 0) {
      const cur = ptsBehind.get(m.home) ?? { pts: 0, wins: 0 };
      ptsBehind.set(m.home, { pts: cur.pts + hPts, wins: cur.wins + (hPts === 3 ? 1 : 0) });
    }
    if (aTrailed && aPts > 0) {
      const cur = ptsBehind.get(m.away) ?? { pts: 0, wins: 0 };
      ptsBehind.set(m.away, { pts: cur.pts + aPts, wins: cur.wins + (aPts === 3 ? 1 : 0) });
    }
    if (hLed && hPts < 3) inc(ptsDrop, m.home, 3 - hPts);
    if (aLed && aPts < 3) inc(ptsDrop, m.away, 3 - aPts);

    // Penalties & Cards across all events
    for (const e of evs) {
      const club = e.side === 'home' ? m.home : m.away;
      const opp = e.side === 'home' ? m.away : m.home;
      const pname = (e.player ?? '').trim();
      if (e.type === 'pen_goal') {
        penGoalsTotal += 1;
        inc(penScoredClub, club);
        inc(penConcededClub, opp);
        if (pname) incPlayer(penScoredPlayer, pname, club, m.season);
      } else if (e.type === 'yellow') {
        yellowTotal += 1;
        inc(yellowClub, club);
        if (pname) incPlayer(yellowPlayer, pname, club, m.season);
      } else if (e.type === 'red') {
        directRedTotal += 1;
        const cur = redClub.get(club) ?? { direct: 0, secondYellow: 0 };
        cur.direct += 1;
        redClub.set(club, cur);
        if (pname) incPlayer(redPlayer, pname, club, m.season);
      } else if (e.type === 'second_yellow') {
        secondYellowTotal += 1;
        const cur = redClub.get(club) ?? { direct: 0, secondYellow: 0 };
        cur.secondYellow += 1;
        redClub.set(club, cur);
        if (pname) incPlayer(redPlayer, pname, club, m.season);
      }
    }
  }

  /* ---------- Month-by-month goals/match ---------- */
  const monthMap = new Map<string, { matches: number; goals: number }>();
  for (const m of matchList) {
    const ym = m.date.slice(0, 7);
    const cur = monthMap.get(ym) ?? { matches: 0, goals: 0 };
    cur.matches += 1;
    cur.goals += m.total;
    monthMap.set(ym, cur);
  }
  const months: RecapMonthRow[] = [...monthMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ym, v]) => ({ ym, matches: v.matches, goals: v.goals, avg: v.goals / v.matches }));

  /* ---------- Home vs Away, Top-5 Mini-League & Giant Killers ---------- */
  const top5Slugs = table.slice(0, 5).map((r) => r.slug);
  const top5Set = new Set(top5Slugs);
  const miniMap = new Map<string, { mp: number; w: number; d: number; l: number; gf: number; ga: number; pts: number }>();
  for (const s of top5Slugs) miniMap.set(s, { mp: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 });
  const giantMap = new Map<string, { mp: number; w: number; d: number; l: number; gf: number; ga: number; pts: number }>();
  let top5Matches = 0;

  const addMini = (
    map: Map<string, { mp: number; w: number; d: number; l: number; gf: number; ga: number; pts: number }>,
    slug: string,
    gf: number,
    ga: number,
  ) => {
    const cur = map.get(slug) ?? { mp: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
    const pts = gf > ga ? 3 : gf === ga ? 1 : 0;
    cur.mp += 1;
    cur.gf += gf;
    cur.ga += ga;
    cur.pts += pts;
    if (pts === 3) cur.w += 1;
    else if (pts === 1) cur.d += 1;
    else cur.l += 1;
    map.set(slug, cur);
  };

  for (const m of matchList) {
    const hTop = top5Set.has(m.home);
    const aTop = top5Set.has(m.away);
    if (hTop && aTop) {
      top5Matches += 1;
      addMini(miniMap, m.home, m.hg, m.ag);
      addMini(miniMap, m.away, m.ag, m.hg);
    } else if (hTop && !aTop) {
      addMini(giantMap, m.away, m.ag, m.hg);
    } else if (!hTop && aTop) {
      addMini(giantMap, m.home, m.hg, m.ag);
    }
  }

  const toMiniRows = (map: Map<string, { mp: number; w: number; d: number; l: number; gf: number; ga: number; pts: number }>): RecapMiniRow[] =>
    [...map.entries()]
      .map(([slug, v]) => ({ slug, ...v, gd: v.gf - v.ga, ppg: v.mp ? v.pts / v.mp : 0 }))
      .sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || b.ppg - a.ppg || a.slug.localeCompare(b.slug));

  const homeAway = fullYear
    .map((r) => ({
      slug: r.slug,
      hMp: r.home.mp,
      hW: r.home.w,
      hD: r.home.d,
      hL: r.home.l,
      hPts: r.home.pts,
      hPpg: r.home.ppg,
      aMp: r.away.mp,
      aW: r.away.w,
      aD: r.away.d,
      aL: r.away.l,
      aPts: r.away.pts,
      aPpg: r.away.ppg,
      split: r.home.ppg - r.away.ppg,
    }))
    .sort((a, b) => b.hPpg - a.hPpg || b.hPts - a.hPts);

  /* ---------- Biggest xG Upsets ---------- */
  const xgUpsets: RecapXgUpset[] = [];
  for (const m of xgCoveredList) {
    if (m.hg === m.ag) continue;
    const homeWon = m.hg > m.ag;
    const xgDiff = homeWon ? m.hxg! - m.axg! : m.axg! - m.hxg!;
    if (xgDiff < 0) {
      xgUpsets.push({
        id: m.id,
        date: m.date,
        home: m.home,
        away: m.away,
        hg: m.hg,
        ag: m.ag,
        hxg: m.hxg!,
        axg: m.axg!,
        winner: homeWon ? m.home : m.away,
        loser: homeWon ? m.away : m.home,
        xgDiff,
        source: m.xgSource ?? 'Understat',
      });
    }
  }
  xgUpsets.sort((a, b) => a.xgDiff - b.xgDiff || b.date.localeCompare(a.date));

  /* ---------- Carriers & Existing Highlights ---------- */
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

  const maxCsVal = Math.max(...fullYear.map((r) => r.cs));
  const mostCleanSheets = fullYear
    .filter((r) => r.cs === maxCsVal)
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
    .slice(0, 5)
    .map((r) => ({ slug: r.slug, n: r.maxWin, from: r.maxWinRange![0], to: r.maxWinRange![1] }));

  const longestUnbeaten = [...fullYear]
    .filter((r) => r.maxUnbRange)
    .sort((a, b) => b.maxUnb - a.maxUnb || a.rank - b.rank)
    .slice(0, 5)
    .map((r) => ({ slug: r.slug, n: r.maxUnb, from: r.maxUnbRange![0], to: r.maxUnbRange![1] }));

  const sortCountMap = (m: Map<string, number>, limit = 8) =>
    [...m.entries()]
      .sort((a, b) => b[1] - a[1] || rankOf(a[0]) - rankOf(b[0]))
      .slice(0, limit)
      .map(([slug, n]) => ({ slug, n }));

  const sortPlayerMap = (
    m: Map<string, { player: string; club: string; v: number; season: string }>,
    limit = 8,
  ): RecapPlayerStat[] =>
    [...m.values()]
      .sort((a, b) => b.v - a.v || a.player.localeCompare(b.player))
      .slice(0, limit)
      .map((x) => {
        const key = playerKey(x.player);
        return {
          player: x.player,
          key,
          club: x.club,
          playerSeason: resolvePlayerSeason(x.club, key, x.season),
          v: x.v,
        };
      });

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
      xgCovered: xgCoveredList.length,
      xgUnderstat,
      xgFotmob,
      eventCovered,
      goalEventsMatched,
      penGoalsTotal,
      yellowTotal,
      directRedTotal,
      secondYellowTotal,
    },
    table,
    attackingKings: ATTACKING_KINGS,
    carriers,
    xgPerf: {
      clubs: xgClubRows.sort((a, b) => b.attDiff - a.attDiff),
    },
    drama: {
      ptsFromBehind: [...ptsBehind.entries()]
        .sort((a, b) => b[1].pts - a[1].pts || b[1].wins - a[1].wins || rankOf(a[0]) - rankOf(b[0]))
        .slice(0, 8)
        .map(([slug, v]) => ({ slug, pts: v.pts, wins: v.wins })),
      ptsDropped: [...ptsDrop.entries()]
        .sort((a, b) => b[1] - a[1] || rankOf(a[0]) - rankOf(b[0]))
        .slice(0, 8)
        .map(([slug, pts]) => ({ slug, pts })),
      late85For: sortCountMap(late85For, 6),
      late85Against: sortCountMap(late85Ag, 6),
      late90For: sortCountMap(late90For, 6),
      late90Against: sortCountMap(late90Ag, 6),
      earliestGoals: earliestGoals
        .sort((a, b) => a.sortKey - b.sortKey || a.date.localeCompare(b.date))
        .map((x): RecapGoalMoment => ({
          id: x.id, date: x.date, minute: x.minute, player: x.player, key: x.key,
          playerSeason: x.playerSeason, club: x.club, home: x.home, away: x.away, hg: x.hg, ag: x.ag, type: x.type,
        })),
      latestWinners: latestWinners
        .sort((a, b) => b.sortKey - a.sortKey || b.date.localeCompare(a.date))
        .slice(0, 8)
        .map((x): RecapGoalMoment => ({
          id: x.id, date: x.date, minute: x.minute, player: x.player, key: x.key,
          playerSeason: x.playerSeason, club: x.club, home: x.home, away: x.away, hg: x.hg, ag: x.ag, type: x.type,
        })),
    },
    streaks: {
      win: longestWin,
      unbeaten: longestUnbeaten,
      cleanSheet: csStreaks.sort((a, b) => b.n - a.n || rankOf(a.slug) - rankOf(b.slug)).slice(0, 5),
      winless: winlessStreaks.sort((a, b) => b.n - a.n || rankOf(a.slug) - rankOf(b.slug)).slice(0, 5),
      twoHalf: twoHalfRows.sort((a, b) => b.delta - a.delta),
      months,
    },
    venues: {
      homeAway,
      top5Slugs,
      top5Matches,
      top5Mini: toMiniRows(miniMap),
      giantKillers: toMiniRows(giantMap).slice(0, 10),
    },
    chaos: {
      xgUpsets: xgUpsets.slice(0, 8),
      hatTricks: hatTricks.sort((a, b) => a.date.localeCompare(b.date)),
      penScoredClub: sortCountMap(penScoredClub, 6),
      penConcededClub: sortCountMap(penConcededClub, 6),
      penScoredPlayer: sortPlayerMap(penScoredPlayer, 6),
      yellowClub: sortCountMap(yellowClub, 6),
      redClub: [...redClub.entries()]
        .map(([slug, v]) => ({ slug, n: v.direct + v.secondYellow, direct: v.direct, secondYellow: v.secondYellow }))
        .sort((a, b) => b.n - a.n || b.direct - a.direct || rankOf(a.slug) - rankOf(b.slug))
        .slice(0, 6),
      yellowPlayer: sortPlayerMap(yellowPlayer, 6),
      redPlayer: sortPlayerMap(redPlayer, 6),
    },
    highlights: {
      highestScoring,
      biggestWins,
      bestAttack,
      bestDefense,
      mostCleanSheets,
      bestHome,
      bestAway,
      longestWin: longestWin.slice(0, 3),
      longestUnbeaten: longestUnbeaten.slice(0, 3),
    },
  };

  return cached;
}
