// Build-time data for the public pages. Reads data/built and public/data, so a
// normal data refresh updates every page with no extra step. Writes nothing.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  getClubIndex, getKeepers, getLeagueMatchweeks, getLeagueSeason, getManagers, getMatches, getPlayers, getSeasonRows,
  getSquad, getTeamStats,
} from '@/lib/data';
import { getEuropeData, type EuropeData } from '@/lib/europe';
import type { LeagueMwData, LeagueSeasonData } from '@/lib/types';
import { playerKey } from './key';
import { goalsFrom, runOf, toHome } from './league';
import type {
  Club, ClubData, ClubFile, ClubInfo, ClubMap, ClubMatch, GamesFile, HomeData, Leader, LeaderKey, MatchFile, MetricStrip,
  PctMetric, Player, PlayerFile, PlayerLogFile, PlayerShotFile, Side,
} from './types';

// Module-level memo: React's cache() is per render and does nothing in route handlers.
function cache<A extends string[], R>(fn: (...args: A) => R): (...args: A) => R {
  const seen = new Map<string, R>();
  return (...args) => {
    const k = args.join('|');
    if (!seen.has(k)) seen.set(k, fn(...args));
    return seen.get(k)!;
  };
}

const PUB = join(process.cwd(), 'public', 'data');

function read<T>(path: string): T | null {
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf-8')) as T) : null;
}

const matchFile = cache((id: string) => read<MatchFile>(join(PUB, 'match', `${id}.json`)));

export const getSeason = cache((): string =>
  getClubIndex().map((c) => c.latest).sort().at(-1) ?? '');

