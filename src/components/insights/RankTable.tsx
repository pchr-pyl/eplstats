'use client';

import { useMemo, useState } from 'react';
import { Grid3x3 } from 'lucide-react';
import { ClubCrest } from '@/components/LeagueHome';
import { VisualFrame } from '@/components/VisualFrame';
import { fmt, signed } from '@/lib/format';
import type { ClubIndexEntry } from '@/lib/types';
import type { QuadrantClub } from '@/lib/quadrants';

type Group = 'attack' | 'defence' | 'overall';
interface Metric {
  key: string;
  group: Group;
  en: string;
  th: string;
  short: string;
  /** true = higher value ranks better */
  high: boolean;
  get: (r: QuadrantClub) => number | null;
  show: (v: number) => string;
}

const div = (a: number | null, b: number | null) => (a == null || b == null || b === 0 ? null : a / b);
const pct = (v: number) => `${fmt(v, 2)}%`;
const num = (v: number) => (Number.isInteger(v) ? String(v) : fmt(v, 2));

const METRICS: Metric[] = [
  { key: 'gf', group: 'attack', en: 'Goals', th: 'ประตูที่ยิงได้', short: 'GF', high: true, get: r => r.gfTot, show: num },
  { key: 'sh', group: 'attack', en: 'Shots', th: 'จำนวนการยิง', short: 'Sh', high: true, get: r => r.shTot, show: num },
  { key: 'conv', group: 'attack', en: 'Shot conversion rate', th: 'อัตราเปลี่ยนการยิงเป็นประตู', short: 'Conv%', high: true, get: r => { const v = div(r.gfTot, r.shTot); return v == null ? null : v * 100; }, show: pct },
  { key: 'xg', group: 'attack', en: 'Expected goals / match', th: 'xG ต่อนัด', short: 'xG', high: true, get: r => r.xg, show: v => fmt(v, 2) },
  { key: 'ga', group: 'defence', en: 'Goals conceded', th: 'ประตูที่เสีย', short: 'GA', high: false, get: r => r.gaTot, show: num },
  { key: 'sha', group: 'defence', en: 'Shots faced', th: 'จำนวนครั้งที่โดนยิง', short: 'ShA', high: false, get: r => r.shATot, show: num },
  { key: 'concr', group: 'defence', en: 'Shot concession rate', th: 'อัตราโดนยิงแล้วเสียประตู', short: 'Conc%', high: false, get: r => { const v = div(r.gaTot, r.shATot); return v == null ? null : v * 100; }, show: pct },
  { key: 'xga', group: 'defence', en: 'xG against / match', th: 'xGA ต่อนัด', short: 'xGA', high: false, get: r => r.xga, show: v => fmt(v, 2) },
  { key: 'xgaperf', group: 'defence', en: 'xGA performance / match', th: 'เสียจริง − xGA ต่อนัด', short: 'GA−xGA', high: false, get: r => (r.xgGa == null || r.xga == null ? null : r.xgGa - r.xga), show: v => signed(v, 2) },
  { key: 'shq', group: 'defence', en: 'Shot faced quality', th: 'คุณภาพช็อตที่โดนยิง', short: 'xGA/ShA', high: false, get: r => div(r.xga, r.shATot == null ? null : r.shATot / r.mp), show: v => fmt(v, 2) },
  { key: 'pts', group: 'overall', en: 'Points', th: 'แต้ม', short: 'Pts', high: true, get: r => r.pts, show: num },
  { key: 'gd', group: 'overall', en: 'Goal difference', th: 'ผลต่างประตู', short: 'GD', high: true, get: r => r.gd, show: v => (v > 0 ? `+${v}` : String(v)) },
  { key: 'xgd', group: 'overall', en: 'xG difference / match', th: 'ผลต่าง xG ต่อนัด', short: 'xGD', high: true, get: r => (r.xg == null || r.xga == null ? null : r.xg - r.xga), show: v => signed(v, 2) },
];

const GROUPS: { key: Group; en: string; th: string }[] = [
  { key: 'attack', en: 'Attack', th: 'เกมรุก' },
  { key: 'defence', en: 'Defence', th: 'เกมรับ' },
  { key: 'overall', en: 'Overall', th: 'ภาพรวม' },
];

interface RankCell { value: number | null; rank: number | null; tie: boolean }

