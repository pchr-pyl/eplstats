'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { useI18n } from '@/i18n/I18nContext';
import { fmt } from '@/lib/format';
import type { AnalystSeason } from '@/lib/data';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

type Row = Record<string, string | number | null | undefined>;
type Payload = Record<string, unknown> & { lastUpdated?: string; league?: string };

// columns that identify the row or carry metadata — never rendered as stats
const SKIP_COLS = new Set([
  'player_id', 'team_id', 'player_uuid', 'team_uuid',
  'contestantName', 'contestantClubName', 'contestantShortName', 'contestantCode',
  'first_name', 'last_name', 'date_of_birth', 'player', 'team',
  'squad_position', 'squad_position_detailed',
]);

// context columns: shown, but never divided in per-match/per-90 mode
const CONTEXT_COLS = new Set([
  'played', 'apps', 'mins_played', 'age', 'shirt_number', 'team_mins',
]);

// already-normalised rates/ratios: never divided, never suffixed with %
const RATE_COLS = new Set([
  'accuracy', 'shot_conv', 'np_shot_conv', 'chances_per_100_pass',
  'chances_sp_op_ratio', 'goals_prevented_rate', 'xg_per_shot',
  'np_xg_per_shot', 'dist_per_carry', 'dist_per_progressive_carry',
  'ppda', 'start_distance', 'direct_speed_for', 'passes_for', 'seq_time_for',
]);

const isPctCol = (k: string) =>
  /(_perc|_pct)$/.test(k) || ['accuracy', 'shot_conv', 'np_shot_conv', 'chances_sp_op_ratio'].includes(k);
const isRateCol = (k: string) =>
  isPctCol(k) || RATE_COLS.has(k) || k.includes('vs_xg');

const SUB_LABELS: Record<string, [string, string]> = {
  overall: ['Overall', 'ภาพรวม'],
  non_pen: ['Open play', 'เกมเปิด'],
  nonPenalty: ['Open play', 'เกมเปิด'],
  set_piece: ['Set pieces', 'ลูกตั้งเตะ'],
  misc: ['Misc', 'เบ็ดเตล็ด'],
  chanceCreation: ['Chance creation', 'การสร้างโอกาส'],
  passing: ['Passing', 'การจ่าย'],
  carries: ['Carries', 'การเลี้ยงบอล'],
  discipline: ['Discipline', 'วินัย'],
  goalkeeping: ['Goalkeeping', 'ผู้รักษาประตู'],
};

const TEAM_CATS: { key: string; en: string; th: string; subs: string[] }[] = [
  { key: 'attack', en: 'Attack', th: 'เกมรุก', subs: ['overall', 'non_pen', 'set_piece', 'misc'] },
  { key: 'defending', en: 'Defence', th: 'เกมรับ', subs: ['overall', 'non_pen', 'set_piece', 'misc'] },
  { key: 'possession', en: 'Possession', th: 'การครองบอล', subs: ['overall'] },
  { key: 'sequences', en: 'Sequences', th: 'จังหวะเกม', subs: ['overall'] },
  { key: 'misc', en: 'Fouls & cards', th: 'ฟาวล์/ใบเหลืองแดง', subs: ['overall'] },
];

const PLAY_CATS: { key: string; en: string; th: string; subs: string[] }[] = [
  { key: 'attack', en: 'Attack', th: 'เกมรุก', subs: ['overall', 'nonPenalty'] },
  { key: 'possession', en: 'Possession', th: 'การครองบอล', subs: ['chanceCreation', 'passing'] },
  { key: 'carries', en: 'Carries', th: 'การเลี้ยงบอล', subs: ['overall'] },
  { key: 'defending', en: 'Defence', th: 'เกมรับ', subs: ['overall', 'discipline'] },
  { key: 'goalkeeping', en: 'Goalkeeping', th: 'ผู้รักษาประตู', subs: ['overall'] },
];

const ACRONYMS: Record<string, string> = {
  xg: 'xG', xga: 'xGA', xgot: 'xGOT', np: 'NP', sot: 'SoT', sota: 'SoTA',
  ppda: 'PPDA', dfk: 'DFK', xa: 'xA', rec: 'Recoveries', vs: 'vs',
};

function colLabel(k: string): string {
  return k.split('_').map((w) => ACRONYMS[w] ?? w[0].toUpperCase() + w.slice(1)).join(' ');
}

function statCols(rows: Row[]): string[] {
  const keys = new Set<string>();
  for (const r of rows) for (const k of Object.keys(r)) if (!SKIP_COLS.has(k)) keys.add(k);
  return [...keys];
}

