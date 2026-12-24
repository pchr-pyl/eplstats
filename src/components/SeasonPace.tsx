'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  TooltipContentProps,
} from 'recharts';
import { useI18n } from '@/i18n/I18nContext';
import { ArrowUpDown, ArrowUp, ArrowDown, Gauge, Trophy } from 'lucide-react';
import { useClub, useClubData } from '@/components/ClubProvider';
import { LOAD_FAILED, loadMatchlogs } from '@/components/matchlog-shared';
import { ShareBtn } from '@/components/ShareBtn';
import { seasonShort } from '@/lib/stats';
import { fmt, pct, signed } from '@/lib/format';
import type { MatchRow } from '@/lib/types';
import {
  RACE_BY_KEY,
  RACE_DEFS,
  aggregate,
  bySeason,
  cumSeries,
  extrasFrom,
  metricOfAgg,
  playedPl,
} from '@/lib/pace';
import type {
  ExtrasMap,
  MatchExtras,
  PaceSide,
  RaceMetric,
  WinAgg,
} from '@/lib/pace';

const seasonLabel = (s: string) => `${s.slice(0, 5)}${s.slice(-2)}`;

type Vars = Record<string, string | number>;
const fill = (s: string, v: Vars) =>
  s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));

const ord = (x: number): string => {
  const s = String(x);
  if (x % 100 >= 11 && x % 100 <= 13) return `${s}th`;
  const suffix =
    ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[x % 10] ?? 'th';
  return `${s}${suffix}`;
};

const RESULT_BADGE: Record<string, string> = {
  W: 'bg-success-soft text-success',
  D: 'bg-bg-secondary text-muted',
  L: 'bg-danger-soft text-danger',
};

/* ------------------------------------------------ metric/card config per side */

interface CardDef {
  label: string;
  kind: 'int' | 'dec' | 'pct';
  /** true = lower better, false = higher better, null = neutral (no delta color) */
  lower: boolean | null;
  get: (a: WinAgg) => number | null;
  per: (a: WinAgg) => number | null;
  cov: (a: WinAgg) => [number, number] | null;
}

const noCov = () => null;
const covXg = (a: WinAgg): [number, number] => [a.xgN, a.k];
const covSh = (a: WinAgg): [number, number] => [a.shN, a.k];
const covShA = (a: WinAgg): [number, number] => [a.shAN, a.k];
const covK = (a: WinAgg): [number, number] => [a.kN, a.k];
const noPer = () => null;

const CARDS: Record<PaceSide, CardDef[]> = {
  attack: [
    {
      label: 'Pts',
      kind: 'int',
      lower: false,
      get: (a) => a.pts,
      per: (a) => (a.k ? a.pts / a.k : null),
      cov: noCov,
    },
    {
      label: 'GF',
      kind: 'int',
      lower: false,
      get: (a) => a.gf,
      per: (a) => (a.k ? a.gf / a.k : null),
      cov: noCov,
    },
    {
      label: 'xG',
      kind: 'dec',
      lower: false,
      get: (a) => (a.xgN ? a.xg : null),
      per: (a) => (a.xgN ? a.xg / a.xgN : null),
      cov: covXg,
    },
    {
      label: 'GF−xG',
      kind: 'dec',
      lower: false,
      get: (a) => (a.xgN ? a.gf - a.xg : null),
      per: noPer,
      cov: noCov,
    },
    {
      label: 'Sh',
      kind: 'int',
      lower: false,
      get: (a) => (a.shN ? a.sh : null),
      per: (a) => (a.shN ? a.sh / a.shN : null),
      cov: covSh,
    },
    {
      label: 'SoT',
      kind: 'int',
      lower: false,
      get: (a) => (a.shN ? a.sot : null),
      per: (a) => (a.shN ? a.sot / a.shN : null),
      cov: covSh,
    },
    {
      label: 'SoT%',
      kind: 'pct',
      lower: false,
      get: (a) => (a.shN && a.sh ? a.sot / a.sh : null),
      per: noPer,
      cov: covSh,
    },
    {
      label: 'G/Sh',
      kind: 'dec',
      lower: false,
      get: (a) => (a.shN && a.sh ? a.shGf / a.sh : null),
      per: noPer,
      cov: covSh,
    },
  ],
  defense: [
    {
      label: 'Pts',
      kind: 'int',
      lower: false,
      get: (a) => a.pts,
      per: (a) => (a.k ? a.pts / a.k : null),
      cov: noCov,
    },
    {
      label: 'GA',
      kind: 'int',
      lower: true,
      get: (a) => a.ga,
      per: (a) => (a.k ? a.ga / a.k : null),
      cov: noCov,
    },
    {
      label: 'xGA',
      kind: 'dec',
      lower: true,
      get: (a) => (a.xgN ? a.xga : null),
      per: (a) => (a.xgN ? a.xga / a.xgN : null),
      cov: covXg,
    },
    {
      label: 'GA−xGA',
      kind: 'dec',
      lower: true,
      get: (a) => (a.xgN ? a.ga - a.xga : null),
      per: noPer,
      cov: noCov,
    },
    {
      label: 'ShA',
      kind: 'int',
      lower: true,
      get: (a) => (a.shAN ? a.shA : null),
      per: (a) => (a.shAN ? a.shA / a.shAN : null),
      cov: covShA,
    },
    {
      label: 'SoTA',
      kind: 'int',
      lower: true,
      get: (a) => (a.kN ? a.sotA : null),
      per: (a) => (a.kN ? a.sotA / a.kN : null),
      cov: covK,
    },
    {
      label: 'Saves',
      kind: 'int',
      lower: null,
      get: (a) => (a.kN ? a.saves : null),
      per: (a) => (a.kN ? a.saves / a.kN : null),
      cov: covK,
    },
    {
      label: 'Save%',
      kind: 'pct',
      lower: false,
      get: (a) => (a.kN && a.sotA ? a.saves / a.sotA : null),
      per: noPer,
      cov: covK,
    },
    {
      label: 'CS',
      kind: 'int',
      lower: false,
      get: (a) => a.cs,
      per: (a) => (a.k ? a.cs / a.k : null),
      cov: noCov,
    },
  ],
};

