// Build-time data for /demo. Reads the same built files as the main site, so a
// normal data refresh updates the demo with no extra step. Writes nothing.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getClubIndex, getLeagueMatchweeks, getLeagueSeason, getMatches, getPlayers } from '@/lib/data';
import { playerKey } from './key';
import type {
  Club, ClubData, ClubMap, ClubMatch, Goal, HomeData, Leader, LeaderKey, MatchFile, MetricStrip,
  PctMetric, Player, PlayerFile, RoundMatch, Row, Side, ViewKey, Zone,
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

const row = (r: object): Row => {
  const x = r as AnyRow;
  return {
    s: String(x.slug), mp: num(x.mp), w: num(x.w), d: num(x.d), l: num(x.l),
    gf: num(x.gf), ga: num(x.ga), pts: num(x.pts),
  };
};
const rows = (list: unknown): Row[] => (Array.isArray(list) ? list.map((r) => row(r as object)) : []);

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

const SCORE = /^(\d+)\s*[–-]\s*(\d+)$/;

function goalsOf(id: string | null): Goal[] {
  const f = id ? matchFile(id) : null;
  if (!f) return [];
  return f.events
    .filter((e) => e.type === 'goal' || e.type === 'pen_goal' || e.type === 'own_goal')
    .map((e) => ({
      side: e.side,
      min: e.minute,
      player: e.player ?? '',
      kind: e.type === 'pen_goal' ? 'pen' : e.type === 'own_goal' ? 'own' : 'goal',
    }));
}

interface RawRound {
  wk: number;
  matches: { date: string; time: string | null; home: string; away: string; score: string | null; matchId: string | null; stadium: string | null }[];
}

function round(r: RawRound): { wk: number; matches: RoundMatch[] } {
  return {
    wk: r.wk,
    matches: r.matches.map((m) => {
      const s = SCORE.exec((m.score ?? '').trim());
      return {
        id: m.matchId, date: m.date, time: m.time, home: m.home, away: m.away,
        hs: s ? +s[1] : null, as: s ? +s[2] : null, venue: m.stadium,
        goals: goalsOf(m.matchId),
        hasPage: !!m.matchId && existsSync(join(PUB, 'match', `${m.matchId}.json`)),
      };
    }),
  };
}

const VIEWS: ViewKey[] = ['all', 'home', 'away', 'last5'];

export const getHomeData = cache((): HomeData => {
  const season = getSeason();
  const lg = getLeagueSeason(season) as unknown as {
    views: Record<string, object[]>;
    zones: Record<string, Zone>;
    form: Record<string, { result: string; opponent: string; venue: string; date: string }[]>;
    rounds: { last: RawRound | null; next: RawRound | null };
  };
  const mw = getLeagueMatchweeks(season) as unknown as
    { weeks: { wk: number; views: Record<string, object[]> }[] } | null;
  const last = lg.rounds.last ? round(lg.rounds.last) : { wk: 0, matches: [] };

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

  return {
    season,
    week: last.wk,
    clubs: clubMap(),
    views: Object.fromEntries(VIEWS.map((v) => [v, rows(lg.views[v])])) as Record<ViewKey, Row[]>,
    weeks: (mw?.weeks ?? []).filter((w) => w.wk < last.wk).map((w) => ({
      wk: w.wk,
      views: Object.fromEntries(VIEWS.filter((v) => w.views[v]).map((v) => [v, rows(w.views[v])])),
    })),
    zones: lg.zones,
    form: Object.fromEntries(Object.entries(lg.form).map(([slug, list]) => {
      const ms = getMatches(slug);
      return [slug, list.map((f) => ({
        r: f.result,
        id: ms.find((m) => m.date === f.date && m.competition === 'Premier League')?.matchId ?? null,
      }))];
    })),
    last: last.matches,
    next: lg.rounds.next ? round(lg.rounds.next) : null,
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
    const id = m.matchId ?? roundIds().get(`${m.date}|${ha}`) ?? null;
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
  const run = [
    ...h.weeks.map((w) => ({ wk: w.wk, list: w.views.all ?? [] })),
    { wk: h.week, list: h.views.all },
  ].map(({ wk, list }) => {
    const i = list.findIndex((r) => r.s === slug);
    return { wk, rank: i + 1, pts: list[i]?.pts ?? 0 };
  }).filter((x) => x.rank > 0);
  return {
    season: h.season, week: h.week, slug, clubs: h.clubs,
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