function cellValue(r: Row, k: string, mode: 'total' | 'rate', kind: 'team' | 'player'): number | null {
  const v = r[k];
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  if (mode === 'total' || CONTEXT_COLS.has(k) || isRateCol(k)) return v;
  const denom = kind === 'team' ? r['played'] : (r['mins_played'] as number) / 90;
  if (typeof denom !== 'number' || !denom) return null;
  return v / denom;
}

function fmtCell(v: number | null, k: string, rows: Row[], mode: 'total' | 'rate', kind: 'team' | 'player'): string {
  if (v == null) return '—';
  if (isPctCol(k)) return `${fmt(v, 2)}%`;
  const allInt = rows.every((r) => {
    const x = cellValue(r, k, mode, kind);
    return x == null || Number.isInteger(x);
  });
  return allInt ? String(Math.round(v)) : fmt(v, 2);
}

const EMPTY_ROWS: Row[] = [];

function StatTable({
  rows, kind, mode, nameOf, subOf,
}: {
  rows: Row[];
  kind: 'team' | 'player';
  mode: 'total' | 'rate';
  nameOf: (r: Row) => string;
  subOf?: (r: Row) => string;
}) {
  const { lang } = useI18n();
  const th = lang === 'th';
  const cols = useMemo(() => statCols(rows), [rows]);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [dir, setDir] = useState<1 | -1>(-1);

  const sorted = useMemo(() => {
    const arr = [...rows];
    if (!sortKey) {
      return kind === 'player'
        ? arr.sort((a, b) => ((b.apps as number) ?? 0) - ((a.apps as number) ?? 0) || ((b.mins_played as number) ?? 0) - ((a.mins_played as number) ?? 0))
        : arr;
    }
    return arr.sort((a, b) => {
      const av = cellValue(a, sortKey, mode, kind);
      const bv = cellValue(b, sortKey, mode, kind);
      if (av == null && bv == null) return nameOf(a).localeCompare(nameOf(b));
      if (av == null) return 1;
      if (bv == null) return -1;
      return (av - bv) * dir || nameOf(a).localeCompare(nameOf(b));
    });
  }, [rows, sortKey, dir, mode, kind, nameOf]);

  const click = (k: string) => {
    if (sortKey === k) setDir((d) => (d === 1 ? -1 : 1));
    else { setSortKey(k); setDir(-1); }
  };

  return (
    <div tabIndex={0} className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[900px] text-sm tabular-nums">
        <thead>
          <tr className="bg-bg-secondary text-[11px] font-bold tracking-wider text-muted">
            <th className="sticky left-0 z-10 bg-bg-secondary px-3 py-2 text-left">{th ? 'ชื่อ' : 'Name'}</th>
            {subOf && <th className="px-3 py-2 text-left">{th ? 'ตำแหน่ง' : 'Pos'}</th>}
            {cols.map((k) => (
              <th key={k} className="px-2 py-2 text-right">
                <button
                  type="button"
                  onClick={() => click(k)}
                  className={`inline-flex items-center gap-0.5 rounded px-1 py-0.5 hover:text-primary ${sortKey === k ? 'text-brand' : ''}`}
                  title={colLabel(k)}
                >
                  {colLabel(k)}
                  {sortKey === k ? (dir === -1 ? <ArrowDown size={11} /> : <ArrowUp size={11} />) : <ArrowUpDown size={11} className="opacity-40" />}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r, i) => (
            <tr key={i} className="border-t border-border hover:bg-bg-secondary/50">
              <td className="sticky left-0 z-10 bg-surface px-3 py-1.5 font-semibold text-primary">{nameOf(r)}</td>
              {subOf && <td className="px-3 py-1.5 text-xs text-muted">{subOf(r)}</td>}
              {cols.map((k) => {
                const v = cellValue(r, k, mode, kind);
                return (
                  <td key={k} className="px-2 py-1.5 text-right text-primary">
                    {fmtCell(v, k, [r], mode, kind)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AnalystClient({ seasons }: { seasons: AnalystSeason[] }) {
  const { lang } = useI18n();
  const th = lang === 'th';
  const tx = (en: string, t_: string) => (th ? t_ : en);
  const [season, setSeason] = useState(seasons[seasons.length - 1]?.season ?? '');
  const [tab, setTab] = useState<'teams' | 'players'>('teams');
  const [teamsEntry, setTeamsEntry] = useState<{ season: string; data: Payload | null }>({ season: '', data: null });
  const [playersEntry, setPlayersEntry] = useState<{ season: string; data: Payload | null }>({ season: '', data: null });
  const [mode, setMode] = useState<'total' | 'rate'>('total');

  useEffect(() => {
    if (!season) return;
    let alive = true;
    const ctrl = new AbortController();
    fetch(`${BASE_PATH}/data/analyst/teams-${season}.json`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive) setTeamsEntry({ season, data: d }); })
      .catch(() => { if (alive && !ctrl.signal.aborted) setTeamsEntry({ season, data: null }); });
    return () => {
      alive = false;
      ctrl.abort();
    };
  }, [season]);

  useEffect(() => {
    if (!season || tab !== 'players' || playersEntry.season === season) return;
    let alive = true;
    const ctrl = new AbortController();
    fetch(`${BASE_PATH}/data/analyst/players-${season}.json`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive) setPlayersEntry({ season, data: d }); })
      .catch(() => { if (alive && !ctrl.signal.aborted) setPlayersEntry({ season, data: null }); });
    return () => {
      alive = false;
      ctrl.abort();
    };
  }, [season, tab, playersEntry.season]);

  const teams = teamsEntry.season === season ? teamsEntry.data : null;
  const players = playersEntry.season === season ? playersEntry.data : null;
  const payload = tab === 'teams' ? teams : players;
  const cats = tab === 'teams' ? TEAM_CATS : PLAY_CATS;
  const [cat, setCat] = useState(cats[0].key);
  const [sub, setSub] = useState(cats[0].subs[0]);
  const [posGroup, setPosGroup] = useState('');
  const [teamFilter, setTeamFilter] = useState('');
  const [minApps, setMinApps] = useState(0);

  const activeCat = cats.find((c) => c.key === cat) ?? cats[0];
  const catKey = activeCat.key;
  const subs = activeCat.subs.filter((s) => {
    const d = (payload as Record<string, Record<string, Row[]>> | null)?.[catKey];
    return d && Array.isArray(d[s]) && d[s].length > 0;
  });
  const activeSub = subs.includes(sub) ? sub : (subs[0] ?? '');

  const d = payload as Record<string, Record<string, Row[]>> | null;
  const rawRows = d?.[catKey]?.[activeSub] ?? EMPTY_ROWS;

  const rows = useMemo(() => {
    if (tab === 'teams') return rawRows;
    return rawRows.filter((r) => {
      const pos = String(r.squad_position ?? '');
      const grp = pos === 'Goalkeeper' ? 'GK' : pos === 'Defender' ? 'DEF' : pos === 'Midfielder' ? 'MID' : pos === 'Forward' ? 'FWD' : '';
      if (posGroup && grp !== posGroup) return false;
      if (teamFilter && String(r.contestantShortName ?? '') !== teamFilter) return false;
      if (minApps > 0 && ((r.apps as number) ?? 0) < minApps) return false;
      return true;
    });
  }, [rawRows, tab, posGroup, teamFilter, minApps]);

  const teamOptions = useMemo(() => {
    const s = new Set<string>();
    for (const r of rawRows) { const v = r.contestantShortName; if (typeof v === 'string' && v) s.add(v); }
    return [...s].sort();
  }, [rawRows]);

  const lastUpdated = (payload?.metadata as { lastUpdated?: string } | undefined)?.lastUpdated
    ?? payload?.lastUpdated ?? null;

  const nameOf = (r: Row) =>
    tab === 'teams'
      ? String(r.contestantShortName ?? r.team ?? '—')
      : `${r.shirt_number != null ? `#${r.shirt_number} ` : ''}${r.player ?? '—'}`;
  const subOf = tab === 'players'
    ? (r: Row) => String(r.squad_position_detailed ?? r.squad_position ?? '')
    : undefined;

  return (
    <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">{tx('The Analyst · Opta', 'The Analyst · Opta')}</p>
          <h2 className="mt-0.5 font-display text-xl font-bold text-primary sm:text-2xl">{tx('Premier League stats, team & player', 'สถิติพรีเมียร์ลีก รายทีมและรายผู้เล่น')}</h2>
          <p className="mt-1 text-xs text-secondary">
            {tx('Season-to-date totals from Opta event data', 'ยอดรวมตั้งแต่ต้นฤดูกาลจากข้อมูล Opta')}
            {lastUpdated ? ` · ${tx('updated', 'อัปเดต')} ${lastUpdated.slice(0, 10)}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg bg-bg-secondary p-0.5 text-xs font-bold" role="tablist" aria-label={tx('Dataset view', 'มุมมองข้อมูล')}>
            {(['teams', 'players'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={tab === v}
                onClick={() => { setTab(v); setCat(v === 'teams' ? TEAM_CATS[0].key : PLAY_CATS[0].key); setSub(v === 'teams' ? TEAM_CATS[0].subs[0] : PLAY_CATS[0].subs[0]); }}
                className={`rounded-md px-3 py-1.5 transition-colors ${tab === v ? 'bg-brand text-white' : 'text-muted hover:text-primary'}`}
              >
                {v === 'teams' ? tx('Teams', 'ทีม') : tx('Players', 'ผู้เล่น')}
              </button>
            ))}
          </div>
          <div className="flex rounded-lg bg-bg-secondary p-0.5 text-xs font-bold" role="tablist" aria-label={tx('Stat mode', 'รูปแบบตัวเลข')}>
            {(['total', 'rate'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={mode === v}
                onClick={() => setMode(v)}
                className={`rounded-md px-3 py-1.5 transition-colors ${mode === v ? 'bg-brand text-white' : 'text-muted hover:text-primary'}`}
              >
                {v === 'total' ? tx('Totals', 'รวม') : tab === 'teams' ? tx('Per match', 'ต่อนัด') : tx('Per 90', 'ต่อ 90 นาที')}
              </button>
            ))}
          </div>
          <label className="text-xs font-bold text-muted">
            {tx('Season', 'ฤดูกาล')}
            <select value={season} onChange={(e) => setSeason(e.target.value)} className="ml-2 rounded-lg border border-border bg-bg-secondary px-2 py-1.5 text-primary">
              {seasons.map((s) => <option key={s.season} value={s.season}>{s.season}</option>)}
            </select>
          </label>
        </div>
      </div>

      {!payload ? (
        <p className="py-16 text-center text-sm text-muted">{tx('Loading…', 'กำลังโหลด…')}</p>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {cats.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => { setCat(c.key); setSub(c.subs[0]); }}
                className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${cat === c.key ? 'border-brand/40 bg-brand-soft text-brand' : 'border-border bg-bg-secondary text-secondary hover:text-primary'}`}
              >
                {tx(c.en, c.th)}
              </button>
            ))}
          </div>
          {subs.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {subs.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSub(s)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${activeSub === s ? 'bg-surface-elevated text-brand' : 'text-muted hover:text-primary'}`}
                >
                  {tx(SUB_LABELS[s]?.[0] ?? s, SUB_LABELS[s]?.[1] ?? s)}
                </button>
              ))}
            </div>
          )}

          {tab === 'players' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select aria-label={tx('Filter by position', 'กรองตามตำแหน่ง')} value={posGroup} onChange={(e) => setPosGroup(e.target.value)} className="rounded-lg border border-border bg-bg-secondary px-2 py-1.5 text-primary">
                <option value="">{tx('All positions', 'ทุกตำแหน่ง')}</option>
                <option value="GK">{tx('Goalkeepers', 'ผู้รักษาประตู')}</option>
                <option value="DEF">{tx('Defenders', 'กองหลัง')}</option>
                <option value="MID">{tx('Midfielders', 'กองกลาง')}</option>
                <option value="FWD">{tx('Forwards', 'กองหน้า')}</option>
              </select>
              <select aria-label={tx('Filter by team', 'กรองตามทีม')} value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)} className="rounded-lg border border-border bg-bg-secondary px-2 py-1.5 text-primary">
                <option value="">{tx('All teams', 'ทุกทีม')}</option>
                {teamOptions.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
              <label className="flex items-center gap-1.5 font-bold text-muted">
                {tx('Min apps', 'ลงอย่างน้อย')}
                <input
                  type="number"
                  min={0}
                  value={minApps}
                  onChange={(e) => setMinApps(Math.max(0, Number(e.target.value) || 0))}
                  className="w-16 rounded-lg border border-border bg-bg-secondary px-2 py-1.5 text-primary"
                />
              </label>
              <span className="text-muted">{rows.length} {tx('players', 'ผู้เล่น')}</span>
            </div>
          )}

          <StatTable
            key={`${activeCat.key}.${activeSub}.${mode}.${tab}`}
            rows={rows}
            kind={tab === 'teams' ? 'team' : 'player'}
            mode={mode}
            nameOf={nameOf}
            subOf={subOf}
          />
          <p className="text-xs text-muted">
            {tx('Source: The Analyst (StatsPerform Opta). Percentages shown as %; per-match divides counting stats by matches played, per-90 by minutes/90. Rates and percentages are never divided.', 'แหล่งข้อมูล: The Analyst (Opta) · ค่า % แสดงเป็นเปอร์เซ็นต์ · Per match หารด้วยจำนวนนัด, Per 90 หารด้วยจำนวนนาที/90 · อัตราส่วนไม่ถูกหาร')}
          </p>
        </div>
      )}
    </main>
  );
}