export const plClubs = cache((): Club[] => {
  const season = getSeason();
  return getClubIndex()
    .filter((c) => c.seasons.includes(season))
    .map((c) => ({
      slug: c.slug,
      name: c.name,
      short: c.shortName ?? c.name,
      th: c.nameTh ?? c.name,
      color: c.color,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
});

export const clubMap = cache((): ClubMap => Object.fromEntries(plClubs().map((c) => [c.slug, c])));

type AnyRow = Record<string, unknown>;
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/* ---------- Opta (theanalyst.com) season totals ---------- */

type OptaRow = AnyRow & { player_id: number; player: string; contestantClubName: string };
interface OptaPlayers {
  lastUpdated: string;
  attack: { overall: OptaRow[] };
  possession: { chanceCreation: OptaRow[]; passing: OptaRow[] };
  carries: { overall: OptaRow[] };
  defending: { overall: OptaRow[] };
  goalkeeping: { overall: OptaRow[] };
}
interface OptaTeams {
  lastUpdated: string;
  attack: Record<string, AnyRow[]>;
  possession: Record<string, AnyRow[]>;
  defending: Record<string, AnyRow[]>;
  sequences: Record<string, AnyRow[]>;
}
const optaPlayers = cache(() => read<OptaPlayers>(join(PUB, 'analyst', `players-${getSeason()}.json`)));
const optaTeams = cache(() => read<OptaTeams>(join(PUB, 'analyst', `teams-${getSeason()}.json`)));

function optaSlug(name: unknown): string | null {
  const key = playerKey(String(name ?? '')).replace('-and-', '-');
  return plClubs().find((c) => playerKey(c.name).replace('-and-', '-') === key)?.slug ?? null;
}

interface OptaMerged {
  id: number; name: string; key: string; club: string; num: number | null; group: string;
  apps: number; min: number; gls: number; xg: number; sh: number; sot: number;
  ast: number; xa: number; chances: number; passes: number; passPct: number; prog: number;
  tkl: number; rec: number; duelPct: number; duels: number;
  gk: { savePct: number; prevented: number } | null;
}

const optaMerged = cache((): OptaMerged[] => {
  const o = optaPlayers();
  if (!o) return [];
  const by = (list: OptaRow[] | undefined) => new Map((list ?? []).map((r) => [r.player_id, r]));
  const cc = by(o.possession?.chanceCreation);
  const ps = by(o.possession?.passing);
  const ca = by(o.carries?.overall);
  const de = by(o.defending?.overall);
  const gk = by(o.goalkeeping?.overall);
  const base = new Map<number, OptaRow>([...gk, ...by(o.attack?.overall)]);
  const out: OptaMerged[] = [];
  for (const [id, r] of base) {
    const club = optaSlug(r.contestantClubName);
    if (!club) continue;
    const g = gk.get(id);
    out.push({
      id, club, name: r.player, key: playerKey(r.player),
      num: typeof r.shirt_number === 'number' ? r.shirt_number : null,
      group: g ? 'Goalkeeper' : String(r.squad_position ?? ''),
      apps: num(r.apps), min: num(r.mins_played), gls: num(r.goals), xg: num(r.xg),
      sh: num(r.shots), sot: num(r.shots_on_target),
      ast: num(cc.get(id)?.assists), xa: num(cc.get(id)?.xa), chances: num(cc.get(id)?.chances_created),
      passes: num(ps.get(id)?.passes), passPct: num(ps.get(id)?.pass_perc),
      prog: num(ca.get(id)?.progressive_carries),
      tkl: num(de.get(id)?.tackles) + num(de.get(id)?.interceptions), rec: num(de.get(id)?.recoveries),
      duels: num(de.get(id)?.ground_duels), duelPct: num(de.get(id)?.ground_duel_perc),
      gk: g ? { savePct: num(g.save_perc), prevented: num(g.goals_prevented) } : null,
    });
  }
  return out;
});

/* ---------- Home ---------- */

export const getHomeData = cache((): HomeData => {
  const season = getSeason();
  const lg = getLeagueSeason(season) as unknown as LeagueSeasonData;
  const base = toHome(lg);
  const mw = getLeagueMatchweeks(season) as unknown as LeagueMwData | null;
  const pool = optaMerged();
  const top = (f: (p: OptaMerged) => number): Leader[] =>
    [...pool].sort((a, b) => f(b) - f(a) || a.min - b.min).slice(0, 8).filter((p) => f(p) > 0)
      .map((p) => ({ name: p.name, key: p.key, club: p.club, num: p.num, v: f(p), apps: p.apps }));
  const leaders: Record<LeaderKey, Leader[]> = {
    goals: top((p) => p.gls),
    assists: top((p) => p.ast),
    xg: top((p) => p.xg),
    chances: top((p) => p.chances),
  };
  const page = (id: string | null) => !!id && existsSync(join(PUB, 'match', `${id}.json`));
  return {
    ...base,
    prev: mw?.weeks.filter((w) => w.wk < base.week).at(-1)?.views.all.map((r) => r.slug) ?? null,
    form: Object.fromEntries(Object.entries(lg.form).map(([slug, list]) => {
      const ms = getMatches(slug);
      return [slug, base.form[slug].map((f, i) => ({
        ...f, id: (() => { const m = ms.find((x) => x.date === list[i].date && x.competition === 'Premier League'); return m?.detailId ?? m?.matchId ?? null; })(),
      }))];
    })),
    last: base.last.map((m) => ({ ...m, hasPage: page(m.id), goals: m.id ? goalsFrom(matchFile(m.id)?.events) : [] })),
    leaders,
    leadersUpdated: optaPlayers()?.lastUpdated ?? null,
  };
});

/* ---------- Club ---------- */

/** Club pages can lag the league file by a few hours; use the round data to fill the match id. */
const roundIds = cache(() => {
  const m = new Map<string, string>();
  for (const x of getHomeData().last) if (x.id) m.set(`${x.date}|${x.home}|${x.away}`, x.id);
  return m;
});

function clubMatches(slug: string): ClubMatch[] {
  const bySeason = getMatches(slug).filter((m) => m.season === getSeason());
  return bySeason.map((m) => {
    const o = plClubs().find((c) => c.short === m.opponent || c.name === m.opponent);
    const ha = m.venue === 'Away' ? `${o?.slug}|${slug}` : `${slug}|${o?.slug}`;
    const id = m.detailId ?? m.matchId ?? roundIds().get(`${m.date}|${ha}`) ?? null;
    const res = m.result as ClubMatch['res'];
    return {
      id, date: m.date, time: m.time ?? null, comp: m.competition ?? '', round: m.round ?? null,
      venue: m.venue ?? 'Neutral', opp: o?.name ?? m.opponent ?? '', oppSlug: o?.slug ?? null,
      gf: m.gf ?? null, ga: m.ga ?? null, res: res || null,
      pens: m.gfPens != null && m.gaPens != null ? [m.gfPens, m.gaPens] : null,
      hasPage: !!id && !!res && existsSync(join(PUB, 'match', `${id}.json`)),
    } satisfies ClubMatch;
  });
}

function shirtNumbers(slug: string, matches: ClubMatch[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of matches) {
    if (!m.hasPage || !m.id) continue;
    const f = matchFile(m.id);
    if (!f) continue;
    const side: Side = f.home.slug === slug ? 'home' : 'away';
    for (const r of f.playerStats?.[side]?.rows ?? []) {
      const n = parseInt(r.shirtnumber, 10);
      if (Number.isFinite(n)) out.set(playerKey(r.player), n);
    }
  }
  return out;
}

function metrics(): MetricStrip[] {
  const t = optaTeams();
  if (!t) return [];
  const strip = (key: string, list: AnyRow[] | undefined, field: string, per: boolean, extra: Partial<MetricStrip> = {}): MetricStrip | null => {
    const vals: Record<string, number> = {};
    for (const r of list ?? []) {
      const slug = optaSlug(r.contestantClubName ?? r.team);
      const v = r[field];
      if (!slug || typeof v !== 'number') continue;
      if (per && !num(r.played)) continue;
      vals[slug] = per ? v / num(r.played) : v;
    }
    return Object.keys(vals).length ? { key, vals, ...extra } : null;
  };
  return [
    strip('goals', t.attack.overall, 'goals', true),
    strip('xg', t.attack.overall, 'xg', true),
    strip('shots', t.attack.overall, 'total_shots', true),
    strip('box', t.attack.misc, 'tch_in_box', true),
    strip('poss', t.possession.overall, 'pos_perc', false, { pct: true }),
    strip('ga', t.defending.overall, 'goals_against', true, { low: true }),
    strip('xga', t.defending.overall, 'xg_against', true, { low: true }),
    strip('shotsA', t.defending.overall, 'total_shots_against', true, { low: true }),
  ].filter((m): m is MetricStrip => !!m);
}

export const getClubData = cache((slug: string): ClubData => {
  const h = getHomeData();
  const idx = h.views.all.findIndex((r) => r.s === slug);
  const matches = clubMatches(slug);
  const nums = shirtNumbers(slug, matches);
  const squad = getPlayers(slug).seasons[h.season]?.players ?? [];
  const mw = getLeagueMatchweeks(h.season) as unknown as LeagueMwData | null;
  const run = runOf(slug, mw?.weeks ?? [], h.week);
  return {
    season: h.season, week: h.week, slug, clubs: clubMap(),
    row: h.views.all[idx], rank: idx + 1, zone: h.zones[slug] ?? null, run, matches,
    players: squad.filter((p) => (p.min ?? 0) > 0).map((p) => {
      const key = playerKey(p.player);
      return {
        key, name: p.player, num: nums.get(key) ?? null, pos: p.pos ?? '',
        mp: p.mp ?? 0, min: p.min ?? 0, gls: p.gls ?? 0, ast: p.ast ?? 0,
      };
    }),
    metrics: metrics(),
    metricsUpdated: optaTeams()?.lastUpdated ?? null,
  };
});

/* ---------- Players (one JSON per club) ---------- */

const MIN_POOL = 450;

function findOpta(slug: string, name: string, shirt: number | null): OptaMerged | null {
  const club = optaMerged().filter((p) => p.club === slug);
  const key = playerKey(name);
  const exact = club.find((p) => p.key === key);
  if (exact) return exact;
  // Spelling differs between sources: accept the same shirt number plus one shared name part.
  const parts = new Set(key.split('-').filter((x) => x.length > 2));
  const near = club.filter((p) => p.num != null && p.num === shirt && p.key.split('-').some((x) => parts.has(x)));
  return near.length === 1 ? near[0] : null;
}

function percentiles(p: OptaMerged): { pct: PctMetric[]; pool: number } {
  if (p.min < MIN_POOL) return { pct: [], pool: 0 };
  const pool = optaMerged().filter((x) => x.group === p.group && x.min >= MIN_POOL);
  const p90 = (f: (x: OptaMerged) => number) => (x: OptaMerged) => (f(x) / x.min) * 90;
  const defs: [string, (x: OptaMerged) => number, boolean?][] = p.gk
    ? [
        ['savePct', (x) => x.gk?.savePct ?? 0, true],
        ['prevented', (x) => x.gk?.prevented ?? 0],
      ]
    : [
        ['gls', p90((x) => x.gls)],
        ['xg', p90((x) => x.xg)],
        ['sh', p90((x) => x.sh)],
        ['ast', p90((x) => x.ast)],
        ['chances', p90((x) => x.chances)],
        ['passPct', (x) => x.passPct, true],
        ['prog', p90((x) => x.prog)],
        ['tkl', p90((x) => x.tkl)],
        ['duelPct', (x) => x.duelPct, true],
      ];
  return {
    pool: pool.length,
    pct: defs.map(([key, f, isPct]) => {
      const v = f(p);
      const below = pool.filter((x) => f(x) < v).length;
      const same = pool.filter((x) => f(x) === v).length;
      return { key, v, p: Math.round(((below + (same - 1) / 2) / Math.max(1, pool.length - 1)) * 100), pct: isPct };
    }),
  };
}

export const getPlayerFile = cache((slug: string): PlayerFile => {
  const season = getSeason();
  const matches = clubMatches(slug).filter((m) => m.hasPage);
  const nums = shirtNumbers(slug, matches);
  const squad = getPlayers(slug).seasons[season]?.players ?? [];
  const players = squad.filter((p) => (p.min ?? 0) > 0).map((p): Player => {
    const key = playerKey(p.player);
    const shirt = nums.get(key) ?? null;
    const o = findOpta(slug, p.player, shirt);
    const log: Player['log'] = [];
    const shots: Player['shots'] = [];
    let shotMatches = 0;
    for (const m of matches) {
      const f = matchFile(m.id!);
      if (!f) continue;
      const side: Side = f.home.slug === slug ? 'home' : 'away';
      const r = f.playerStats?.[side]?.rows.find((x) => playerKey(x.player) === key);
      if (!r) continue;
      log.push({
        id: m.id!, date: m.date, comp: m.comp, ha: side, opp: m.opp, oppSlug: m.oppSlug,
        gf: m.gf ?? 0, ga: m.ga ?? 0, min: parseInt(r.minutes, 10) || 0,
        g: parseInt(r.goals, 10) || 0, a: parseInt(r.assists, 10) || 0,
      });
      const list = f.tactical?.shots;
      if (!list?.length) continue;
      shotMatches += 1;
      for (const s of list) {
        if (s.side === side && playerKey(s.player) === key)
          shots.push({ id: m.id!, min: s.minute, x: s.x, y: s.y, xg: s.xg, goal: s.isGoal });
      }
    }
    const pc = o ? percentiles(o) : { pct: [], pool: 0 };
    return {
      key, name: p.player, num: shirt ?? o?.num ?? null, pos: p.pos ?? '',
      nation: p.nation ? p.nation.split(' ').at(-1) ?? null : null, age: p.age ?? null,
      all: {
        mp: p.mp ?? 0, starts: p.starts ?? 0, min: p.min ?? 0, gls: p.gls ?? 0, ast: p.ast ?? 0,
        sh: p.sh ?? null, sot: p.sot ?? null, y: p.crdY ?? 0, r: p.crdR ?? 0,
      },
      pl: o ? { apps: o.apps, min: o.min, gls: o.gls, ast: o.ast, sh: o.sh, sot: o.sot, xg: o.xg, xa: o.xa } : null,
      pct: pc.pct, pool: pc.pool, group: o?.group ?? null,
      log, shots, shotMatches,
    };
  });
  return { season, club: slug, updated: optaPlayers()?.lastUpdated ?? null, clubs: clubMap(), players };
});

/* ---------- all seasons, all clubs ---------- */

export const allSeasons = cache((): string[] =>
  [...new Set(getClubIndex().flatMap((c) => c.seasons))].sort());

export const allClubs = cache((): ClubInfo[] =>
  getClubIndex()
    .map((c) => ({
      slug: c.slug, name: c.name, short: c.shortName ?? c.name, th: c.nameTh ?? c.name, color: c.color,
      seasons: c.seasons, mgr: getManagers(c.slug).length > 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name)));

const slugByName = cache((): Map<string, string> => {
  const m = new Map<string, string>([["nott'ham forest", 'nottingham-forest'], ['manchester utd', 'man-utd'], ['newcastle utd', 'newcastle-united']]);
  for (const c of getClubIndex()) {
    m.set(c.name.toLowerCase(), c.slug);
    if (c.shortName) m.set(c.shortName.toLowerCase(), c.slug);
  }
  return m;
});

const published = (slug: string, kind: string) => allSeasons().filter((s) => existsSync(join(PUB, slug, `${kind}-${s}.json`)));

export const getClubFile = cache((slug: string): ClubFile => {
  const k = getKeepers(slug);
  const wages = Object.entries(getSquad(slug).seasons ?? {}).map(([season, s]) => ({
    season,
    weekly: s.summary?.grossWeekly ?? (s.players.reduce((n, p) => n + (p.weeklyGross ?? 0), 0) || null),
    yearly: s.summary?.grossYearly ?? (s.players.reduce((n, p) => n + (p.yearlyGross ?? 0), 0) || null),
    players: s.players.length,
  })).sort((a, b) => a.season.localeCompare(b.season));
  const xgIn: ClubFile['xgIn'] = {};
  const played = getMatches(slug).filter((m) => m.competition === 'Premier League' && m.xg != null && m.xga != null && m.gf != null && m.ga != null);
  const providerBySeason = new Map<string, string>();
  for (const m of played) {
    const source = m.xgSource ?? 'Understat';
    if (source === 'Understat' || !providerBySeason.has(m.season)) providerBySeason.set(m.season, source);
  }
  for (const m of played) {
    if (m.competition !== 'Premier League' || m.xg == null || m.xga == null || m.gf == null || m.ga == null) continue;
    const provider = providerBySeason.get(m.season) ?? 'Understat';
    if ((m.xgSource ?? 'Understat') !== provider) continue;
    const s = (xgIn[m.season] ??= { n: 0, gf: 0, ga: 0, provider });
    s.n++; s.gf += m.gf; s.ga += m.ga;
  }
  return {
    slug, rows: getSeasonRows(slug), team: getTeamStats(slug), stints: getManagers(slug),
    gk: k.perGkSeason, gkComp: k.perGkComp ?? [],
    psxg: k.psxg.filter((p) => p.psxg != null), psxgGk: k.psxgPerGk.filter((p) => p.psxg != null),
    wages, xgIn, has: { players: published(slug, 'players'), squad: published(slug, 'squad') },
  };
});

/**
 * Finished matches without a report in public/data/match, built from the clubs' result rows and the league rounds.
 * They share 16 files, by first character of the id: one file each would pass the host's 20,000 file limit.
 */
const basicMatches = cache((): Map<string, MatchFile> => {
  const names = new Map(getClubIndex().map((c) => [c.slug, c.name]));
  const stadiums = new Map<string, string>();
  const scanned = new Set<string>();
  const out = new Map<string, MatchFile>();
  for (const c of getClubIndex()) {
    for (const m of getMatches(c.slug)) {
      const id = m.matchId;
      if (!id || !/^[0-9a-f]{8}$/.test(id) || !m.result || m.gf == null || m.ga == null || !m.opponent) continue;
      if ([id, m.detailId].some((x) => x && existsSync(join(PUB, 'match', `${x}.json`)))) continue;
      const own = {
        slug: c.slug, name: c.name, score: m.gf, pens: m.gfPens ?? null,
        manager: null, captain: m.captain ?? null, formation: m.formation ?? null,
      };
      const seen = out.get(id);
      if (seen) {
        // the other club's row adds its own captain and formation
        const side: Side = seen.home.slug === c.slug ? 'home' : 'away';
        seen[side] = own;
        seen.attendance ??= m.attendance == null ? null : Number(m.attendance).toLocaleString('en-GB');
        continue;
      }
      const slug = slugByName().get(m.opponent.toLowerCase()) ?? null;
      const opp = {
        slug, name: (slug && names.get(slug)) || m.opponent, score: m.ga, pens: m.gaPens ?? null,
        manager: null, captain: null, formation: m.oppFormation ?? null,
      };
      // on neutral ground the report address still names the nominal home side first
      const first = m.reportUrl?.split('/').pop()?.startsWith(`${c.name.replace(/ & /g, '-and-').replace(/ /g, '-')}-`);
      const atHome = m.venue === 'Neutral' ? !!first : m.venue !== 'Away';
      if (!scanned.has(m.season)) {
        scanned.add(m.season);
        const weeks = (getLeagueMatchweeks(m.season) as unknown as LeagueMwData | null)?.weeks ?? [];
        for (const w of weeks) for (const x of w.matches ?? []) if (x.matchId && x.stadium) stadiums.set(x.matchId, x.stadium);
      }
      out.set(id, {
        id, basic: true, season: m.season, date: m.date, kickoff: m.time ?? null, competition: m.competition ?? '', round: m.round ?? null,
        venue: stadiums.get(id) ?? null, attendance: m.attendance == null ? null : Number(m.attendance).toLocaleString('en-GB'),
        referee: m.referee ?? null, home: atHome ? own : opp, away: atHome ? opp : own,
        events: [], pitch: null, teamStats: null, playerStats: null, reportUrl: m.reportUrl ?? null,
      });
    }
  }
  return out;
});
export const BASIC_KEYS = [...'0123456789abcdef'];
export const getBasicFile = (key: string): Record<string, MatchFile> =>
  Object.fromEntries([...basicMatches()].filter(([id]) => id[0] === key));

const GAME_COLS = [
  'season', 'date', 'time', 'competition', 'round', 'venue', 'result', 'gf', 'ga', 'gfPens', 'gaPens', 'opponent',
  'possession', 'attendance', 'captain', 'formation', 'oppFormation', 'referee', 'notes', 'xg', 'xga', 'xgSource', 'xgSourceURL',
] as const;

export const getGamesFile = cache((slug: string): GamesFile => ({
  cols: [...GAME_COLS, 'id', 'oppSlug'],
  rows: getMatches(slug).map((m) => {
    const oppSlug = slugByName().get((m.opponent ?? '').toLowerCase()) ?? null;
    const ha = m.venue === 'Away' ? `${oppSlug}|${slug}` : `${slug}|${oppSlug}`;
    const id = [m.detailId, m.matchId, roundIds().get(`${m.date}|${ha}`)]
      .find((x) => x && (basicMatches().has(x) || existsSync(join(PUB, 'match', `${x}.json`)))) ?? null;
    return [...GAME_COLS.map((c) => m[c] ?? null), id, oppSlug];
  }),
}));

type FullMatch = MatchFile & {
  shots?: { minute: number; side: Side; player: string; x: number; y: number; xg: number; result: string }[] | null;
};

function seasonMatchFiles(season: string): FullMatch[] {
  const ids = new Set<string>();
  for (const c of getClubIndex()) {
    if (!c.seasons.includes(season)) continue;
    for (const m of getMatches(c.slug)) {
      const id = m.season === season ? m.detailId ?? m.matchId : null;
      if (id) ids.add(id);
    }
  }
  // read without the memo: a whole season of files is large and needed once
  return [...ids].map((id) => read<FullMatch>(join(PUB, 'match', `${id}.json`))).filter((m): m is FullMatch => !!m)
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
}

export function getPlayerLog(season: string): PlayerLogFile {
  const out: PlayerLogFile = { season, log: {}, num: {}, matches: [] };
  for (const f of seasonMatchFiles(season)) {
    const i = out.matches.push([
      f.id, f.date, f.competition, f.home.slug, f.away.slug, f.home.name, f.away.name, f.home.score, f.away.score,
    ]) - 1;
    for (const side of ['home', 'away'] as const) {
      const slug = f[side].slug;
      if (!slug) continue;
      for (const r of f.playerStats?.[side]?.rows ?? []) {
        const key = playerKey(r.player ?? '');
        if (!key) continue;
        ((out.log[slug] ??= {})[key] ??= []).push([i, parseInt(r.minutes, 10) || 0, parseInt(r.goals, 10) || 0, parseInt(r.assists, 10) || 0]);
        const n = parseInt(r.shirtnumber, 10);
        if (Number.isFinite(n)) (out.num[slug] ??= {})[key] = n;
      }
    }
  }
  return out;
}

/** Seasons with Understat shots in the match files. */
export const shotSeasons = () => allSeasons().filter((s) => s >= '2014' && s < getSeason());

export function getPlayerShots(season: string): PlayerShotFile {
  const out: PlayerShotFile = { shots: {}, matches: {} };
  for (const f of seasonMatchFiles(season)) {
    if (!f.shots?.length) continue;
    for (const side of ['home', 'away'] as const) {
      const slug = f[side].slug;
      if (slug) out.matches[slug] = (out.matches[slug] ?? 0) + 1;
    }
    for (const s of f.shots) {
      const slug = f[s.side].slug;
      if (!slug || s.result === 'OwnGoal') continue;
      ((out.shots[slug] ??= {})[playerKey(s.player)] ??= []).push([
        f.id, s.minute, +s.x.toFixed(3), +s.y.toFixed(3), +s.xg.toFixed(3), s.result === 'Goal' ? 1 : 0,
      ]);
    }
  }
  return out;
}

/** Season, then club: how many league matches have xG, so totals can be divided fairly. */
export function xgMatches(): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const { slug } of getClubIndex())
    for (const m of getMatches(slug)) {
      if (m.competition !== 'Premier League' || m.xg == null || m.xga == null || m.gf == null || m.ga == null) continue;
      const s = (out[m.season] ??= {});
      s[slug] = (s[slug] ?? 0) + 1;
    }
  return out;
}

/** European record; a match keeps its id only when it has a page to open. */
export function getEuropeFile(): EuropeData {
  const d = getEuropeData();
  const page = (id: string | null) => (id && existsSync(join(PUB, 'match', `${id}.json`)) ? id : null);
  return {
    ...d,
    bySeason: d.bySeason.map((s) => ({
      ...s, campaigns: s.campaigns.map((c) => ({ ...c, matches: c.matches.map((m) => ({ ...m, matchId: page(m.matchId) })) })),
    })),
  };
}
