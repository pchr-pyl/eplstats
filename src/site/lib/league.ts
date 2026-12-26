// League season file -> what the home and club pages read. Pure, used at build time and in the browser.
import type { LeagueMwData, LeagueRoundMatch, LeagueSeasonData } from '@/lib/types';
import type { Goal, HomeData, MatchFile, RoundMatch, Row, ViewKey } from './types';

export const VIEWS: ViewKey[] = ['all', 'home', 'away', 'last5', 'xg'];
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const opt = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function toRow(r: object): Row {
  const x = r as Record<string, unknown>;
  const out: Row = {
    s: String(x.slug), mp: num(x.mp), w: num(x.w), d: num(x.d), l: num(x.l), gf: num(x.gf), ga: num(x.ga), pts: num(x.pts),
  };
  if (opt(x.xpts) != null) { out.xg = opt(x.xg); out.xga = opt(x.xga); out.xpts = opt(x.xpts); }
  return out;
}
export const toRows = (list: unknown): Row[] => (Array.isArray(list) ? list.map((r) => toRow(r as object)) : []);

const SCORE = /^(\d+)\s*[–-]\s*(\d+)$/;
/** Match reports are published for 1992-2000 and from 2014 on. */
export const hasDetail = (season: string) => season < '2000' || season >= '2014';

export function toRound(m: LeagueRoundMatch, page: boolean): RoundMatch {
  const s = SCORE.exec((m.score ?? '').trim());
  const id = m.matchId ?? m.detailId ?? null;
  return {
    id, date: m.date, time: m.time || null, home: m.home ?? '', away: m.away ?? '',
    hs: s ? +s[1] : null, as: s ? +s[2] : null, venue: m.stadium ?? null, referee: m.referee ?? null, h2h: m.h2h ?? null,
    goals: null, hasPage: !!id && !!s && page,
  };
}

export function goalsFrom(events: MatchFile['events'] | undefined): Goal[] {
  return (events ?? []).flatMap((e): Goal[] => {
    const kind = e.type === 'goal' ? 'goal' : e.type === 'pen_goal' ? 'pen' : e.type === 'own_goal' ? 'own' : null;
    return kind ? [{ side: e.side, min: e.minute ?? '', player: e.player ?? '', kind }] : [];
  });
}

export function toHome(lg: LeagueSeasonData): HomeData {
  const page = hasDetail(lg.season);
  const last = lg.rounds.last;
  const cs = Math.max(0, ...lg.views.all.map((r) => r.cs ?? 0));
  const best = lg.views.all.find((r) => r.cs === cs);
  const xg = lg.summary.mostXg != null;
  return {
    season: lg.season,
    week: last?.wk ?? 0,
    views: Object.fromEntries(VIEWS.map((v) => [v, toRows(lg.views[v])])) as HomeData['views'],
    prev: null,
    zones: lg.zones,
    projected: lg.zonesProjected,
    form: Object.fromEntries(Object.entries(lg.form).map(([k, l]) => [k, l.map((f) => ({ r: f.result, id: null, opp: f.opponent, gf: f.gf, ga: f.ga, at: f.venue }))])),
    upcoming: lg.next,
    summary: {
      ...lg.summary,
      overPerformer: xg ? lg.summary.overPerformer : null,
      underPerformer: xg ? lg.summary.underPerformer : null,
      cleanSheets: best && cs ? { slug: best.slug, value: cs } : null,
    },
    last: (last?.matches ?? []).map((m) => toRound(m, page)),
    next: lg.rounds.next?.matches.length ? { wk: lg.rounds.next.wk, matches: lg.rounds.next.matches.map((m) => toRound(m, page)) } : null,
    leaders: null,
    leadersUpdated: null,
  };
}

/** Position after each matchweek for one club. */
export function runOf(slug: string, weeks: LeagueMwData['weeks'], upto: number) {
  return weeks.filter((w) => w.wk <= upto).flatMap((w) => {
    const i = w.views.all.findIndex((r) => r.slug === slug);
    return i < 0 ? [] : [{ wk: w.wk, rank: i + 1, pts: w.views.all[i].pts ?? 0 }];
  });
}
