'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '@/i18n/I18nContext';
import { useClubOptional } from '@/components/ClubProvider';
import { fmt, bkkKickoff } from '@/lib/format';
import { ChevronLeft, ChevronRight, X, ExternalLink } from 'lucide-react';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
  ReferenceDot, CartesianGrid,
} from 'recharts';
import type { ClubIndexEntry, MatchDetailData, MatchRow } from '@/lib/types';
import { PlayerMap } from '@/components/match/PlayerMap';
import { useTeamColors, withAlpha, type TeamColors } from '@/components/match/teamColors';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/* ---------------------------------------------------------- data loading */
export const MATCH_FAILED = Symbol('match_failed');
type Load = MatchDetailData | typeof MATCH_FAILED;

export function matchDetailId(row?: Pick<MatchRow, 'matchId' | 'detailId'>) {
  return row?.detailId ?? row?.matchId ?? null;
}
const matchCache = new Map<string, Promise<Load>>();

export function loadMatch(mid: string): Promise<Load> {
  let p = matchCache.get(mid);
  if (!p) {
    p = fetch(`${BASE_PATH}/data/match/${mid}.json`)
      .then(async (r): Promise<Load> => {
        if (!r.ok) throw new Error(String(r.status));
        return (await r.json()) as MatchDetailData;
      })
      .catch((): Load => {
        matchCache.delete(mid);
        return MATCH_FAILED;
      });
    matchCache.set(mid, p);
  }
  return p;
}

