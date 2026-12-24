'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  Search,
  Share2,
  Sparkles,
  Swords,
  Wallet,
  X,
} from 'lucide-react';
import { LabelsBtn } from './LabelsBtn';
import { ClubCrest } from './LeagueHome';
import { VisualFrame } from './VisualFrame';
import { useI18n } from '@/i18n/I18nContext';
import { useTheme } from './ThemeProvider';
import type {
  ClubIndexEntry,
  ClubShotsCompareData,
  LeagueData,
  SquadCompareData,
} from '@/lib/types';
import { fmt, gbp, signed } from '@/lib/format';
import { seasonShort } from '@/lib/stats';

const MAX_CLUBS = 8;
const DEFAULTS = ['man-utd', 'arsenal'];

type TrendField = 'rank' | 'pts' | 'gf' | 'ga' | 'gd' | 'xg' | 'xga' | 'xgd' | 'sot' | 'sota';

interface Row {
  season: string;
  [slug: string]: string | number | null;
}

const PRESETS: { id: string; en: string; th: string; slugs: string[] }[] = [
  {
    id: 'big6',
    en: 'Big Six',
    th: 'บิ๊กซิกซ์ (6 ทีม)',
    slugs: ['arsenal', 'chelsea', 'liverpool', 'man-city', 'man-utd', 'tottenham'],
  },
  {
    id: 'nw',
    en: 'Man Utd vs Liverpool',
    th: 'ศึกแดงเดือด',
    slugs: ['man-utd', 'liverpool'],
  },
  {
    id: 'manc',
    en: 'Manchester vs North London',
    th: 'แมนเชสเตอร์ vs ลอนดอนเหนือ',
    slugs: ['man-city', 'man-utd', 'arsenal', 'tottenham'],
  },
  {
    id: 'challengers',
    en: 'New Challengers',
    th: 'กลุ่มท้าชิงรุ่นใหม่',
    slugs: ['aston-villa', 'newcastle-united', 'brighton', 'nottingham-forest'],
  },
];

// High-contrast fallback palette used when multiple picked clubs share close brand hues (e.g., 3 red clubs)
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