/** like-for-like per-season value columns (after the score column). */
interface LikeCol {
  label: string;
  dec: number;
  get: (m: MatchRow, e: MatchExtras | undefined) => number | null;
}
const LIKE_COLS: Record<PaceSide, LikeCol[]> = {
  attack: [
    { label: 'xG', dec: 2, get: (m) => m.xg },
    { label: 'Sh', dec: 0, get: (_m, e) => e?.sh ?? null },
  ],
  defense: [
    { label: 'xGA', dec: 2, get: (m) => m.xga },
    { label: 'ShA', dec: 0, get: (_m, e) => e?.shA ?? null },
  ],
};

/* ------------------------------------------------ ui bits */

function Seg<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { v: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex rounded-xl border border-border bg-bg-secondary/70 p-0.5"
    >
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          aria-pressed={value === o.v}
          onClick={() => onChange(o.v)}
          className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-brand ${
            value === o.v
              ? 'bg-primary text-surface shadow-sm dark:shadow-none'
              : 'text-muted hover:text-primary'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const PACE_TIP: Record<string, string> = {
  Pts: 'pts',
  GF: 'gf',
  xG: 'xg',
  'GF−xG': 'gfMinusXg',
  Sh: 'sh',
  SoT: 'sot',
  'SoT%': 'sotPct',
  'G/Sh': 'gPerSh',
  GA: 'ga',
  xGA: 'xga',
  'GA−xGA': 'gaMinusXga',
  ShA: 'sha',
  SoTA: 'sota',
  Saves: 'saves',
  'Save%': 'savePct',
  CS: 'cs',
};

function fmtKind(v: number | null, kind: CardDef['kind']): string {
  if (v == null) return '—';
  if (kind === 'pct') return pct(v, 2);
  return fmt(v, kind === 'int' ? 0 : 2);
}

function RaceChartTooltip({
  active,
  payload,
  label,
  side,
  metric,
  currentShort,
}: TooltipContentProps & {
  side: PaceSide;
  metric: RaceMetric;
  currentShort: string;
}) {
  if (!active || !payload?.length) return null;
  const def = RACE_BY_KEY[side][metric];
  const items = [...payload]
    .filter((e) => typeof e.value === 'number')
    .sort((a, b) => (b.value as number) - (a.value as number));
  return (
    <div className="rounded-xl border border-border bg-surface-elevated p-3 shadow-md">
      <p className="mb-1.5 border-b border-border pb-1 font-display text-xs font-bold text-primary">
        {def.label} · GW {label}
      </p>
      <div className="flex flex-col gap-1">
        {items.map((e, i) => {
          const isCur = e.name === currentShort;
          return (
            <div
              key={i}
              className="flex items-center justify-between gap-4 text-xs"
            >
              <span className="flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: e.color ?? e.stroke }}
                />
                <span
                  className={
                    isCur ? 'font-bold text-primary' : 'text-secondary'
                  }
                >
                  {e.name}
                </span>
              </span>
              <span
                className={`tabular-nums ${
                  isCur
                    ? 'font-extrabold text-brand'
                    : 'font-semibold text-primary'
                }`}
              >
                {fmt(e.value as number, def.dec)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------ main */

export function SeasonPace({ side }: { side: PaceSide }) {
  const { t, lang } = useI18n();
  const th = lang === 'th';
  const tx = (en: string, thText: string) => (th ? thText : en);
  const { club } = useClub();
  const { matches } = useClubData();
  const cards = CARDS[side];
  const raceDefs = RACE_DEFS[side];
  const likeCols = LIKE_COLS[side];

  const games = useMemo(() => playedPl(matches), [matches]);
  const seasonMap = useMemo(() => bySeason(games), [games]);
  const scope = useMemo(() => [...seasonMap.keys()].sort(), [seasonMap]);
  const scopeKey = scope.join('|');
  const current = scope[scope.length - 1] ?? '';
  const curGames = useMemo(
    () => seasonMap.get(current) ?? [],
    [seasonMap, current],
  );
  const playedCur = curGames.length;

  const [nRaw, setN] = useState<number | null>(null);
  const [cmpRaw, setCmp] = useState<string | null>(null);
  const [metric, setMetric] = useState<RaceMetric>('pts');
  const [showAll, setShowAll] = useState(true);
  const [range, setRange] = useState<'early' | 'full'>('early');

  const n = Math.min(38, Math.max(1, nRaw ?? playedCur ?? 1));
  const compare = cmpRaw ?? scope[scope.length - 2] ?? null;
  const cmpGames = useMemo(
    () => (compare ? (seasonMap.get(compare) ?? []) : []),
    [seasonMap, compare],
  );
  const xMax = range === 'early' ? Math.min(38, Math.max(n + 5, 10)) : 38;

  const [extrasMaps, setExtrasMaps] = useState<Record<string, ExtrasMap> | null>(
    null,
  );
  useEffect(() => {
    let live = true;
    const seasons = scopeKey ? scopeKey.split('|') : [];
    Promise.all(seasons.map((s) => loadMatchlogs(club.slug, s))).then((res) => {
      if (!live) return;
      const rec: Record<string, ExtrasMap> = {};
      res.forEach((r, i) => {
        rec[seasons[i]] = extrasFrom(r === LOAD_FAILED ? null : r);
      });
      setExtrasMaps(rec);
    });
    return () => {
      live = false;
    };
  }, [club.slug, scopeKey]);

  const aggs = useMemo(
    () =>
      scope.map((s) =>
        aggregate(s, seasonMap.get(s) ?? [], extrasMaps?.[s] ?? null, n),
      ),
    [scope, seasonMap, extrasMaps, n],
  );
  const curAgg = aggs.find((a) => a.season === current);
  const cmpAgg = aggs.find((a) => a.season === compare) ?? null;

  const chartData = useMemo(() => {
    const series = new Map<string, number[]>();
    for (const s of scope) {
      series.set(
        s,
        cumSeries(seasonMap.get(s) ?? [], extrasMaps?.[s] ?? null, metric),
      );
    }
    const rows: Record<string, number>[] = [];
    for (let k = 1; k <= xMax; k += 1) {
      const row: Record<string, number> = { k };
      for (const [s, arr] of series) {
        const v = arr[k - 1];
        if (v != null) row[s] = v;
      }
      rows.push(row);
    }
    return rows;
  }, [scope, seasonMap, extrasMaps, metric, xMax]);

  const metricDef = RACE_BY_KEY[side][metric];
  const ranked = useMemo(() => {
    const copy = [...aggs];
    copy.sort((a, b) => {
      const av = metricOfAgg(a, metric);
      const bv = metricOfAgg(b, metric);
      return metricDef.lower ? av - bv : bv - av;
    });
    return copy;
  }, [aggs, metric, metricDef.lower]);
  const curRank = ranked.findIndex((a) => a.season === current) + 1;

  // Quick comparison pills: up to 4 most recent prior seasons
  const quickCompareSeasons = useMemo(
    () => scope.filter((s) => s !== current).slice(-4).reverse(),
    [scope, current],
  );

  const [rkSort, setRkSort] = useState<{
    key: string;
    dir: 'asc' | 'desc';
  } | null>(null);
  const sortedRanked = useMemo(() => {
    if (!rkSort || rkSort.key === 'rank') return ranked;
    const card = cards.find((c) => c.label === rkSort.key);
    const val = (a: (typeof ranked)[number]): number | string | null => {
      if (rkSort.key === 'season') return a.season;
      if (rkSort.key === 'wdl') return a.w * 3 + a.d;
      return card ? card.get(a) : null;
    };
    const cmp = (a: (typeof ranked)[number], b: (typeof ranked)[number]) => {
      const av = val(a);
      const bv = val(b);
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === 'string' || typeof bv === 'string')
        return String(av).localeCompare(String(bv));
      return (av as number) - (bv as number);
    };
    return [...ranked].sort((a, b) =>
      rkSort.dir === 'asc' ? cmp(a, b) : -cmp(a, b),
    );
  }, [ranked, rkSort, cards]);

  const likeRows = useMemo(() => {
    const find = (m: MatchRow) =>
      cmpGames.find((c) => c.opponent === m.opponent && c.venue === m.venue) ??
      null;
    return curGames
      .slice(0, n)
      .map((m, i) => ({ k: i + 1, cur: m, cmp: find(m) }));
  }, [curGames, cmpGames, n]);

  const likeTotals = useMemo(() => {
    const sums = likeCols.map(() => ({ cur: 0, cmp: 0, n: 0 }));
    let mp = 0;
    let cp = 0;
    let cmpPts = 0;
    for (const r of likeRows) {
      if (!r.cmp) continue;
      mp += 1;
      cp += r.cur.result === 'W' ? 3 : r.cur.result === 'D' ? 1 : 0;
      cmpPts += r.cmp.result === 'W' ? 3 : r.cmp.result === 'D' ? 1 : 0;
      likeCols.forEach((c, i) => {
        const vc = c.get(r.cur, extrasMaps?.[r.cur.season]?.get(r.cur.date));
        const vp = c.get(r.cmp!, extrasMaps?.[r.cmp!.season]?.get(r.cmp!.date));
        if (vc != null && vp != null) {
          sums[i].cur += vc;
          sums[i].cmp += vp;
          sums[i].n += 1;
        }
      });
    }
    return { mp, cp, cmpPts, sums };
  }, [likeRows, likeCols, extrasMaps]);

  const venue = (m: MatchRow) =>
    m.venue === 'Home' ? t('pace.home') : m.venue === 'Away' ? t('pace.away') : '—';
  const score = (m: MatchRow) => `${m.gf}–${m.ga}`;
  const ptsOf = (m: MatchRow) =>
    m.result === 'W' ? 3 : m.result === 'D' ? 1 : 0;
  const extrasOf = (m: MatchRow) => extrasMaps?.[m.season]?.get(m.date);

  const axisTick = { fill: 'var(--text-muted)', fontSize: 11 };
  const gridStroke = 'var(--border-light)';
  const others = scope.filter((s) => s !== current && s !== compare);
  const currentShort = seasonShort(current);
  const likePtsDelta = likeTotals.cp - likeTotals.cmpPts;

  if (!current) return null;

  return (
    <div className="flex min-w-0 flex-col gap-6">
      {/* ------------------------------------------------ Control Header + Duel Cards */}
      <section className="flex min-w-0 flex-col gap-4 rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
              <Gauge size={13} className="text-brand" />
              <span>{tx('Premier League Pace', 'สปีดออกสตาร์ทพรีเมียร์ลีก')}</span>
              <span className="rounded bg-brand-soft px-1.5 py-0.5 text-[10px] font-bold text-brand">
                PL
              </span>
            </div>
            <h2 className="mt-1 font-display text-lg font-bold tracking-tight text-primary sm:text-xl">
              {t('pace.title')}
            </h2>
            <p className="mt-0.5 text-xs text-muted">{t('pace.plOnly')}</p>
          </div>

          {/* Active season duel pill */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-bg-secondary/60 px-3 py-1.5 text-xs font-bold">
            <span className="inline-flex items-center gap-1.5 text-primary">
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: 'var(--brand)' }}
              />
              {seasonLabel(current)}
            </span>
            <span className="text-muted">vs</span>
            <span className="inline-flex items-center gap-1.5 text-primary">
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: 'var(--info)' }}
              />
              {compare ? seasonLabel(compare) : '—'}
            </span>
          </div>
        </div>

        {/* Controls Bar */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* N Games Slider */}
          <div className="flex items-center gap-2 rounded-xl border border-border bg-bg-secondary/50 px-3 py-1.5">
            <span className="text-xs font-semibold text-secondary">
              {fill(t('pace.afterN'), { n })}
            </span>
            <button
              type="button"
              aria-label="decrease"
              onClick={() => setN(Math.max(1, n - 1))}
              className="flex h-6 w-6 items-center justify-center rounded-md border border-border bg-surface text-xs font-bold text-secondary transition-colors hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-brand"
            >
              −
            </button>
            <input
              type="range"
              min={1}
              max={38}
              value={n}
              onChange={(e) => setN(Number(e.target.value))}
              aria-label="N"
              className="w-28 accent-[var(--brand)] sm:w-32"
            />
            <button
              type="button"
              aria-label="increase"
              onClick={() => setN(Math.min(38, n + 1))}
              className="flex h-6 w-6 items-center justify-center rounded-md border border-border bg-surface text-xs font-bold text-secondary transition-colors hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-brand"
            >
              +
            </button>
          </div>

          {/* Season comparison pills + full select */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-bg-secondary/50 px-2.5 py-1">
            <span className="px-1 text-[11px] font-bold uppercase tracking-wider text-muted">
              {t('pace.compareVs')}
            </span>
            {quickCompareSeasons.map((s) => {
              const active = s === compare;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => setCmp(s)}
                  aria-pressed={active}
                  className={`rounded-lg px-2 py-1 text-xs font-bold tabular-nums transition-colors ${
                    active
                      ? 'bg-info text-surface'
                      : 'text-muted hover:bg-surface hover:text-primary'
                  }`}
                >
                  {seasonShort(s)}
                </button>
              );
            })}
            {scope.length > 5 && (
              <select
                aria-label={t('pace.compareVs')}
                value={compare ?? ''}
                onChange={(e) => setCmp(e.target.value)}
                className="cursor-pointer rounded-lg border border-border bg-surface px-2 py-1 text-xs font-semibold tabular-nums text-primary focus-visible:outline-2 focus-visible:outline-brand"
              >
                {scope
                  .filter((s) => s !== current)
                  .reverse()
                  .map((s) => (
                    <option key={s} value={s} className="bg-surface text-primary">
                      {seasonLabel(s)}
                    </option>
                  ))}
              </select>
            )}
          </div>

          {/* Race Metric Switcher */}
          <Seg
            label={t('pace.raceMetric')}
            value={metric}
            onChange={setMetric}
            options={raceDefs.map((d) => ({ v: d.key, label: d.label }))}
          />

          {/* Show all seasons toggle pill */}
          <button
            type="button"
            aria-pressed={showAll}
            onClick={() => setShowAll((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
              showAll
                ? 'border-brand/40 bg-brand-soft text-brand'
                : 'border-border bg-surface text-muted hover:text-primary'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                showAll ? 'bg-brand' : 'bg-border'
              }`}
            />
            {t('pace.showAll')}
          </button>
        </div>

        {/* Duel Cards */}
        <div className="flex flex-col gap-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-primary sm:text-base">
              {fill(t('pace.duelTitle'), {
                cur: seasonLabel(current),
                cmp: compare ? seasonLabel(compare) : '—',
                n,
              })}
            </h3>
            {playedCur < n && (
              <span className="rounded-lg bg-warning-soft px-2.5 py-1 text-xs font-semibold text-warning">
                {fill(t('pace.currentShort'), {
                  cur: seasonLabel(current),
                  n: playedCur,
                })}
              </span>
            )}
          </div>

          {curAgg && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {cards.map((c) => {
                const cur = c.get(curAgg);
                const cmp = cmpAgg ? c.get(cmpAgg) : null;
                const delta = cur != null && cmp != null ? cur - cmp : null;
                const better =
                  delta == null || c.lower == null
                    ? false
                    : c.lower
                      ? delta < 0
                      : delta > 0;
                const worse =
                  delta == null || c.lower == null
                    ? false
                    : c.lower
                      ? delta > 0
                      : delta < 0;
                const deltaText =
                  delta == null
                    ? '—'
                    : c.kind === 'pct'
                      ? `${signed(delta * 100, 2)} pt`
                      : signed(delta, c.kind === 'int' ? 0 : 2);
                const cov = c.cov(curAgg);
                const cmpCov = cmpAgg ? c.cov(cmpAgg) : null;
                const hairline = better
                  ? 'var(--success)'
                  : worse
                    ? 'var(--danger)'
                    : 'var(--border)';

                return (
                  <div
                    key={c.label}
                    className="relative flex flex-col justify-between overflow-hidden rounded-xl border border-border bg-bg-secondary/40 p-3.5"
                  >
                    <span
                      aria-hidden
                      className="absolute inset-x-0 top-0 h-[2px]"
                      style={{ background: hairline }}
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
                        {c.label}
                      </span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                          better
                            ? 'bg-success-soft text-success'
                            : worse
                              ? 'bg-danger-soft text-danger'
                              : 'bg-bg-secondary text-muted'
                        }`}
                      >
                        {deltaText}
                      </span>
                    </div>

                    <div className="mt-2 flex items-baseline gap-1.5">
                      <span className="font-display text-2xl font-extrabold tabular-nums text-primary">
                        {c.label === 'GF−xG' || c.label === 'GA−xGA'
                          ? cur != null
                            ? signed(cur, 2)
                            : '—'
                          : fmtKind(cur, c.kind)}
                      </span>
                      {cov && cur != null && cov[0] < cov[1] && (
                        <span className="text-[11px] tabular-nums text-muted">
                          ({cov[0]}/{cov[1]})
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-muted">
                      <span className="truncate">
                        {t('pace.vsShort')}{' '}
                        {compare ? seasonShort(compare) : '—'}:{' '}
                        <strong className="tabular-nums text-secondary">
                          {c.label === 'GF−xG' || c.label === 'GA−xGA'
                            ? cmp != null
                              ? signed(cmp, 2)
                              : '—'
                            : fmtKind(cmp, c.kind)}
                          {cmpCov &&
                            cmp != null &&
                            cmpCov[0] < cmpCov[1] &&
                            ` (${cmpCov[0]}/${cmpCov[1]})`}
                        </strong>
                      </span>
                      {c.per(curAgg) != null && (
                        <span className="shrink-0 tabular-nums">
                          {fmt(c.per(curAgg), 2)}
                          {t('pace.perGame')}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* ------------------------------------------------ Cumulative Race Chart */}
      <section className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
              {tx('Cumulative Trajectory', 'กราฟสะสมตามจำนวนนัด')}
            </p>
            <h3 className="mt-0.5 font-display text-base font-bold tracking-tight text-primary sm:text-lg">
              {fill(t('pace.raceTitle'), { metric: metricDef.label })}
            </h3>
            <div className="mt-2 flex flex-wrap items-center gap-3.5">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                <span
                  className="inline-block h-[3px] w-5 rounded-full"
                  style={{ background: 'var(--brand)' }}
                />
                {currentShort}
              </span>
              {compare && (
                <span className="flex items-center gap-1.5 text-xs font-medium text-secondary">
                  <span
                    className="inline-block h-0 w-5 border-t-2 border-dashed"
                    style={{ borderColor: 'var(--info)' }}
                  />
                  {seasonShort(compare)}
                </span>
              )}
              {showAll && others.length > 0 && (
                <span className="flex items-center gap-1.5 text-xs text-muted">
                  <span
                    className="inline-block h-0.5 w-5 opacity-40"
                    style={{ background: 'var(--text-muted)' }}
                  />
                  {t('pace.otherSeasons')}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Seg
              label="x-range"
              value={range}
              onChange={setRange}
              options={[
                { v: 'early', label: t('pace.range.early') },
                { v: 'full', label: t('pace.range.full') },
              ]}
            />
            <ShareBtn />
          </div>
        </div>

        <ResponsiveContainer width="100%" height={310}>
          <ComposedChart
            data={chartData}
            margin={{ top: 12, right: 12, bottom: 8, left: 0 }}
          >
            <CartesianGrid
              stroke={gridStroke}
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="k"
              type="number"
              domain={[1, xMax]}
              tick={axisTick}
              axisLine={{ stroke: 'var(--border)' }}
              tickLine={false}
              tickCount={10}
            />
            <YAxis
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              width={38}
            />
            <Tooltip
              content={(props) => (
                <RaceChartTooltip
                  {...props}
                  side={side}
                  metric={metric}
                  currentShort={currentShort}
                />
              )}
            />
            <ReferenceLine
              x={n}
              stroke="var(--text-muted)"
              strokeDasharray="4 4"
              label={{
                value: `N=${n}`,
                position: 'top',
                fill: 'var(--text-muted)',
                fontSize: 11,
              }}
            />
            {showAll &&
              others.map((s) => (
                <Line
                  key={s}
                  type="monotone"
                  dataKey={s}
                  name={seasonShort(s)}
                  stroke="var(--text-muted)"
                  strokeOpacity={0.32}
                  strokeWidth={1.2}
                  dot={false}
                  isAnimationActive={false}
                />
              ))}
            {compare && (
              <Line
                type="monotone"
                dataKey={compare}
                name={seasonShort(compare)}
                stroke="var(--info)"
                strokeWidth={2.2}
                strokeDasharray="6 4"
                dot={false}
                isAnimationActive={false}
              />
            )}
            <Line
              type="monotone"
              dataKey={current}
              name={currentShort}
              stroke="var(--brand)"
              strokeWidth={3}
              dot={false}
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </section>

      {/* ------------------------------------------------ Start Ranking Table */}
      <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
              {tx('Historical Benchmark', 'เทียบอันดับประวัติศาสตร์')}
            </p>
            <h3 className="mt-0.5 font-display text-base font-bold tracking-tight text-primary sm:text-lg">
              {fill(t('pace.rankTitle'), { n })}
            </h3>
          </div>
          {curRank > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand">
              <Trophy size={12} />
              {fill(t('pace.rankBadge'), {
                rank: lang === 'th' ? curRank : ord(curRank),
                total: scope.length,
                metric: metricDef.label,
              })}
            </span>
          )}
        </div>

        <div tabIndex={0} className="max-h-[60vh] overflow-auto">
          <table className="w-full min-w-[900px] border-collapse">
            <thead className="sticky top-0 z-10 bg-surface-elevated">
              <tr>
                {[
                  { k: 'rank', h: '#', tip: t('colTip.rank'), left: true },
                  {
                    k: 'season',
                    h: t('pace.season'),
                    tip: t('colTip.season'),
                    left: true,
                  },
                  {
                    k: cards[0].label,
                    h: cards[0].label,
                    tip: PACE_TIP[cards[0].label]
                      ? t(`colTip.${PACE_TIP[cards[0].label]}`)
                      : '',
                    left: false,
                  },
                  { k: 'wdl', h: 'W-D-L', tip: t('colTip.w'), left: false },
                  ...cards.slice(1).map((c) => ({
                    k: c.label,
                    h: c.label,
                    tip: PACE_TIP[c.label]
                      ? t(`colTip.${PACE_TIP[c.label]}`)
                      : '',
                    left: false,
                  })),
                ].map((col) => (
                  <th
                    key={col.k}
                    title={col.tip || undefined}
                    onClick={() =>
                      col.k === 'rank'
                        ? setRkSort(null)
                        : setRkSort((prev) =>
                            prev?.key === col.k
                              ? {
                                  key: col.k,
                                  dir: prev.dir === 'asc' ? 'desc' : 'asc',
                                }
                              : {
                                  key: col.k,
                                  dir: cards.find((c) => c.label === col.k)
                                    ?.lower
                                    ? 'asc'
                                    : 'desc',
                                },
                          )
                    }
                    className={`cursor-pointer select-none whitespace-nowrap border-b border-border px-2.5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted transition-colors hover:bg-bg-secondary ${
                      col.left ? 'text-left' : 'text-right'
                    }`}
                  >
                    <span
                      className={`inline-flex items-center gap-0.5 ${
                        col.left ? '' : 'justify-end'
                      }`}
                    >
                      {col.h}
                      {rkSort?.key === col.k ? (
                        rkSort.dir === 'asc' ? (
                          <ArrowUp size={11} className="text-brand" />
                        ) : (
                          <ArrowDown size={11} className="text-brand" />
                        )
                      ) : (
                        <ArrowUpDown size={11} className="opacity-30" />
                      )}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedRanked.map((a, i) => {
                const isCur = a.season === current;
                const isCmp = a.season === compare;
                return (
                  <tr
                    key={a.season}
                    className="border-b border-border transition-colors hover:bg-bg-secondary"
                    style={
                      isCur
                        ? { background: 'var(--brand-soft)' }
                        : isCmp
                          ? { background: 'var(--info-soft)' }
                          : undefined
                    }
                  >
                    <td className="px-2.5 py-2.5 text-xs font-bold tabular-nums text-muted">
                      {i + 1}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2.5 text-xs font-bold text-primary">
                      {seasonLabel(a.season)}
                      {isCur && (
                        <span className="ml-1.5 rounded bg-brand px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-surface">
                          {tx('Now', 'ล่าสุด')}
                        </span>
                      )}
                      {isCmp && (
                        <span className="ml-1.5 rounded bg-info px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-surface">
                          {tx('Cmp', 'เทียบ')}
                        </span>
                      )}
                    </td>
                    <td className="px-2.5 py-2.5 text-right text-xs font-bold tabular-nums text-primary">
                      {fmtKind(cards[0].get(a), cards[0].kind)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right text-xs tabular-nums text-secondary">
                      {a.w}-{a.d}-{a.l}
                    </td>
                    {cards.slice(1).map((c) => {
                      const v = c.get(a);
                      const cv = c.cov(a);
                      const isSignedDelta =
                        c.label === 'GF−xG' || c.label === 'GA−xGA';
                      const good =
                        isSignedDelta && v != null
                          ? c.lower
                            ? v < 0
                            : v > 0
                          : false;
                      const bad =
                        isSignedDelta && v != null
                          ? c.lower
                            ? v > 0
                            : v < 0
                          : false;
                      return (
                        <td
                          key={c.label}
                          className={`px-2.5 py-2.5 text-right text-xs tabular-nums ${
                            good
                              ? 'font-bold text-success'
                              : bad
                                ? 'font-bold text-danger'
                                : 'text-secondary'
                          }`}
                        >
                          {isSignedDelta
                            ? v != null
                              ? signed(v, 2)
                              : '—'
                            : fmtKind(v, c.kind)}
                          {cv && v != null && cv[0] < cv[1] && (
                            <span className="font-normal text-muted">
                              {' '}
                              ({cv[0]}/{cv[1]})
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* ------------------------------------------------ Like-for-Like Fixtures */}
      {compare && (
        <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                {tx('Fixture-Adjusted Comparison', 'เทียบคู่แข่งและสนามเดียวกัน')}
              </p>
              <h3 className="mt-0.5 font-display text-base font-bold tracking-tight text-primary sm:text-lg">
                {t('pace.likeTitle')}
              </h3>
              <p className="mt-0.5 text-xs text-muted">{t('pace.likeNote')}</p>
            </div>
            {likeTotals.mp > 0 && (
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold tabular-nums ${
                  likePtsDelta > 0
                    ? 'bg-success-soft text-success'
                    : likePtsDelta < 0
                      ? 'bg-danger-soft text-danger'
                      : 'bg-bg-secondary text-muted'
                }`}
              >
                {t('pace.matchedPairs')} {likeTotals.mp}/{likeRows.length} ·{' '}
                {signed(likePtsDelta, 0)} pts
              </span>
            )}
          </div>

          <div className="overflow-auto">
            <table className="w-full min-w-[760px] border-collapse">
              <thead className="bg-surface-elevated">
                <tr>
                  <th className="whitespace-nowrap border-b border-border px-2.5 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-muted">
                    {t('pace.gw')}
                  </th>
                  <th className="whitespace-nowrap border-b border-border px-2.5 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-muted">
                    {t('pace.opponent')}
                  </th>
                  <th className="whitespace-nowrap border-b border-border px-2.5 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-muted">
                    {t('pace.venue')}
                  </th>
                  <th className="whitespace-nowrap border-b border-border px-2.5 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider text-brand">
                    {seasonLabel(current)}
                  </th>
                  {likeCols.map((c) => (
                    <th
                      key={`c-${c.label}`}
                      className="whitespace-nowrap border-b border-border px-2.5 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider text-muted"
                    >
                      {c.label}
                    </th>
                  ))}
                  <th className="whitespace-nowrap border-b border-border px-2.5 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider text-info">
                    {seasonLabel(compare)}
                  </th>
                  {likeCols.map((c) => (
                    <th
                      key={`p-${c.label}`}
                      className="whitespace-nowrap border-b border-border px-2.5 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider text-muted"
                    >
                      {c.label}
                    </th>
                  ))}
                  <th className="whitespace-nowrap border-b border-border px-2.5 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider text-muted">
                    {t('pace.deltaPts')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {likeRows.map((r) => {
                  const d = r.cmp ? ptsOf(r.cur) - ptsOf(r.cmp) : null;
                  return (
                    <tr
                      key={r.k}
                      className="border-b border-border transition-colors hover:bg-bg-secondary"
                    >
                      <td className="px-2.5 py-2.5 text-xs tabular-nums text-muted">
                        {r.k}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2.5 text-xs font-semibold text-primary">
                        {r.cur.opponent ?? '—'}
                      </td>
                      <td className="px-2.5 py-2.5 text-xs text-muted">
                        {venue(r.cur)}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2.5 text-right text-xs tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          {r.cur.result && (
                            <span
                              className={`rounded px-1 py-0.5 text-[10px] font-bold ${
                                RESULT_BADGE[r.cur.result] ??
                                'bg-bg-secondary text-muted'
                              }`}
                            >
                              {r.cur.result}
                            </span>
                          )}
                          <span className="font-semibold text-primary">
                            {score(r.cur)}
                          </span>
                        </span>
                      </td>
                      {likeCols.map((c) => (
                        <td
                          key={`c-${c.label}`}
                          className="px-2.5 py-2.5 text-right text-xs tabular-nums text-secondary"
                        >
                          {fmt(c.get(r.cur, extrasOf(r.cur)), c.dec)}
                        </td>
                      ))}
                      {r.cmp ? (
                        <>
                          <td className="whitespace-nowrap px-2.5 py-2.5 text-right text-xs tabular-nums">
                            <span className="inline-flex items-center gap-1.5">
                              {r.cmp.result && (
                                <span
                                  className={`rounded px-1 py-0.5 text-[10px] font-bold ${
                                    RESULT_BADGE[r.cmp.result] ??
                                    'bg-bg-secondary text-muted'
                                  }`}
                                >
                                  {r.cmp.result}
                                </span>
                              )}
                              <span className="font-medium text-secondary">
                                {score(r.cmp)}
                              </span>
                            </span>
                          </td>
                          {likeCols.map((c) => (
                            <td
                              key={`p-${c.label}`}
                              className="px-2.5 py-2.5 text-right text-xs tabular-nums text-secondary"
                            >
                              {fmt(c.get(r.cmp!, extrasOf(r.cmp!)), c.dec)}
                            </td>
                          ))}
                          <td className="px-2.5 py-2.5 text-right text-xs font-bold tabular-nums">
                            <span
                              className={`inline-block rounded px-1.5 py-0.5 ${
                                d! > 0
                                  ? 'bg-success-soft text-success'
                                  : d! < 0
                                    ? 'bg-danger-soft text-danger'
                                    : 'text-muted'
                              }`}
                            >
                              {signed(d, 0)}
                            </span>
                          </td>
                        </>
                      ) : (
                        <td
                          colSpan={likeCols.length + 2}
                          className="px-2.5 py-2.5 text-right text-xs italic text-muted"
                        >
                          {t('pace.noFixture')}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border bg-surface-elevated">
                  <td
                    colSpan={3}
                    className="px-2.5 py-2.5 text-xs font-bold text-primary"
                  >
                    {t('pace.matchedPairs')} {likeTotals.mp}/{likeRows.length}
                  </td>
                  <td className="px-2.5 py-2.5 text-right text-xs font-bold tabular-nums text-primary">
                    {likeTotals.cp} pts
                  </td>
                  {likeTotals.sums.map((s, i) => (
                    <td
                      key={`tc-${i}`}
                      className="px-2.5 py-2.5 text-right text-xs font-bold tabular-nums text-primary"
                    >
                      {s.n ? fmt(s.cur, likeCols[i].dec) : '—'}
                    </td>
                  ))}
                  <td className="px-2.5 py-2.5 text-right text-xs font-bold tabular-nums text-primary">
                    {likeTotals.cmpPts} pts
                  </td>
                  {likeTotals.sums.map((s, i) => (
                    <td
                      key={`tp-${i}`}
                      className="px-2.5 py-2.5 text-right text-xs font-bold tabular-nums text-primary"
                    >
                      {s.n ? fmt(s.cmp, likeCols[i].dec) : '—'}
                    </td>
                  ))}
                  <td
                    className={`px-2.5 py-2.5 text-right text-xs font-bold tabular-nums ${
                      likePtsDelta > 0
                        ? 'text-success'
                        : likePtsDelta < 0
                          ? 'text-danger'
                          : 'text-muted'
                    }`}
                  >
                    {signed(likePtsDelta, 0)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