/** Competition ranking (1,2,2,4) on values rounded to 2 dp; ties flagged with "=". */
function rankAll(rows: QuadrantClub[]): Map<string, Record<string, RankCell>> {
  const out = new Map<string, Record<string, RankCell>>(rows.map(r => [r.slug, {}]));
  for (const m of METRICS) {
    const vals = rows.map(r => ({ slug: r.slug, v: m.get(r) }));
    const key = (v: number) => Math.round(v * 100);
    const present = vals.filter((x): x is { slug: string; v: number } => x.v != null && Number.isFinite(x.v));
    for (const { slug, v } of vals) {
      if (v == null || !Number.isFinite(v)) { out.get(slug)![m.key] = { value: null, rank: null, tie: false }; continue; }
      const better = present.filter(o => (m.high ? key(o.v) > key(v) : key(o.v) < key(v))).length;
      const same = present.filter(o => key(o.v) === key(v)).length;
      out.get(slug)![m.key] = { value: v, rank: better + 1, tie: same > 1 };
    }
  }
  return out;
}

const ordinal = (n: number, th: boolean) => {
  if (th) return `อันดับ ${n}`;
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${s}`;
};

/** Rank → theme-aware heat colour (top fifth deep green … bottom fifth deep red). */
function heat(rank: number | null, n: number): React.CSSProperties {
  if (rank == null || n < 2) return {};
  const t = (rank - 1) / (n - 1);
  const [color, strength] =
    t <= 0.2 ? ['var(--success)', 85] : t <= 0.4 ? ['var(--success)', 35] : t < 0.6 ? ['var(--text-muted)', 18] : t < 0.8 ? ['var(--warning)', 45] : ['var(--danger)', 85];
  const strong = strength >= 85;
  return { background: `color-mix(in srgb, ${color} ${strength}%, transparent)`, color: strong ? '#fff' : undefined };
}

export function RankTable({ data, clubs, th }: { data: Record<string, QuadrantClub[]>; clubs: Map<string, ClubIndexEntry>; th: boolean }) {
  const tx = (en: string, t: string) => (th ? t : en);
  const seasons = Object.keys(data).sort().reverse();
  const [season, setSeason] = useState(seasons[0] ?? '');
  const rows = useMemo(() => data[season] ?? [], [data, season]);
  const [view, setView] = useState<'card' | 'heatmap'>('card');
  const [club, setClub] = useState('');
  const [sortKey, setSortKey] = useState('pts');

  const ranks = useMemo(() => rankAll(rows), [rows]);
  const n = rows.length;
  const name = (slug: string) => { const c = clubs.get(slug); return th && c?.nameTh ? c.nameTh : c?.shortName ?? c?.name ?? slug; };
  const byName = useMemo(() => [...rows].sort((a, b) => name(a.slug).localeCompare(name(b.slug))), [rows, th]); // eslint-disable-line react-hooks/exhaustive-deps
  const active = rows.find(r => r.slug === club) ?? rows.find(r => r.slug === 'man-utd') ?? byName[0];
  const cells = useMemo(() => (active ? ranks.get(active.slug) ?? {} : {}), [active, ranks]);
  const rankLabel = (c: RankCell) => (c.rank == null ? '—' : `${ordinal(c.rank, th)}${c.tie ? '=' : ''}`);

  // Auto storyline: best and worst ranked metrics for the selected club
  const story = useMemo(() => {
    const ranked = METRICS.filter(m => m.group !== 'overall').map(m => ({ m, c: cells[m.key] })).filter(x => x.c?.rank != null);
    const best = [...ranked].sort((a, b) => a.c.rank! - b.c.rank!).slice(0, 2);
    const worst = [...ranked].sort((a, b) => b.c.rank! - a.c.rank!).slice(0, 2).filter(x => x.c.rank! > n / 2);
    return { best, worst };
  }, [cells, n]);

  const sorted = useMemo(() => {
    const m = METRICS.find(x => x.key === sortKey)!;
    return [...rows].sort((a, b) => (ranks.get(a.slug)?.[m.key]?.rank ?? 99) - (ranks.get(b.slug)?.[m.key]?.rank ?? 99) || name(a.slug).localeCompare(name(b.slug)));
  }, [rows, ranks, sortKey, th]); // eslint-disable-line react-hooks/exhaustive-deps

  const xgCoverage = active ? `${active.xgMp}/${active.mp}` : '';

  return (
    <section id="rank-table" className="scroll-mt-24 rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted"><Grid3x3 size={13} />{tx('Rank heatmap', 'ตารางจัดอันดับแบบสี')}</p>
          <h2 className="mt-0.5 font-display text-lg font-bold text-primary sm:text-xl">{tx('Where each club ranks, metric by metric', 'แต่ละทีมอยู่อันดับเท่าไรในแต่ละสถิติ')}</h2>
          <p className="mt-1 text-xs text-secondary">{tx('Green = top of the league, red = bottom. Each metric ranked 1–', 'เขียว = ดีที่สุดในลีก, แดง = แย่ที่สุด จัดอันดับทุกสถิติ 1–')}{n}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg bg-bg-secondary p-0.5 text-xs font-bold" role="tablist">
            {(['card', 'heatmap'] as const).map(v => (
              <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)} className={`rounded-md px-3 py-1.5 transition-colors ${view === v ? 'bg-brand text-white' : 'text-muted hover:text-primary'}`}>
                {v === 'card' ? tx('Club card', 'การ์ดรายทีม') : tx('All 20 clubs', 'ทั้งลีก')}
              </button>
            ))}
          </div>
          <label className="text-xs font-bold text-muted">{tx('Season', 'ฤดูกาล')}
            <select value={season} onChange={e => setSeason(e.target.value)} className="ml-2 rounded-lg border border-border bg-bg-secondary px-2 py-1.5 text-primary">{seasons.map(s => <option key={s}>{s}</option>)}</select>
          </label>
        </div>
      </div>

      {!n ? <p className="py-12 text-center text-sm text-muted">{tx('No data for this season.', 'ฤดูกาลนี้ยังไม่มีข้อมูล')}</p> : view === 'card' && active ? (
        <div className="mt-4 grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <label className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold text-muted">
              <ClubCrest slug={active.slug} size={22} />
              <select value={active.slug} onChange={e => setClub(e.target.value)} className="rounded-lg border border-border bg-bg-secondary px-2 py-1.5 text-sm text-primary">
                {byName.map(r => <option key={r.slug} value={r.slug}>{name(r.slug)}</option>)}
              </select>
              <span className="font-normal">{active.mp} {tx('PL matches', 'นัดพรีเมียร์ลีก')}</span>
            </label>
            <VisualFrame
              title={`${name(active.slug)} — ${tx('Rank Card', 'การ์ดอันดับสถิติ')}`}
              subtitle={`PL ${season} · ${active.mp} ${tx('matches', 'นัด')}`}
              filename={`rank-card-${active.slug}-${season}`}
              th={th}
              fitMode="none"
            >
              <div className="overflow-hidden rounded-xl border border-border">
                <table className="w-full text-sm tabular-nums">
                  {GROUPS.map(g => (
                    <tbody key={g.key}>
                      <tr className="bg-bg-secondary text-[11px] font-bold uppercase tracking-wider text-muted">
                        <th className="px-3 py-1.5 text-left" colSpan={2}>{tx(g.en, g.th)}</th>
                        <th className="w-24 px-3 py-1.5 text-center">{tx('Rank', 'อันดับ')}</th>
                      </tr>
                      {METRICS.filter(m => m.group === g.key).map(m => {
                        const c = cells[m.key] ?? { value: null, rank: null, tie: false };
                        return (
                          <tr key={m.key} className="border-t border-border">
                            <td className="px-3 py-2 text-secondary">{tx(m.en, m.th)}</td>
                            <td className="px-3 py-2 text-right font-semibold text-primary">{c.value == null ? '—' : m.show(c.value)}</td>
                            <td className="px-3 py-2 text-center text-xs font-bold" style={heat(c.rank, n)}>{rankLabel(c)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  ))}
                </table>
              </div>
            </VisualFrame>
          </div>
          <aside className="flex flex-col gap-3 lg:col-span-5">
            <div className="rounded-xl border border-border bg-bg-secondary/60 p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-success">{tx('Strengths', 'จุดแข็ง')}</p>
              <ul className="mt-2 space-y-1 text-sm text-primary">
                {story.best.map(({ m, c }) => <li key={m.key}>{tx(m.en, m.th)} · <strong>{rankLabel(c)}</strong></li>)}
              </ul>
            </div>
            {story.worst.length > 0 && (
              <div className="rounded-xl border border-border bg-bg-secondary/60 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-danger">{tx('Weak spots', 'จุดอ่อน')}</p>
                <ul className="mt-2 space-y-1 text-sm text-primary">
                  {story.worst.map(({ m, c }) => <li key={m.key}>{tx(m.en, m.th)} · <strong>{rankLabel(c)}</strong></li>)}
                </ul>
              </div>
            )}
            <div className="rounded-xl border border-border p-4 text-xs leading-relaxed text-muted">
              <p><strong className="text-secondary">{tx('How to read', 'วิธีอ่าน')}:</strong> {tx('Conversion = goals ÷ shots. Concession rate = goals conceded ÷ shots faced. xGA performance = goals conceded − xGA (positive = conceding more than the chances deserved). Shot faced quality = xGA per shot faced (higher = opponents get better chances).', 'Conversion = ประตู ÷ ช็อต · Concession rate = ประตูที่เสีย ÷ ช็อตที่โดนยิง · xGA performance = เสียจริง − xGA (บวก = เสียมากกว่าที่ควร) · Shot faced quality = xGA ต่อ 1 ช็อตที่โดนยิง (สูง = คู่แข่งได้โอกาสอันตราย)')}</p>
              <p className="mt-2">{tx(`xG metrics are per match over matches with xG data (${xgCoverage} for this club) so clubs with missing xG are compared fairly.`, `สถิติ xG คิดเป็นค่าต่อนัด จากนัดที่มีข้อมูล xG (${xgCoverage} นัดสำหรับทีมนี้) เพื่อให้เทียบกันได้แฟร์แม้ข้อมูล xG ขาดบางนัด`)}</p>
            </div>
          </aside>
        </div>
      ) : (
        <div className="mt-4">
          <VisualFrame
            title={tx(`PL ${season} Rank Heatmap (All ${n} Clubs)`, `ตารางจัดอันดับทุกสถิติทั้ง ${n} ทีม · PL ${season}`)}
            subtitle={tx('1 = best in league (green) · 20 = bottom (red)', '1 = ดีที่สุดในลีก (เขียว) · 20 = อันดับสุดท้าย (แดง)')}
            filename={`rank-heatmap-${season}`}
            th={th}
            fitMode="table"
            defaultFit
          >
            <table className="w-full min-w-[820px] border-separate border-spacing-0.5 text-xs tabular-nums">
              <thead>
                <tr className="text-[10px] font-bold uppercase tracking-wider text-muted">
                  <th className="sticky left-0 z-10 bg-surface" />
                  {GROUPS.map(g => <th key={g.key} colSpan={METRICS.filter(m => m.group === g.key).length} className="border-b border-border pb-1">{tx(g.en, g.th)}</th>)}
                </tr>
                <tr className="text-[10px] font-bold text-muted">
                  <th className="sticky left-0 z-10 bg-surface px-2 py-1 text-left">{tx('Club', 'สโมสร')}</th>
                  {METRICS.map(m => (
                    <th key={m.key} className="px-1 py-1">
                      <button type="button" title={tx(m.en, m.th)} onClick={() => setSortKey(m.key)} className={`w-full rounded px-1 py-0.5 ${sortKey === m.key ? 'bg-brand text-white' : 'hover:text-primary'}`}>{m.short}</button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorted.map(r => {
                  const rc = ranks.get(r.slug) ?? {};
                  return (
                    <tr key={r.slug}>
                      <td className="sticky left-0 z-10 bg-surface px-2 py-1">
                        <button type="button" onClick={() => { setClub(r.slug); setView('card'); }} className="flex items-center gap-1.5 whitespace-nowrap font-semibold text-primary hover:text-brand">
                          <ClubCrest slug={r.slug} size={16} />{name(r.slug)}
                        </button>
                      </td>
                      {METRICS.map(m => {
                        const c = rc[m.key] ?? { value: null, rank: null, tie: false };
                        return (
                          <td key={m.key} title={`${tx(m.en, m.th)}: ${c.value == null ? '—' : m.show(c.value)}`} className="rounded px-1 py-1.5 text-center font-bold" style={heat(c.rank, n)}>
                            {c.rank ?? '—'}{c.tie ? '=' : ''}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </VisualFrame>
          <p className="mt-2 text-xs text-muted">{tx('Cells show rank (1 = best). Hover for the value, click a header to sort, click a club for its card.', 'ตัวเลขในช่อง = อันดับ (1 = ดีสุด) ชี้เพื่อดูค่าจริง คลิกหัวคอลัมน์เพื่อเรียง คลิกชื่อทีมเพื่อดูการ์ด')}</p>
        </div>
      )}
    </section>
  );
}