function hexToRgb(hex: string): [number, number, number] | null {
  const m = hex.trim().match(/^#([0-9a-f]{6})$/i);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbDist(a: [number, number, number], b: [number, number, number]) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function ClubsCompare({
  clubs,
  league,
  squad,
  shots = {},
}: {
  clubs: ClubIndexEntry[];
  league: LeagueData;
  squad: SquadCompareData;
  shots?: ClubShotsCompareData;
}) {
  const { t, lang } = useI18n();
  const { theme } = useTheme();
  const th = lang === 'th';
  const dark = theme === 'dark';
  const tx = (en: string, thText: string) => (th ? thText : en);

  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.slug, c])), [clubs]);
  const seasons = useMemo(() => Object.keys(league).sort(), [league]);

  const [picked, setPicked] = useState<string[]>(() =>
    DEFAULTS.filter((s) => clubs.some((c) => c.slug === s)),
  );
  const [season, setSeason] = useState(() => seasons[seasons.length - 1] ?? '');
  const [perMatch, setPerMatch] = useState(false);
  const [xgMetric, setXgMetric] = useState<'xg' | 'xga' | 'xgd'>('xg');
  const [lgSort, setLgSort] = useState<{ key: string; dir: 'asc' | 'desc' }>({
    key: 'pts',
    dir: 'desc',
  });
  const [sqSort, setSqSort] = useState<{ key: string; dir: 'asc' | 'desc' }>({
    key: 'weeklyBill',
    dir: 'desc',
  });
  const [lbl, setLbl] = useState<Record<string, boolean>>({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const urlReadyRef = useRef(false);

  // Hydrate URL query (?clubs=a,b&season=2025-2026) asynchronously on mount
  useEffect(() => {
    let alive = true;
    Promise.resolve().then(() => {
      if (!alive) return;
      try {
        const sp = new URLSearchParams(window.location.search);
        const cs = sp.get('clubs');
        const sn = sp.get('season');
        if (cs) {
          const valid = cs
            .split(',')
            .filter((s) => clubMap.has(s))
            .slice(0, MAX_CLUBS);
          if (valid.length) setPicked(valid);
        }
        if (sn && seasons.includes(sn)) setSeason(sn);
      } catch {
        // ignore
      } finally {
        urlReadyRef.current = true;
      }
    });
    return () => {
      alive = false;
    };
  }, [clubMap, seasons]);

  useEffect(() => {
    if (!urlReadyRef.current) return;
    try {
      const url = new URL(window.location.href);
      if (picked.length) url.searchParams.set('clubs', picked.join(','));
      else url.searchParams.delete('clubs');
      if (season) url.searchParams.set('season', season);
      window.history.replaceState(null, '', url.toString());
    } catch {
      // ignore
    }
  }, [picked, season]);

  const lblOn = (k: string) => !!lbl[k];
  const toggleLbl = (k: string) => setLbl((p) => ({ ...p, [k]: !p[k] }));
  const numFmt = (v: unknown) => fmt(Number(v));

  const clickSort = (
    cur: { key: string; dir: 'asc' | 'desc' },
    set: typeof setLgSort,
    key: string,
  ) =>
    set({
      key,
      dir: cur.key === key && cur.dir === 'desc' ? 'asc' : 'desc',
    });

  const arrow = (cur: { key: string; dir: 'asc' | 'desc' }, key: string) =>
    cur.key === key ? (
      cur.dir === 'asc' ? (
        <ArrowUp size={12} />
      ) : (
        <ArrowDown size={12} />
      )
    ) : (
      <ArrowUpDown size={12} className="opacity-30" />
    );

  const name = (slug: string) => {
    const c = clubMap.get(slug);
    return th && c?.nameTh ? c.nameTh : (c?.name ?? slug);
  };
  const shortName = (slug: string) => {
    const c = clubMap.get(slug);
    return th && c?.nameTh ? c.nameTh : (c?.shortName ?? c?.name ?? slug);
  };

  // Collision-aware color assignment so picked clubs never share indistinguishable hues
  const pickedColorMap = useMemo(() => {
    const assigned: { slug: string; hex: string; rgb: [number, number, number] | null }[] = [];
    for (const slug of picked) {
      const c = clubMap.get(slug);
      const raw = (dark ? c?.brandDark : c?.brandLight) || c?.color || '#888888';
      const rawRgb = hexToRgb(raw);
      const collides = (rgb: [number, number, number] | null) =>
        rgb != null && assigned.some((a) => a.rgb != null && rgbDist(a.rgb, rgb) < 88);

      let chosen = raw;
      let chosenRgb = rawRgb;
      if (collides(rawRgb)) {
        const alt = DISTINCT_PALETTE.find((p) => !collides(hexToRgb(p)));
        if (alt) {
          chosen = alt;
          chosenRgb = hexToRgb(alt);
        }
      }
      assigned.push({ slug, hex: chosen, rgb: chosenRgb });
    }
    return new Map(assigned.map((a) => [a.slug, a.hex]));
  }, [picked, clubMap, dark]);

  const color = (slug: string) => {
    const hit = pickedColorMap.get(slug);
    if (hit) return hit;
    const c = clubMap.get(slug);
    return (dark ? c?.brandDark : c?.brandLight) || c?.color || '#888888';
  };

  const toggle = (slug: string) =>
    setPicked((prev) =>
      prev.includes(slug)
        ? prev.filter((s) => s !== slug)
        : prev.length < MAX_CLUBS
        ? [...prev, slug]
        : prev,
    );

  const sideRows = useMemo(() => league[season] ?? [], [league, season]);
  const currentSeasonSlugs = useMemo(
    () => new Set(sideRows.map((r) => r.slug)),
    [sideRows],
  );

  // Top 4 preset dynamically derived from selected season
  const top4Preset = useMemo(
    () =>
      [...sideRows]
        .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))
        .slice(0, 4)
        .map((r) => r.slug),
    [sideRows],
  );

  // Filtered club picker groups
  const { currentClubs, historicalClubs } = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    const match = (c: ClubIndexEntry) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      (c.nameTh ?? '').toLowerCase().includes(q) ||
      (c.shortName ?? '').toLowerCase().includes(q);
    return {
      currentClubs: clubs.filter((c) => currentSeasonSlugs.has(c.slug) && match(c)),
      historicalClubs: clubs.filter((c) => !currentSeasonSlugs.has(c.slug) && match(c)),
    };
  }, [clubs, currentSeasonSlugs, pickerQuery]);

  // Era H2H summary when exactly 2 clubs are picked
  const duelSummary = useMemo(() => {
    if (picked.length !== 2) return null;
    const [a, b] = picked;
    let seasonsA = 0;
    let seasonsB = 0;
    let shared = 0;
    let higherA = 0;
    let higherB = 0;
    let ptsA = 0;
    let ptsB = 0;
    let bestA = 99;
    let bestB = 99;
    for (const s of seasons) {
      const ra = (league[s] ?? []).find((x) => x.slug === a);
      const rb = (league[s] ?? []).find((x) => x.slug === b);
      if (ra) {
        seasonsA++;
        ptsA += ra.pts;
        if (ra.rank != null && ra.rank < bestA) bestA = ra.rank;
      }
      if (rb) {
        seasonsB++;
        ptsB += rb.pts;
        if (rb.rank != null && rb.rank < bestB) bestB = rb.rank;
      }
      if (ra && rb && ra.rank != null && rb.rank != null) {
        shared++;
        if (ra.rank < rb.rank) higherA++;
        else if (rb.rank < ra.rank) higherB++;
      }
    }
    return {
      a,
      b,
      seasonsA,
      seasonsB,
      shared,
      higherA,
      higherB,
      avgPtsA: seasonsA ? ptsA / seasonsA : 0,
      avgPtsB: seasonsB ? ptsB / seasonsB : 0,
      bestA: bestA < 99 ? bestA : null,
      bestB: bestB < 99 ? bestB : null,
    };
  }, [picked, seasons, league]);

  const series = (field: TrendField): Row[] =>
    seasons.map((s) => {
      const row: Row = { season: s };
      for (const slug of picked) {
        const r = (league[s] ?? []).find((x) => x.slug === slug);
        let v: number | null = null;
        if (field === 'sot' || field === 'sota') {
          v = shots[s]?.[slug]?.[field] ?? null;
        } else {
          v = r ? r[field] : null;
        }
        row[slug] =
          perMatch && field !== 'rank' && typeof v === 'number' && r?.mp
            ? v / r.mp
            : v;
      }
      return row;
    });

  const leagueRows = useMemo(() => {
    const rs = picked.map((slug) => {
      const found = sideRows.find((x) => x.slug === slug);
      const shRow = shots[season]?.[slug];
      const mp = found?.mp ?? null;
      const pts = found?.pts ?? null;
      const scale = (v: number | null) =>
        perMatch && v != null && mp ? v / mp : v;
      return {
        slug,
        mp,
        w: found?.w ?? null,
        d: found?.d ?? null,
        l: found?.l ?? null,
        gf: scale(found?.gf ?? null),
        ga: scale(found?.ga ?? null),
        gd: scale(found?.gd ?? null),
        sot: scale(shRow?.sot ?? null),
        sota: scale(shRow?.sota ?? null),
        pts,
        ppg: mp && pts != null ? pts / mp : null,
        xg: scale(found?.xg ?? null),
        xga: scale(found?.xga ?? null),
        xgd: scale(found?.xgd ?? null),
        cs: found?.cs ?? null,
        rank: found?.rank ?? null,
      };
    });
    const k = lgSort.key;
    const val = (r: (typeof rs)[number]): number | string | null =>
      k === 'club'
        ? name(r.slug)
        : ((r as Record<string, unknown>)[k] as number | null);
    const cmp = (a: (typeof rs)[number], b: (typeof rs)[number]) => {
      const av = val(a);
      const bv = val(b);
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      return typeof av === 'number' && typeof bv === 'number'
        ? av - bv
        : String(av).localeCompare(String(bv));
    };
    return [...rs].sort((a, b) =>
      lgSort.dir === 'asc' ? cmp(a, b) : -cmp(a, b),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked, sideRows, shots, season, perMatch, lgSort, lang, clubs]);

  // Column leaders for subtle highlighting
  const bestLg = useMemo(() => {
    const maxOf = (fn: (r: (typeof leagueRows)[number]) => number | null) => {
      const vals = leagueRows.map(fn).filter((v): v is number => v != null);
      return vals.length ? Math.max(...vals) : null;
    };
    const minOf = (fn: (r: (typeof leagueRows)[number]) => number | null) => {
      const vals = leagueRows.map(fn).filter((v): v is number => v != null);
      return vals.length ? Math.min(...vals) : null;
    };
    return {
      pts: maxOf((r) => r.pts),
      gf: maxOf((r) => r.gf),
      ga: minOf((r) => r.ga),
      gd: maxOf((r) => r.gd),
      sot: maxOf((r) => r.sot),
      sota: minOf((r) => r.sota),
      xg: maxOf((r) => r.xg),
      xga: minOf((r) => r.xga),
    };
  }, [leagueRows]);

  const squadRows = useMemo(() => {
    const rows = picked.map((slug) => {
      const s = squad[season]?.[slug];
      const lgRow = sideRows.find((x) => x.slug === slug);
      const pts = lgRow?.pts ?? null;
      const yearlyBill = s?.yearlyBill ?? null;
      const costPerPtM =
        yearlyBill != null && pts != null && pts > 0
          ? yearlyBill / pts / 1e6
          : null;
      return {
        slug,
        name: shortName(slug),
        color: color(slug),
        players: s?.players ?? null,
        avgAge: s?.avgAge ?? null,
        weeklyBill: s?.weeklyBill ?? null,
        weeklyBillM: s?.weeklyBill != null ? s.weeklyBill / 1e6 : null,
        yearlyBill,
        costPerPtM,
        topEarner: s?.topEarner ?? null,
      };
    });
    const k = sqSort.key;
    const val = (r: (typeof rows)[number]): number | string | null =>
      k === 'club'
        ? r.name
        : ((r as Record<string, unknown>)[k] as number | string | null);
    const cmp = (a: (typeof rows)[number], b: (typeof rows)[number]) => {
      const av = val(a);
      const bv = val(b);
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      return typeof av === 'number' && typeof bv === 'number'
        ? av - bv
        : String(av).localeCompare(String(bv));
    };
    return rows.sort((a, b) =>
      sqSort.dir === 'asc' ? cmp(a, b) : -cmp(a, b),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked, season, squad, sideRows, clubs, sqSort, lang, dark, pickedColorMap]);

  const bestValueClub = useMemo(() => {
    const valid = squadRows.filter((r) => r.costPerPtM != null);
    if (valid.length < 2) return null;
    return valid.reduce((a, b) => (b.costPerPtM! < a.costPerPtM! ? b : a));
  }, [squadRows]);

  const legendItems = useMemo(
    () => picked.map((slug) => ({ label: shortName(slug), color: color(slug) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [picked, pickedColorMap, lang, clubs],
  );

  const copyShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const renderTrendChart = (
    title: string,
    field: TrendField,
    reversed = false,
    extraHeader?: React.ReactNode,
  ) => (
    <section className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-base font-bold text-primary sm:text-lg">
            {title}
          </h2>
          {extraHeader}
        </div>
      </div>

      <VisualFrame
        title={title}
        subtitle={`Premier League 2014–2027 · ${perMatch && field !== 'rank' ? tx('Per match', 'ต่อนัด') : tx('Season totals', 'รวมทั้งฤดูกาล')}`}
        filename={`clubs-compare-${field}`}
        legend={legendItems}
        th={th}
        extraActions={<LabelsBtn on={lblOn(field)} onClick={() => toggleLbl(field)} />}
      >
        {({ fullscreen }) => (
          <div>
            <div className={fullscreen ? 'h-[62vh] min-h-[360px] w-full' : 'h-56 w-full sm:h-60'}>
              <ResponsiveContainer>
                <LineChart
                  data={series(field)}
                  margin={{ top: 10, right: 12, left: -10, bottom: 2 }}
                >
                  <CartesianGrid stroke="var(--border-light)" vertical={false} />
                  <XAxis
                    dataKey="season"
                    tickFormatter={(v: string) => seasonShort(v)}
                    tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                    minTickGap={16}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    reversed={reversed}
                    width={42}
                    tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                  />
                  <Tooltip
                    wrapperStyle={{ zIndex: 40, pointerEvents: 'none' }}
                    contentStyle={{
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--border)',
                      borderRadius: 10,
                      fontSize: 11,
                      padding: '6px 10px',
                      lineHeight: 1.35,
                      boxShadow: '0 8px 24px rgba(0,0,0,0.16)',
                    }}
                    itemStyle={{ padding: '1px 0' }}
                    labelStyle={{ color: 'var(--text)', fontWeight: 700, marginBottom: 2 }}
                    formatter={(
                      v: number | string | readonly (string | number)[] | undefined,
                      slugKey: string | number | undefined,
                    ) => [
                      typeof v === 'number' && !Number.isInteger(v)
                        ? fmt(v, 2)
                        : typeof v === 'string' || typeof v === 'number'
                        ? v
                        : '—',
                      shortName(String(slugKey ?? '')),
                    ]}
                  />
                  {picked.map((slug) => (
                    <Line
                      key={slug}
                      dataKey={slug}
                      stroke={color(slug)}
                      strokeWidth={2.2}
                      dot={{ r: 2.2 }}
                      activeDot={{ r: 4.5 }}
                      connectNulls
                      type="monotone"
                      isAnimationActive={false}
                    >
                      {lblOn(field) && (
                        <LabelList
                          dataKey={slug}
                          position="top"
                          fontSize={9}
                          fill={color(slug)}
                          formatter={numFmt}
                        />
                      )}
                    </Line>
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* External HTML Legend — never gets covered by Tooltip on mobile */}
            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 border-t border-border/60 pt-2.5 text-[11px]">
              {picked.map((slug) => (
                <span key={slug} className="inline-flex items-center gap-1.5 font-medium text-secondary">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: color(slug) }}
                  />
                  <ClubCrest slug={slug} size={13} />
                  <span className="truncate">{shortName(slug)}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </VisualFrame>
    </section>
  );

  // Horizontal BarChart guarantees EVERY club label is readable on 390px phones
  const renderSquadBar = (
    title: string,
    field: 'avgAge' | 'weeklyBill' | 'costPerPtM',
    money = false,
  ) => {
    const dataKey = field === 'weeklyBill' ? 'weeklyBillM' : field;
    const chartH = Math.max(170, squadRows.length * 34 + 34);
    return (
      <div className="min-w-0">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <h4 className="font-display text-sm font-bold text-primary">
            {title}
          </h4>
        </div>
        <VisualFrame
          title={title}
          subtitle={`PL ${seasonShort(season)}`}
          filename={`clubs-compare-${field}-${season}`}
          th={th}
          extraActions={<LabelsBtn on={lblOn(field)} onClick={() => toggleLbl(field)} />}
        >
          {({ fullscreen }) => (
            <div style={{ height: fullscreen ? Math.max(320, squadRows.length * 46 + 40) : chartH }} className="w-full">
              <ResponsiveContainer>
                <BarChart
                  data={squadRows}
                  layout="vertical"
                  margin={{ top: 6, right: lblOn(field) ? 54 : 18, left: 4, bottom: 2 }}
                >
                  <CartesianGrid stroke="var(--border-light)" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                    tickFormatter={(v: number) =>
                      money ? `£${fmt(v, 2)}M` : fmt(v, 2)
                    }
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={96}
                    interval={0}
                    tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                  />
                  <Tooltip
                    wrapperStyle={{ zIndex: 40, pointerEvents: 'none' }}
                    contentStyle={{
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--border)',
                      borderRadius: 10,
                      fontSize: 12,
                    }}
                    labelStyle={{ color: 'var(--text)', fontWeight: 700 }}
                    formatter={(
                      v: number | string | readonly (string | number)[] | undefined,
                    ) => [
                      typeof v === 'number'
                        ? money
                          ? `£${fmt(v, 2)}M`
                          : fmt(v, 2)
                        : '—',
                      title,
                    ]}
                  />
                  <Bar
                    dataKey={dataKey}
                    radius={[0, 6, 6, 0]}
                    barSize={18}
                    isAnimationActive={false}
                  >
                    {lblOn(field) && (
                      <LabelList
                        dataKey={dataKey}
                        position="right"
                        fontSize={10}
                        fill="var(--text-secondary)"
                        formatter={(v: unknown) =>
                          v == null ? '' : money ? `£${fmt(Number(v), 2)}M` : fmt(Number(v), 2)
                        }
                      />
                    )}
                    {squadRows.map((r) => (
                      <Cell key={r.slug} fill={r.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </VisualFrame>
      </div>
    );
  };

  const fmtStat = (v: number | null) =>
    v == null ? '—' : perMatch ? fmt(v, 2) : String(Math.round(v));

  return (
    <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 lg:px-10">
      {/* -------------------------------------------------- Masthead */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
            Premier League · 2014–2027 · {tx('Multi-Club Studio', 'สตูดิโอเปรียบเทียบสโมสร')}
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-primary sm:text-4xl">
            {t('clubCompare.compareTitle')}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-secondary">
            {tx(
              'Compare up to 8 Premier League clubs across 13 seasons: rankings, points, goals (GF/GA/GD), shots on target (SoT/SoTA), xG trajectories and squad wages.',
              'เปรียบเทียบได้สูงสุด 8 สโมสรข้าม 13 ฤดูกาล: อันดับ คะแนน ประตูได้/เสีย (GF/GA/GD) ยิงเข้ากรอบ/โดนยิงเข้ากรอบ (SoT/SoTA) xG/xGA และค่าเหนื่อยทีม',
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Season Selector */}
          <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
              {t('table.season')}
            </span>
            <select
              value={season}
              onChange={(e) => setSeason(e.target.value)}
              aria-label={t('table.season')}
              className="cursor-pointer bg-transparent text-sm font-bold tabular-nums text-primary outline-none"
            >
              {[...seasons].reverse().map((s) => (
                <option key={s} value={s} className="bg-surface text-primary">
                  {s}
                </option>
              ))}
            </select>
          </div>

          {/* Totals vs Per Match */}
          <div className="inline-flex rounded-xl border border-border bg-surface p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setPerMatch(false)}
              className={`rounded-lg px-3 py-1 transition-colors ${
                !perMatch
                  ? 'bg-primary text-surface'
                  : 'text-muted hover:text-primary'
              }`}
            >
              {t('defense.totals')}
            </button>
            <button
              type="button"
              onClick={() => setPerMatch(true)}
              className={`rounded-lg px-3 py-1 transition-colors ${
                perMatch
                  ? 'bg-primary text-surface'
                  : 'text-muted hover:text-primary'
              }`}
            >
              {t('defense.perMatch')}
            </button>
          </div>

          <button
            type="button"
            onClick={copyShare}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-bold text-primary transition-colors hover:border-primary/40 hover:bg-bg-secondary"
          >
            {copied ? (
              <Check size={14} className="text-success" />
            ) : (
              <Share2 size={14} />
            )}
            <span>{copied ? tx('Copied', 'คัดลอกแล้ว') : tx('Share', 'แชร์')}</span>
          </button>
        </div>
      </header>

      {/* --------------------------- Presets & Clean Club Selection Bar */}
      <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        {/* Preset strip */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-muted">
            <Sparkles size={13} className="text-brand" />
            {tx('Presets:', 'ชุดแนะนำ:')}
          </span>
          {top4Preset.length > 0 && (
            <button
              type="button"
              onClick={() => setPicked(top4Preset)}
              className="rounded-full border border-border bg-bg-secondary px-3 py-1 text-xs font-semibold text-primary transition-colors hover:border-brand/40 hover:bg-brand-soft hover:text-brand"
            >
              {tx(`Top 4 (${seasonShort(season)})`, `ท็อป 4 (${seasonShort(season)})`)}
            </button>
          )}
          {PRESETS.map((pr) => {
            const valid = pr.slugs.filter((s) => clubMap.has(s));
            const isSame =
              valid.length === picked.length &&
              valid.every((s) => picked.includes(s));
            return (
              <button
                key={pr.id}
                type="button"
                onClick={() => setPicked(valid)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  isSame
                    ? 'border-brand bg-brand-soft text-brand'
                    : 'border-border bg-bg-secondary text-secondary hover:border-primary/30 hover:text-primary'
                }`}
              >
                {th ? pr.th : pr.en}
              </button>
            );
          })}
        </div>

        {/* Selected Chips + Expandable Club Drawer Toggle */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {picked.map((slug) => (
              <span
                key={slug}
                className="inline-flex items-center gap-2 rounded-full border bg-bg-secondary/70 py-1 pl-2.5 pr-2 text-xs font-bold text-primary"
                style={{
                  borderColor: `color-mix(in srgb, ${color(slug)} 45%, var(--border))`,
                }}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: color(slug) }}
                />
                <ClubCrest slug={slug} size={16} />
                <span>{name(slug)}</span>
                <button
                  type="button"
                  onClick={() => toggle(slug)}
                  aria-label={`Remove ${name(slug)}`}
                  className="inline-flex min-h-6 min-w-6 items-center justify-center rounded-full p-1 text-muted hover:bg-surface hover:text-danger focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
                >
                  <X size={12} />
                </button>
              </span>
            ))}

            {picked.length < MAX_CLUBS && (
              <button
                type="button"
                onClick={() => setPickerOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-border px-3 py-1 text-xs font-bold text-secondary transition-colors hover:border-brand hover:text-brand"
              >
                <Plus size={13} />
                {tx(
                  `Add club (${picked.length}/${MAX_CLUBS})`,
                  `เพิ่มสโมสร (${picked.length}/${MAX_CLUBS})`,
                )}
                {pickerOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPickerOpen((o) => !o)}
              className="text-xs font-semibold text-muted hover:text-primary"
            >
              {pickerOpen
                ? tx('Hide club picker', 'ซ่อนตัวเลือก')
                : tx('Browse all 36 clubs', 'เลือกจากทั้งหมด 36 ทีม')}
            </button>
            {picked.length > 0 && (
              <button
                type="button"
                onClick={() => setPicked([])}
                className="text-xs font-semibold text-danger hover:underline"
              >
                {tx('Clear', 'ล้างทั้งหมด')}
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Searchable Club Drawer */}
        {pickerOpen && (
          <div className="mt-4 border-t border-border pt-4">
            <div className="mb-3 flex items-center gap-2 rounded-xl border border-border bg-bg-secondary/60 px-3 py-2 sm:max-w-xs">
              <Search size={14} className="text-muted" />
              <input
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder={tx('Search any PL club...', 'ค้นหาสโมสร...')}
                className="min-w-0 flex-1 bg-transparent text-xs text-primary outline-none placeholder:text-muted"
              />
              {pickerQuery && (
                <button
                  type="button"
                  onClick={() => setPickerQuery('')}
                  aria-label="Clear search"
                  className="inline-flex min-h-6 min-w-6 items-center justify-center rounded-full text-muted hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {currentClubs.length > 0 && (
              <div>
                <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted">
                  PL {seasonShort(season)} ({currentClubs.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {currentClubs.map((c) => {
                    const active = picked.includes(c.slug);
                    const disabled = !active && picked.length >= MAX_CLUBS;
                    return (
                      <button
                        key={c.slug}
                        type="button"
                        disabled={disabled}
                        onClick={() => toggle(c.slug)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-40 ${
                          active
                            ? 'border-brand bg-brand-soft font-bold text-brand'
                            : 'border-border bg-bg-secondary/50 text-secondary hover:bg-bg-secondary hover:text-primary'
                        }`}
                      >
                        <ClubCrest slug={c.slug} size={14} />
                        {th && c.nameTh ? c.nameTh : c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {historicalClubs.length > 0 && (
              <div className="mt-3.5">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted">
                  {tx('Other PL Era Clubs (2014–2027)', 'สโมสรอื่นในยุค PL 2014–2027')} (
                  {historicalClubs.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {historicalClubs.map((c) => {
                    const active = picked.includes(c.slug);
                    const disabled = !active && picked.length >= MAX_CLUBS;
                    return (
                      <button
                        key={c.slug}
                        type="button"
                        disabled={disabled}
                        onClick={() => toggle(c.slug)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-40 ${
                          active
                            ? 'border-brand bg-brand-soft font-bold text-brand'
                            : 'border-border bg-surface text-muted hover:bg-bg-secondary hover:text-primary'
                        }`}
                      >
                        <ClubCrest slug={c.slug} size={14} />
                        {th && c.nameTh ? c.nameTh : c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* --------------------------- 2-Club Era Tale of the Tape */}
      {duelSummary && (
        <section className="relative overflow-hidden rounded-2xl border border-border bg-surface p-5">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-24 opacity-[0.09] dark:opacity-[0.15]"
            style={{
              background: `linear-gradient(95deg, ${color(duelSummary.a)} 0%, transparent 48%, transparent 52%, ${color(duelSummary.b)} 100%)`,
            }}
          />
          <div className="relative grid gap-4 md:grid-cols-[1fr_auto_1fr] md:items-center">
            <div className="flex items-center gap-3">
              <ClubCrest slug={duelSummary.a} size={42} />
              <div>
                <Link
                  href={`/${duelSummary.a}/`}
                  className="font-display text-xl font-bold text-primary hover:text-brand"
                >
                  {name(duelSummary.a)}
                </Link>
                <p className="text-xs text-muted tabular-nums">
                  {duelSummary.seasonsA} {tx('PL seasons', 'ซีซัน')} ·{' '}
                  {tx('Avg', 'เฉลี่ย')} {fmt(duelSummary.avgPtsA, 2)} {t('table.pts')} ·{' '}
                  {tx('Best', 'สูงสุด')} #{duelSummary.bestA ?? '—'}
                </p>
              </div>
            </div>

            <div className="flex flex-col items-center rounded-xl border border-border bg-bg-secondary/75 px-5 py-2.5 text-center">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                <Swords size={12} />
                {tx(`Higher Finish (${duelSummary.shared} shared PL seasons)`, `จบอันดับเหนือกว่า (${duelSummary.shared} ซีซันร่วมกัน)`)}
              </span>
              <div className="mt-1 flex items-baseline gap-3 font-display text-2xl font-extrabold tabular-nums">
                <span style={{ color: color(duelSummary.a) }}>{duelSummary.higherA}</span>
                <span className="text-xs text-muted">—</span>
                <span style={{ color: color(duelSummary.b) }}>{duelSummary.higherB}</span>
              </div>
            </div>

            <div className="flex items-center gap-3 md:flex-row-reverse md:text-right">
              <ClubCrest slug={duelSummary.b} size={42} />
              <div>
                <Link
                  href={`/${duelSummary.b}/`}
                  className="font-display text-xl font-bold text-primary hover:text-brand"
                >
                  {name(duelSummary.b)}
                </Link>
                <p className="text-xs text-muted tabular-nums">
                  {duelSummary.seasonsB} {tx('PL seasons', 'ซีซัน')} ·{' '}
                  {tx('Avg', 'เฉลี่ย')} {fmt(duelSummary.avgPtsB, 2)} {t('table.pts')} ·{' '}
                  {tx('Best', 'สูงสุด')} #{duelSummary.bestB ?? '—'}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {picked.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-border bg-surface p-10 text-center text-sm text-muted">
          {tx(
            'Select at least one club above (or choose a preset like Big Six) to compare trends, stats and wage bills.',
            'เลือกอย่างน้อย 1 สโมสรด้านบน หรือกดชุดแนะนำ เช่น บิ๊กซิกซ์ เพื่อเริ่มเปรียบเทียบ',
          )}
        </section>
      ) : (
        <>
          {/* ------------------------------------ Multi-Season Trend Grid */}
          <div className="grid gap-5 lg:grid-cols-2">
            {renderTrendChart(t('clubCompare.rank'), 'rank', true)}
            {renderTrendChart(
              `${t('table.pts')}${perMatch ? '/MP' : ''}`,
              'pts',
            )}
            {renderTrendChart(
              `${tx('Goals For (GF)', 'ประตูได้ (GF)')}${perMatch ? '/MP' : ''}`,
              'gf',
            )}
            {renderTrendChart(
              `${tx('Goals Against (GA)', 'ประตูเสีย (GA)')}${perMatch ? '/MP' : ''}`,
              'ga',
            )}
            {renderTrendChart(
              `${tx('Shots on Target (SoT)', 'ยิงเข้ากรอบ (SoT)')}${perMatch ? '/MP' : ''}`,
              'sot',
            )}
            {renderTrendChart(
              `${tx('Shots on Target Against (SoTA)', 'โดนยิงเข้ากรอบ (SoTA)')}${perMatch ? '/MP' : ''}`,
              'sota',
            )}
            {renderTrendChart(
              `${t('table.gd')}${perMatch ? '/MP' : ''}`,
              'gd',
            )}
            {renderTrendChart(
              `${xgMetric.toUpperCase()}${perMatch ? '/MP' : ''}`,
              xgMetric,
              false,
              <div className="inline-flex rounded-lg border border-border bg-bg-secondary p-0.5 text-[11px] font-bold">
                {(['xg', 'xga', 'xgd'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setXgMetric(k)}
                    className={`rounded-md px-2 py-0.5 uppercase transition-colors ${
                      xgMetric === k
                        ? 'bg-surface text-primary shadow-xs'
                        : 'text-muted hover:text-primary'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>,
            )}
          </div>

          {/* --------------------------------- Season League Table Compare */}
          <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-surface p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
                  PL {seasonShort(season)} · {perMatch ? tx('Per match', 'ต่อนัด') : tx('Totals', 'รวมทั้งซีซัน')}
                </p>
                <h2 className="font-display text-lg font-bold text-primary">
                  {t('home.leagueTable')}
                </h2>
              </div>
              <span className="text-[11px] text-muted">
                {tx('Green highlights lead each stat among selected clubs.', 'สีเขียวแสดงทีมที่นำในแต่ละตัวชี้วัด')}
              </span>
            </div>

            <VisualFrame
              title={`${t('home.leagueTable')} · PL ${seasonShort(season)}`}
              subtitle={perMatch ? tx('Per-match averages', 'ค่าเฉลี่ยต่อนัด') : tx('Season totals', 'สถิติรวมทั้งฤดูกาล')}
              filename={`clubs-compare-table-${season}`}
              th={th}
              fitMode="table"
              defaultFit={false}
            >
              <table className="w-full min-w-[940px] border-collapse">
                <thead className="bg-surface-elevated">
                  <tr>
                    {[
                      { key: 'club', label: t('table.club'), tip: '' },
                      { key: 'mp', label: 'MP', tip: t('colTip.mp') },
                      { key: 'w', label: 'W', tip: t('colTip.w') },
                      { key: 'd', label: 'D', tip: t('colTip.d') },
                      { key: 'l', label: 'L', tip: t('colTip.l') },
                      { key: 'gf', label: perMatch ? 'GF/M' : 'GF', tip: t('colTip.gf') },
                      { key: 'ga', label: perMatch ? 'GA/M' : 'GA', tip: t('colTip.ga') },
                      { key: 'gd', label: perMatch ? 'GD/M' : 'GD', tip: t('colTip.gd') },
                      { key: 'sot', label: perMatch ? 'SoT/M' : 'SoT', tip: tx('Shots on target', 'ยิงเข้ากรอบ') },
                      { key: 'sota', label: perMatch ? 'SoTA/M' : 'SoTA', tip: tx('Shots on target against', 'โดนยิงเข้ากรอบ') },
                      { key: 'pts', label: t('table.pts'), tip: t('colTip.pts') },
                      { key: 'ppg', label: 'PPG', tip: '' },
                      { key: 'xg', label: perMatch ? 'xG/M' : 'xG', tip: t('colTip.xg') },
                      { key: 'xga', label: perMatch ? 'xGA/M' : 'xGA', tip: t('colTip.xga') },
                      { key: 'xgd', label: perMatch ? 'xGD/M' : 'xGD', tip: t('colTip.xgd') },
                    ].map((c, i) => (
                      <th
                        key={c.key}
                        title={c.tip || undefined}
                        onClick={() => clickSort(lgSort, setLgSort, c.key)}
                        className={`cursor-pointer border-b border-border px-2.5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted transition-colors hover:bg-bg-secondary ${
                          i === 0 ? 'sticky left-0 z-10 bg-surface-elevated text-left' : 'text-right'
                        }`}
                      >
                        <div
                          className={`flex items-center gap-1 ${
                            i === 0 ? '' : 'justify-end'
                          }`}
                        >
                          <span>{c.label}</span>
                          {arrow(lgSort, c.key)}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-light tabular-nums">
                  {leagueRows.map((r) => (
                    <tr
                      key={r.slug}
                      className="transition-colors hover:bg-bg-secondary/60"
                    >
                      <td className="sticky left-0 z-10 bg-surface px-2.5 py-2.5 text-sm font-semibold text-primary">
                        <Link
                          href={`/${r.slug}/`}
                          className="inline-flex items-center gap-2 whitespace-nowrap hover:text-brand"
                        >
                          <ClubCrest slug={r.slug} size={18} />
                          <span>{shortName(r.slug)}</span>
                          <span className="rounded bg-bg-secondary px-1.5 py-0.5 text-[10px] font-bold text-muted">
                            {r.rank != null ? `#${r.rank}` : '—'}
                          </span>
                        </Link>
                      </td>
                      <td className="px-2.5 py-2.5 text-right text-sm text-secondary">
                        {r.mp ?? '—'}
                      </td>
                      <td className="px-2.5 py-2.5 text-right text-sm text-secondary">
                        {r.w ?? '—'}
                      </td>
                      <td className="px-2.5 py-2.5 text-right text-sm text-secondary">
                        {r.d ?? '—'}
                      </td>
                      <td className="px-2.5 py-2.5 text-right text-sm text-secondary">
                        {r.l ?? '—'}
                      </td>
                      <td
                        className={`px-2.5 py-2.5 text-right text-sm ${
                          r.gf != null && r.gf === bestLg.gf && picked.length > 1
                            ? 'font-bold text-success'
                            : 'text-secondary'
                        }`}
                      >
                        {fmtStat(r.gf)}
                      </td>
                      <td
                        className={`px-2.5 py-2.5 text-right text-sm ${
                          r.ga != null && r.ga === bestLg.ga && picked.length > 1
                            ? 'font-bold text-success'
                            : 'text-secondary'
                        }`}
                      >
                        {fmtStat(r.ga)}
                      </td>
                      <td
                        className={`px-2.5 py-2.5 text-right text-sm ${
                          r.gd != null && r.gd === bestLg.gd && picked.length > 1
                            ? 'font-bold text-success'
                            : 'text-secondary'
                        }`}
                      >
                        {r.gd != null
                          ? perMatch
                            ? signed(r.gd, 2)
                            : r.gd > 0
                            ? `+${r.gd}`
                            : r.gd
                          : '—'}
                      </td>
                      <td
                        className={`px-2.5 py-2.5 text-right text-sm ${
                          r.sot != null && r.sot === bestLg.sot && picked.length > 1
                            ? 'font-bold text-success'
                            : 'text-secondary'
                        }`}
                      >
                        {fmtStat(r.sot)}
                      </td>
                      <td
                        className={`px-2.5 py-2.5 text-right text-sm ${
                          r.sota != null && r.sota === bestLg.sota && picked.length > 1
                            ? 'font-bold text-success'
                            : 'text-secondary'
                        }`}
                      >
                        {fmtStat(r.sota)}
                      </td>
                      <td
                        className={`px-2.5 py-2.5 text-right font-display text-sm font-extrabold ${
                          r.pts != null && r.pts === bestLg.pts && picked.length > 1
                            ? 'text-success'
                            : 'text-primary'
                        }`}
                      >
                        {r.pts ?? '—'}
                      </td>
                      <td className="px-2.5 py-2.5 text-right text-sm text-secondary">
                        {fmt(r.ppg, 2)}
                      </td>
                      <td
                        className={`px-2.5 py-2.5 text-right text-sm ${
                          r.xg != null && r.xg === bestLg.xg && picked.length > 1
                            ? 'font-bold text-success'
                            : 'text-secondary'
                        }`}
                      >
                        {fmt(r.xg, 2)}
                      </td>
                      <td
                        className={`px-2.5 py-2.5 text-right text-sm ${
                          r.xga != null && r.xga === bestLg.xga && picked.length > 1
                            ? 'font-bold text-success'
                            : 'text-secondary'
                        }`}
                      >
                        {fmt(r.xga, 2)}
                      </td>
                      <td className="px-2.5 py-2.5 text-right text-sm text-secondary">
                        {signed(r.xgd, 2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </VisualFrame>
          </section>

          {/* --------------------------- Squad Costs & Wage Efficiency */}
          <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-surface p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3.5">
              <div>
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
                  <Wallet size={13} />
                  {tx('Squad Structure & Wage Efficiency', 'โครงสร้างทีมและความคุ้มค่าค่าเหนื่อย')} ·{' '}
                  {seasonShort(season)}
                </p>
                <h2 className="font-display text-lg font-bold text-primary">
                  {t('clubCompare.squadCompare')}
                </h2>
              </div>
              {bestValueClub && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1 text-xs font-bold text-success">
                  <ClubCrest slug={bestValueClub.slug} size={15} />
                  {tx('Best value:', 'คุ้มค่าสุด:')} {bestValueClub.name} (£
                  {fmt(bestValueClub.costPerPtM, 2)}M / pt)
                </span>
              )}
            </div>

            <div className="grid gap-6 pb-5 lg:grid-cols-3">
              {renderSquadBar(t('clubCompare.avgAge'), 'avgAge')}
              {renderSquadBar(t('clubCompare.weeklyBill'), 'weeklyBill', true)}
              {renderSquadBar(
                tx('Annual Wage / Point (£M)', 'ค่าเหนื่อยต่อปี / แต้ม (£M)'),
                'costPerPtM',
                true,
              )}
            </div>

            <div className="border-t border-border pt-4">
              <VisualFrame
                title={`${t('clubCompare.squadCompare')} · PL ${seasonShort(season)}`}
                filename={`clubs-compare-squad-${season}`}
                th={th}
                fitMode="table"
                defaultFit={false}
              >
                <table className="w-full min-w-[780px] border-collapse">
                  <thead className="bg-surface-elevated">
                    <tr>
                      {[
                        { key: 'club', label: t('table.club'), tip: '' },
                        { key: 'players', label: t('clubCompare.players'), tip: t('colTip.players') },
                        { key: 'avgAge', label: t('clubCompare.avgAge'), tip: t('colTip.avgAge') },
                        { key: 'weeklyBill', label: t('clubCompare.weeklyBill'), tip: t('colTip.weeklyBill') },
                        { key: 'yearlyBill', label: t('clubCompare.yearlyBill'), tip: t('colTip.yearlyBill') },
                        { key: 'costPerPtM', label: tx('£M / Pt', '£M / แต้ม'), tip: '' },
                        { key: 'topEarner', label: t('clubCompare.topEarner'), tip: t('colTip.topEarner') },
                      ].map((c, i) => (
                        <th
                          key={c.key}
                          title={c.tip || undefined}
                          onClick={() => clickSort(sqSort, setSqSort, c.key)}
                          className={`cursor-pointer border-b border-border px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted transition-colors hover:bg-bg-secondary ${
                            i === 0
                              ? 'sticky left-0 z-10 bg-surface-elevated text-left'
                              : i === 6
                              ? 'text-left'
                              : 'text-right'
                          }`}
                        >
                          <div
                            className={`flex items-center gap-1 ${
                              i === 0 || i === 6 ? '' : 'justify-end'
                            }`}
                          >
                            <span>{c.label}</span>
                            {arrow(sqSort, c.key)}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-light tabular-nums">
                    {squadRows.map((r) => (
                      <tr
                        key={r.slug}
                        className="transition-colors hover:bg-bg-secondary/60"
                      >
                        <td className="sticky left-0 z-10 bg-surface px-3 py-2.5 text-sm font-semibold text-primary">
                          <Link
                            href={`/${r.slug}/squad/`}
                            className="inline-flex items-center gap-2 whitespace-nowrap hover:text-brand"
                          >
                            <ClubCrest slug={r.slug} size={18} />
                            {shortName(r.slug)}
                          </Link>
                        </td>
                        <td className="px-3 py-2.5 text-right text-sm text-secondary">
                          {r.players ?? '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right text-sm text-secondary">
                          {fmt(r.avgAge, 2)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-sm text-secondary">
                          {gbp(r.weeklyBill, 0)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-sm font-semibold text-primary">
                          {gbp(r.yearlyBill, 0)}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right text-sm font-bold ${
                            bestValueClub?.slug === r.slug
                              ? 'text-success'
                              : 'text-secondary'
                          }`}
                        >
                          {r.costPerPtM != null ? `£${fmt(r.costPerPtM, 2)}M` : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-sm text-secondary">
                          {r.topEarner ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </VisualFrame>
            </div>
            <p className="mt-3 border-t border-border pt-3 text-xs text-muted">
              {t('clubCompare.squadNote')}
            </p>
          </section>
        </>
      )}
    </main>
  );
}