/* ------------------------------------------------------------- helpers */
function Crest({ slug, size = 18 }: { slug: string | null; size?: number }) {
  if (!slug) {
    return (
      <span
        aria-hidden
        className="inline-flex shrink-0 items-center justify-center rounded-full bg-bg-secondary text-[8px] font-bold text-muted"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <img
      src={`${BASE_PATH}/logos/${slug}.png`}
      width={size}
      height={size}
      alt=""
      aria-hidden
      loading="lazy"
      className="inline-block shrink-0 object-contain"
      style={{ width: size, height: size }}
    />
  );
}

const EV_ICON: Record<string, string> = {
  goal: '⚽', pen_goal: '⚽', own_goal: '⚽', pen_miss: '❌',
  yellow: '🟨', second_yellow: '🟨', red: '🟥', sub: '🔁',
};
const EV_BADGE: Record<string, string> = {
  goal: '', pen_goal: ' (P)', own_goal: ' (OG)', pen_miss: '',
  yellow: '', second_yellow: '', red: '',
};

/* ---------------------------------------------------------------- tabs */
const GOAL_TYPES = ['goal', 'pen_goal', 'own_goal'];
function FactsTab({ d, colors }: { d: MatchDetailData; colors: TeamColors }) {
  const { t } = useI18n();
  const [filter, setFilter] = useState('all');
  const events = [...d.events].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  const visible = events.filter((e) => filter === 'all' || (filter === 'goals' ? GOAL_TYPES.includes(e.type) : ['yellow', 'second_yellow', 'red'].includes(e.type)));
  const goals = events.filter((e) => GOAL_TYPES.includes(e.type));
  return (
    <div className="grid gap-8 py-6 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
      <section className="min-w-0">
        <h3 className="text-xl font-bold text-primary">{t('match.events')}</h3>
        <div className="my-4 flex flex-wrap gap-2">
          {['all', 'goals', 'cards'].map((f) => <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
            className={`rounded-full px-4 py-2 text-xs font-semibold ${filter === f ? 'bg-brand text-white' : 'bg-bg-secondary text-secondary hover:bg-border'}`}>
            {t(`match.eventFilter.${f}`)}
          </button>)}
        </div>
        <ul className="divide-y divide-border">
          {visible.map((e, i) => (
            <li key={i} className="flex items-center gap-3 py-4 sm:gap-4">
              <span className="w-10 shrink-0 text-sm font-bold tabular-nums text-primary">{e.minute ?? '—'}′</span>
              <span className="w-5 shrink-0 text-center" aria-label={t(`match.eventType.${e.type}`)}>{EV_ICON[e.type] ?? '•'}</span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-primary">{e.type === 'sub' ? `${e.playerOut ?? '—'} → ${e.playerIn ?? '—'}` : `${e.player ?? '—'}${EV_BADGE[e.type] ?? ''}`}</div>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-muted"><Crest slug={d[e.side].slug} size={14} />{d[e.side].name}</div>
                {e.assist && <div className="mt-1 text-xs text-muted">{t('match.assist')}: {e.assist}</div>}
              </div>
              {GOAL_TYPES.includes(e.type) && e.score && (() => { const c = colors[e.side]; return <span className="shrink-0 rounded-full px-3 py-1 text-sm font-bold tabular-nums" style={{ backgroundColor: withAlpha(c, '26'), color: c }}>{e.score}</span>; })()}
            </li>
          ))}
        </ul>
        {!visible.length && <p className="py-8 text-sm text-muted">{t('match.noEvents')}</p>}
      </section>
      <aside className="min-w-0 border-t border-border pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-7">
        <h3 className="text-xl font-bold text-primary">{t('match.glance')}</h3>
        <div className="mt-5 space-y-5">
          {[{label: t('match.eventFilter.goals'), home: d.home.score, away: d.away.score},
            {label: t('match.stat.yellow'), home: events.filter(e => e.side === 'home' && ['yellow', 'second_yellow'].includes(e.type)).length, away: events.filter(e => e.side === 'away' && ['yellow', 'second_yellow'].includes(e.type)).length}].map((stat) => (
            <div key={stat.label}>
              <div className="flex items-center justify-between gap-2 text-primary"><Crest slug={d.home.slug} size={28}/><strong>{stat.home ?? '—'}</strong><span className="text-xs text-muted">{stat.label}</span><strong>{stat.away ?? '—'}</strong><Crest slug={d.away.slug} size={28}/></div>
              {stat.home != null && stat.away != null && stat.home + stat.away > 0 && <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-border" aria-hidden><span style={{width: `${stat.home / (stat.home + stat.away) * 100}%`, backgroundColor: colors.home}}/><span className="flex-1" style={{ backgroundColor: colors.away, opacity: 0.45 }}/></div>}
            </div>
          ))}
        </div>
        <div className="mt-6 border-t border-border pt-5">
          <h4 className="font-bold text-primary">{t('match.scorers')}</h4>
          <ul className="mt-3 divide-y divide-border">{goals.map((e, i) => <li key={i} className="flex items-center gap-2 py-3 text-xs text-primary"><Crest slug={d[e.side].slug} size={20}/><span className="flex-1">{e.player}{EV_BADGE[e.type]}</span><span className="tabular-nums text-muted">{e.minute}′</span></li>)}</ul>
          {!goals.length && <p className="mt-3 text-sm text-muted">—</p>}
        </div>
        {d.referee && <div className="mt-5 border-t border-border pt-5"><h4 className="font-bold text-primary">{t('match.ref')}</h4><p className="mt-2 text-sm text-muted">{d.referee}</p></div>}
      </aside>
    </div>
  );
}

function Pitch({ d, colors }: { d: MatchDetailData; colors: TeamColors }) {
  const { t } = useI18n();
  type Dot = { name: string; number: string; top: number | null; left: number | null; right: number | null };
  const players = (side: 'home' | 'away') => {
    const lu = d.lineups[side];
    const evs = d.events.filter((e) => e.side === side);
    const dots = (d.pitch?.[side] ?? []) as Dot[];
    const pos = new Map(dots.map((p) => [p.name, p]));
    const outMin = new Map(evs.filter((e) => e.type === 'sub').map((e) => [e.playerOut ?? '', e.minute] as const));
    const cards = new Map(evs.filter((e) => ['yellow', 'second_yellow', 'red'].includes(e.type)).map((e) => [e.player ?? '', e.type] as const));
    const goals = new Map<string, number>();
    evs.filter((e) => ['goal', 'pen_goal'].includes(e.type)).forEach((e) => goals.set(e.player ?? '', (goals.get(e.player ?? '') ?? 0) + 1));
    return lu.xi.map((p) => {
      const dot = pos.get(p.name);
      if (!dot) return null;
      // fbref: one horizontal pitch. home -> left% (0..50), away -> right% (0..50); top% = lateral.
      const x = side === 'home' ? (dot.left ?? 5) : 100 - (dot.right ?? 5);
      const y = dot.top ?? 50;
      const card = cards.get(p.name);
      const g = goals.get(p.name);
      const out = outMin.get(p.name);
      return (
        <div
          key={`${side}-${p.name}`}
          className="absolute z-10 flex w-[15%] -translate-x-1/2 -translate-y-1/2 flex-col items-center"
          style={{ left: `${x}%`, top: `${y}%` }}
          title={`${p.number} ${p.name}`}
        >
          {out != null && <span className="mb-0.5 text-[9px] font-semibold leading-none tabular-nums text-muted sm:text-[10px]">{out}′</span>}
          <span className="relative">
            <span
              className="flex h-7 w-7 items-center justify-center rounded-full border-2 text-[11px] font-bold tabular-nums shadow-sm sm:h-10 sm:w-10 sm:text-sm"
              style={{ borderColor: colors[side], backgroundColor: colors[side], color: colors.inks[side] }}
            >
              {p.number}
            </span>
            {g ? <span className="absolute -bottom-1 -right-2 flex h-4 items-center justify-center rounded-full border border-border bg-surface px-1 text-[9px] font-bold leading-none text-primary shadow-sm">⚽{g > 1 ? g : ''}</span> : null}
            {card ? <span className={`absolute -right-1 -top-1 h-3 w-2.5 rounded-[2px] shadow-sm sm:h-3.5 ${card === 'yellow' ? 'bg-yellow-400' : 'bg-red-600'}`} /> : null}
            {out != null ? <span className="absolute -left-2 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[9px] font-bold leading-none text-white shadow-sm">↓</span> : null}
          </span>
          <span className="mt-1 max-w-full truncate text-center text-[10px] font-semibold leading-tight text-primary sm:text-xs">
            <span className="mr-1 font-normal text-muted">{p.number}</span>{p.name.split(' ').slice(-1)[0]}
          </span>
        </div>
      );
    });
  };
  const head = (side: 'home' | 'away') => (
    <div className={`flex min-w-0 flex-1 items-center gap-2 ${side === 'away' ? 'flex-row-reverse text-right' : ''}`}>
      <Crest slug={d[side].slug} />
      <span className="truncate text-sm font-bold text-primary">{d[side].name}</span>
      <span className="text-sm font-semibold tabular-nums text-muted">{d[side].formation ?? '—'}</span>
    </div>
  );
  const bench = (side: 'home' | 'away') => (
    <div className="min-w-0 flex-1">
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{t('match.bench')}</h4>
      <ul className="divide-y divide-border rounded-xl border border-border bg-surface text-sm">
        {d.lineups[side].bench.map((p) => (
          <li key={p.name} className="flex items-center gap-3 px-3 py-2">
            <span className="w-6 text-right text-xs font-semibold tabular-nums text-muted">{p.number}</span>
            <span className="min-w-0 flex-1 truncate text-primary">{p.name}</span>
            {p.subInMin && <span className="text-xs font-semibold tabular-nums" style={{ color: colors[side] }}>↑ {p.subInMin}′</span>}
          </li>
        ))}
      </ul>
    </div>
  );
  const mgr = (side: 'home' | 'away') => (
    <span className={`min-w-0 flex-1 truncate text-sm ${side === 'away' ? 'text-right' : ''}`}>
      <span className="text-muted">{t('match.manager')}: </span><span className="font-semibold text-primary">{d[side].manager ?? '—'}</span>
    </span>
  );
  return (
    <div className="py-2">
      <div className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex items-center justify-between gap-4 border-b border-border px-4 py-3">{head('home')}{head('away')}</div>
        <div className="relative aspect-[3/2] w-full bg-bg-secondary sm:aspect-[16/9]">
          <svg viewBox="0 0 120 80" preserveAspectRatio="none" className="absolute inset-0 h-full w-full text-border" aria-hidden>
            <g fill="none" stroke="currentColor" strokeWidth=".5" vectorEffect="non-scaling-stroke">
              <line x1="60" y1="0" x2="60" y2="80" vectorEffect="non-scaling-stroke" />
              <ellipse cx="60" cy="40" rx="9" ry="13" vectorEffect="non-scaling-stroke" />
              <rect x="-1" y="18" width="19" height="44" vectorEffect="non-scaling-stroke" />
              <rect x="-1" y="30" width="7" height="20" vectorEffect="non-scaling-stroke" />
              <rect x="102" y="18" width="19" height="44" vectorEffect="non-scaling-stroke" />
              <rect x="114" y="30" width="7" height="20" vectorEffect="non-scaling-stroke" />
            </g>
          </svg>
          <div className="absolute" style={{ left: '1%', right: '1%', top: '5%', bottom: '5%' }}>
            {players('home')}{players('away')}
          </div>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-border px-4 py-3">
          {mgr('home')}{mgr('away')}
        </div>
      </div>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">{bench('home')}{bench('away')}</div>
    </div>
  );
}

const STAT_GROUPS: { title: string; keys: string[] }[] = [
  { title: 'top', keys: ['possession', 'xg', 'shots', 'sot', 'corners'] },
  { title: 'shots', keys: ['shots', 'sot', 'saves', 'offsides', 'deep'] },
  { title: 'defence', keys: ['tackles', 'interceptions', 'clearances', 'crosses', 'aerials', 'touches', 'ppda'] },
  { title: 'discipline', keys: ['fouls', 'yellow', 'red'] },
];

function StatBar({ label, h, a, dec = 0, pct = false, colors }: {
  label: string; h: number | null; a: number | null; dec?: number; pct?: boolean; colors: TeamColors;
}) {
  const tot = (h ?? 0) + (a ?? 0);
  const share = tot > 0 ? ((h ?? 0) / tot) * 100 : 50;
  const show = (v: number | null) =>
    v == null ? '—' : dec ? fmt(v, dec) : Number.isInteger(v) ? `${v}${pct ? '%' : ''}` : fmt(v);
  return (
    <div>
      <div className="grid grid-cols-[3.5rem_1fr_3.5rem] items-center text-xs tabular-nums">
        <span className="font-semibold text-primary">{show(h)}</span>
        <span className="truncate text-center text-muted">{label}</span>
        <span className="text-right font-semibold text-primary">{show(a)}</span>
      </div>
      <div className="mt-0.5 flex h-1.5 gap-0.5 overflow-hidden rounded-full">
        <span className="rounded-l-full" style={{ width: `${share}%`, backgroundColor: colors.home }} />
        <span className="flex-1 rounded-r-full" style={{ backgroundColor: colors.away, opacity: 0.45 }} />
      </div>
    </div>
  );
}

function StatsTab({ d, colors }: { d: MatchDetailData; colors: TeamColors }) {
  const { t } = useI18n();
  const ts = d.teamStats;
  const get = (k: string): [number | null, number | null] => {
    const v = (ts as Record<string, { home: number | string | null; away: number | string | null } | null>)[k];
    if (!v) return [null, null];
    const n = (x: number | string | null) => {
      if (x == null) return null;
      const m = String(x).match(/-?\d+(?:\.\d+)?/);
      return m ? parseFloat(m[0]) : null;
    };
    return [n(v.home), n(v.away)];
  };
  const label = (k: string) => t(`match.stat.${k}`) || k;
  return (
    <div className="flex flex-col gap-5 py-2">
      {STAT_GROUPS.map(({ title, keys }) => {
        const rows = keys.filter((k) => {
          const [h, a] = get(k);
          return h != null || a != null;
        });
        if (!rows.length) return null;
        return (
          <div key={title}>
            <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
              {t(`match.group.${title}`)}
            </h4>
            <div className="flex flex-col gap-2.5">
              {rows.map((k) => {
                const [h, a] = get(k);
                return (
                  <StatBar key={k} label={label(k)} h={h} a={a} colors={colors}
                    dec={k === 'xg' || k === 'ppda' ? 2 : 0}
                    pct={k === 'possession'} />
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ShotMapTab({ d, colors }: { d: MatchDetailData; colors: TeamColors }) {
  const { t } = useI18n();
  const shots = d.shots ?? [];
  return (
    <div className="flex flex-col gap-5 py-2">
      <div className="relative mx-auto aspect-[3/2] w-full max-w-xl">
        <svg viewBox="0 0 100 68" className="h-full w-full rounded-lg border border-border bg-[#1a7a4a]/90" aria-hidden>
          <rect x="4" y="4" width="92" height="60" fill="none" stroke="rgba(255,255,255,.5)" strokeWidth=".6" />
          <line x1="50" y1="4" x2="50" y2="64" stroke="rgba(255,255,255,.5)" strokeWidth=".6" />
          <circle cx="50" cy="34" r="7" fill="none" stroke="rgba(255,255,255,.5)" strokeWidth=".6" />
          <rect x="4" y="18" width="12" height="32" fill="none" stroke="rgba(255,255,255,.5)" strokeWidth=".6" />
          <rect x="84" y="18" width="12" height="32" fill="none" stroke="rgba(255,255,255,.5)" strokeWidth=".6" />
          {shots.map((s, i) => {
            const r = 1.2 + s.xg * 8;
            const goal = s.result === 'Goal' || s.result === 'OwnGoal';
            return (
              <circle
                key={i}
                cx={(1 - s.x) * 92 + 4}
                cy={s.y * 60 + 4}
                r={r}
                style={{ fill: s.side === 'home' ? colors.home : colors.away }}
                fillOpacity={goal ? 0.95 : 0.35}
                stroke={goal ? '#fff' : 'none'}
                strokeWidth={goal ? 0.6 : 0}
              >
                <title>{`${s.minute}' ${s.player} — xG ${fmt(s.xg)} ${s.shotType ?? ''} (${s.situation})`}</title>
              </circle>
            );
          })}
        </svg>
        <div className="mt-1 flex justify-center gap-4 text-[11px] text-muted">
          <span><span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: colors.home }} />{d.home.name}</span>
          <span><span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: colors.away }} />{d.away.name}</span>
          <span>{t('match.shotSize')}</span>
        </div>
      </div>
      {d.xgFlow && (
        <div className="h-44">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={d.xgFlow} margin={{ top: 4, right: 8, bottom: 0, left: -18 }}>
              <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" />
              <XAxis dataKey="minute" tick={{ fontSize: 10 }} tickFormatter={(v) => `${v}’`} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip
                formatter={((v: unknown, name: unknown) => [fmt(Number(v)), name === 'home' ? d.home.name : d.away.name]) as never}
                labelFormatter={(v) => `${v}’`}
              />
              <Line type="stepAfter" dataKey="home" stroke={colors.home} dot={false} strokeWidth={2} />
              <Line type="stepAfter" dataKey="away" stroke={colors.away} dot={false} strokeWidth={2} />
              {(d.xgFlow || []).filter((p) => p.goal).map((p, i) => (
                <ReferenceDot key={i} x={p.minute} y={p[p.side as 'home' | 'away']} r={4}
                  fill={p.side === 'home' ? colors.home : colors.away} stroke="#fff" />
              ))}
            </LineChart>
          </ResponsiveContainer>
          <p className="text-center text-[11px] text-muted">{t('match.xgFlow')}</p>
        </div>
      )}
    </div>
  );
}

function PlayersTab({ d, colors }: { d: MatchDetailData; colors: TeamColors }) {
  const { t } = useI18n();
  const [sortKey, setSortKey] = useState<string>('minutes');
  const [dir, setDir] = useState(-1);
  const render = (side: 'home' | 'away') => {
    const ps = d.playerStats?.[side];
    if (!ps) return null;
    const cols = ps.columns.filter((c) => c.stat !== 'nationality' && c.stat !== 'age');
    const rows = [...ps.rows].sort((x, y) => {
      const xv = parseFloat(x[sortKey]) || 0;
      const yv = parseFloat(y[sortKey]) || 0;
      return (yv - xv) * dir * -1;
    });
    return (
      <div key={side} className="min-w-0 border-l-2 pl-3" style={{ borderColor: colors[side] }}>
        <h4 className="mb-1 flex items-center gap-2 text-sm font-semibold text-primary">
          <Crest slug={d[side].slug} size={14} /> {d[side].name}
        </h4>
        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular-nums">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wider text-muted">
                {cols.map((c) => (
                  <th key={c.stat}
                    className="cursor-pointer px-1.5 py-1 font-semibold hover:text-primary"
                    onClick={() => { setDir(sortKey === c.stat ? -dir : -1); setSortKey(c.stat); }}>
                    {c.label || c.stat}
                    {sortKey === c.stat ? (dir === -1 ? ' ↓' : ' ↑') : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-border-light">
                  {cols.map((c) => {
                    const v = r[c.stat];
                    const n = parseFloat(v);
                    return (
                      <td key={c.stat} className={`px-1.5 py-1 ${c.stat === 'player' ? 'font-medium text-primary' : 'text-secondary'}`}>
                        {v === '' || v == null ? '—'
                          : c.stat === 'player' ? v
                          : !Number.isNaN(n) && !Number.isInteger(n) ? fmt(n) : v}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };
  return <div className="flex flex-col gap-6 py-2">{render('home')}{render('away')}</div>;
}

function H2HTab({ d, onOpen }: { d: MatchDetailData; onOpen: (mid: string) => void }) {
  const { t } = useI18n();
  const ctx = useClubOptional();
  const nameOf = (slug: string | null) =>
    ctx?.clubs.find((c) => c.slug === slug)?.name ?? slug ?? '?';
  if (!d.h2h?.length) return <p className="py-4 text-sm text-muted">{t('match.noH2h')}</p>;
  return (
    <ul className="flex flex-col divide-y divide-border-light py-2">
      {d.h2h.map((h, i) => (
        <li key={i}>
          <button
            type="button"
            disabled={!h.matchId}
            onClick={() => h.matchId && onOpen(h.matchId)}
            className="flex w-full items-center gap-3 px-2 py-2 text-left text-sm hover:bg-bg-secondary disabled:opacity-60"
          >
            <span className="w-20 text-xs tabular-nums text-muted">{h.date}</span>
            <Crest slug={h.home} size={14} />
            <span className="min-w-0 flex-1 truncate text-primary">
              {nameOf(h.home)} {h.gf}–{h.ga} {nameOf(h.home === d.home.slug ? d.away.slug : d.home.slug)}
            </span>
            <span className="text-[10px] text-muted">{h.competition}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/* ---------------------------------------------------------------- card */
const TABS = ['facts', 'lineups', 'playermap', 'stats', 'shots', 'players', 'h2h'] as const;
type Tab = (typeof TABS)[number];

export function MatchCard({
  mid, rows, index, onNavigate, onClose, clubs,
}: {
  mid: string;
  rows: MatchRow[];
  index: number;
  onNavigate: (idx: number) => void;
  onClose: () => void;
  clubs?: ClubIndexEntry[] | null;
}) {
  const { t } = useI18n();
  const clubContext = useClubOptional();
  const [data, setData] = useState<MatchDetailData | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<Tab>('facts');
  const cardRef = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<Element | null>(null);

  useEffect(() => {
    let live = true;
    loadMatch(mid).then((r) => {
      if (!live) return;
      if (r === MATCH_FAILED) setFailed(true);
      else setData(r);
    });
    return () => { live = false; };
  }, [mid]);

  // focus trap + esc
  useEffect(() => {
    lastFocus.current = document.activeElement;
    document.body.style.overflow = 'hidden';
    const el = cardRef.current;
    el?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'Tab' && el) {
        const f = el.querySelectorAll<HTMLElement>(
          'button, a[href], [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
        else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', onKey, true);
      (lastFocus.current as HTMLElement | null)?.focus?.();
    };
  }, [onClose]);

  const d = data;
  const teamColors = useTeamColors(d?.home.slug ?? null, d?.away.slug ?? null, clubs);
  const headerColor = clubContext?.club.color ?? clubContext?.clubs.find(c => c.slug === d?.home.slug)?.color ?? '#15345b';
  const rgb = /^#[0-9a-f]{6}$/i.test(headerColor) ? [1, 3, 5].map(i => parseInt(headerColor.slice(i, i + 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) : [0, 0, 0];
  const headerText = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722 > 0.179 ? '#111827' : '#ffffff';
  const row = rows[index];
  const hasShots = !!(d?.shots?.length || d?.tactical?.shots?.length);
  const hasPlayerMap = !!(d?.pitch?.home?.length || d?.tactical?.passNetwork?.home?.nodes?.length || d?.tactical?.territory?.grid?.length);
  const tabs = TABS.filter((tb) => (tb !== 'shots' || hasShots || !d) && (tb !== 'playermap' || !d || hasPlayerMap));

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        style={{ '--brand': clubContext?.club.brandLight ?? headerColor } as CSSProperties}
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('match.title')}
        tabIndex={-1}
        className="matchcard-in flex h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-border bg-surface shadow-2xl outline-none sm:h-auto sm:max-h-[90vh] sm:max-w-6xl sm:rounded-2xl"
      >
        {/* header */}
        <div className="shrink-0 px-4 py-4 sm:px-8 sm:py-5" style={{ backgroundColor: headerColor, color: headerText }}>
          <div className="flex items-center gap-2 text-xs">
            <span className="min-w-0 truncate">
              {d?.competition ?? row?.competition}
              {(d?.round ?? row?.round) ? ` · ${d?.round ?? row?.round}` : ''}
              {' · '}{(() => {
                const dt = d?.date ?? row?.date ?? '';
                const kk = d?.kickoff ?? row?.time;
                const bk = bkkKickoff(dt, kk);
                return bk ? `${bk.date} ${bk.time}` : `${dt}${kk ? ` ${kk}` : ''}`;
              })()}
            </span>
            <span className="ml-auto flex items-center gap-1">
              <button type="button" aria-label={t('match.prev')}
                disabled={index <= 0} onClick={() => onNavigate(index - 1)}
                className="rounded-lg p-2 hover:bg-black/10 disabled:opacity-30">
                <ChevronLeft size={16} />
              </button>
              <button type="button" aria-label={t('match.next')}
                disabled={index < 0 || index >= rows.length - 1} onClick={() => onNavigate(index + 1)}
                className="rounded-lg p-2 hover:bg-black/10 disabled:opacity-30">
                <ChevronRight size={16} />
              </button>
              <button type="button" aria-label={t('match.close')} onClick={onClose}
                className="rounded-lg p-2 hover:bg-black/10">
                <X size={16} />
              </button>
            </span>
          </div>
          <div className="my-5 grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:my-7 sm:gap-6">
            <div className="flex flex-col-reverse items-center gap-3 text-center sm:flex-row-reverse sm:justify-end sm:text-left">
              <div>
                <div className="text-xs font-bold sm:text-xl">{d?.home.name ?? '…'}</div>

              </div>
              <Crest slug={d?.home.slug ?? null} size={56} />
            </div>
            <div className="text-center text-3xl font-bold tabular-nums sm:text-6xl">
              {d ? `${d.home.score ?? '–'} – ${d.away.score ?? '–'}` : row ? `${row.gf}–${row.ga}` : '…'}
              {d?.home.score != null && d?.away.score != null && <span className="mt-2 block text-[10px] font-semibold tracking-widest opacity-80 sm:text-xs">{t('match.ft')}</span>}
              {d?.home.pens != null && (
                <span className="mt-2 block text-xs font-normal opacity-80">
                  ({d.home.pens}–{d.away.pens} {t('match.pens')})
                </span>
              )}
            </div>
            <div className="flex flex-col items-center gap-3 text-center sm:flex-row-reverse sm:justify-start sm:text-right">
              <Crest slug={d?.away.slug ?? null} size={56} />
              <div>
                <div className="text-xs font-bold sm:text-xl">{d?.away.name ?? '…'}</div>

              </div>
            </div>
          </div>
          <div className="text-center text-xs opacity-80">
            {[d?.venue, d?.attendance && `${t('match.att')}: ${d.attendance}`,
              d?.referee && `${t('match.ref')}: ${d.referee}`].filter(Boolean).join(' · ')}
          </div>
        </div>

        {/* tabs */}
        <div className="flex shrink-0 gap-2 overflow-x-auto border-b border-border bg-surface px-4 sm:px-8" role="tablist">
          {tabs.map((tb) => (
            <button
              key={tb} role="tab" aria-selected={tab === tb}
              onClick={() => setTab(tb)}
              className={`border-b-2 px-3 py-4 text-sm font-semibold whitespace-nowrap ${
                tab === tb ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-primary'
              }`}
            >
              {t(tb === 'playermap' && d?.source === 'fotmob' ? 'match.tab.playerPositions' : `match.tab.${tb}`)}
            </button>
          ))}
        </div>

        {/* body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 sm:px-8">
          {!d && !failed && (
            <div className="animate-pulse py-6">
              <div className="mx-auto h-4 w-40 rounded bg-bg-secondary" />
              <div className="mt-4 space-y-2">
                {[...Array(8)].map((_, i) => (
                  <div key={i} className="h-3 rounded bg-bg-secondary" style={{ width: `${90 - i * 6}%` }} />
                ))}
              </div>
            </div>
          )}
          {failed && (
            <div className="py-8 text-center text-sm text-muted">
              {t('matchLog.loadFail')}
              <button type="button" onClick={() => { setFailed(false); loadMatch(mid).then((r) => r === MATCH_FAILED ? setFailed(true) : setData(r)); }}
                className="ml-2 rounded bg-brand px-3 py-1 text-xs font-medium text-white">
                {t('matchLog.retry')}
              </button>
            </div>
          )}
          {d && tab === 'facts' && <FactsTab d={d} colors={teamColors} />}
          {d && tab === 'lineups' && <Pitch d={d} colors={teamColors} />}
          {d && tab === 'playermap' && <PlayerMap d={d} colors={teamColors} />}
          {d && tab === 'stats' && <StatsTab d={d} colors={teamColors} />}
          {d && tab === 'shots' && <ShotMapTab d={d} colors={teamColors} />}
          {d && tab === 'players' && <PlayersTab d={d} colors={teamColors} />}
          {d && tab === 'h2h' && <H2HTab d={d} onOpen={(m2) => { const i = rows.findIndex((r) => r.matchId === m2); if (i >= 0) onNavigate(i); }} />}
        </div>

        {/* footer */}
        {d?.reportUrl && (
          <div className="flex flex-wrap justify-end gap-x-4 gap-y-1 border-t border-border px-4 py-2">
            {d.h2hUrl && (
              <a href={d.h2hUrl} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline">
                {t('home.fixture.h2h')} <ExternalLink size={12} />
              </a>
            )}
            <a href={d.reportUrl} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline">
              {t(d.source === 'fotmob' ? 'matchLog.fotmobReport' : 'matchLog.report')} <ExternalLink size={12} />
            </a>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
