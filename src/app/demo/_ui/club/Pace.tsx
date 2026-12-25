'use client';

import { useMemo, useState } from 'react';
import {
  RACE_DEFS, aggregate, bySeason, cumSeries, extrasFrom, playedPl, type ExtrasMap, type PaceSide, type RaceMetric, type WinAgg,
} from '@/lib/pace';
import type { MatchRow, SeasonMatchlogs } from '@/lib/types';
import { loadMatchlogs, useFiles, useT } from '../../_lib/client';
import { SeasonSelect, seasonName, useSeason } from '../../_lib/season';
import type { Game } from '../../_lib/types';
import { ResultMark, Tabs } from '../bits';
import { LineChart, type Series } from '../charts';
import { Check, DASH, DataTable, Figure, Pills, n2, per, plus, type Col } from '../kit';
import { Opponent, VENUE, ordinal, rows } from './shared';

type Kind = 'int' | 'dec' | 'pct' | 'diff';
interface Measure { k: string; name: [string, string]; kind: Kind; low?: boolean | null; get: (a: WinAgg) => number | null; n?: (a: WinAgg) => number; rate?: boolean }
const x = (n: number, v: number) => (n ? v : null);
const M: Record<string, Measure> = {
  pts: { k: 'pts', name: ['Points', 'แต้ม'], kind: 'int', get: (a) => a.pts, rate: true },
  gf: { k: 'gf', name: ['Goals', 'ประตู'], kind: 'int', get: (a) => a.gf, rate: true },
  xg: { k: 'xg', name: ['xG', 'xG'], kind: 'dec', get: (a) => x(a.xgN, a.xg), n: (a) => a.xgN, rate: true },
  gfx: { k: 'gfx', name: ['Goals minus xG', 'ประตูลบ xG'], kind: 'diff', get: (a) => (a.xgN === a.k ? x(a.xgN, a.gf - a.xg) : null) },
  sh: { k: 'sh', name: ['Shots', 'ยิง'], kind: 'int', get: (a) => x(a.shN, a.sh), n: (a) => a.shN, rate: true },
  sot: { k: 'sot', name: ['On target', 'ตรงกรอบ'], kind: 'int', get: (a) => x(a.shN, a.sot), n: (a) => a.shN, rate: true },
  sotp: { k: 'sotp', name: ['On target %', 'ตรงกรอบ %'], kind: 'pct', get: (a) => (a.sh ? (a.sot / a.sh) * 100 : null), n: (a) => a.shN },
  gsh: { k: 'gsh', name: ['Goals per shot', 'ประตูต่อการยิง'], kind: 'dec', get: (a) => (a.sh ? a.shGf / a.sh : null), n: (a) => a.shN },
  ga: { k: 'ga', name: ['Conceded', 'เสียประตู'], kind: 'int', low: true, get: (a) => a.ga, rate: true },
  xga: { k: 'xga', name: ['xGA', 'xGA'], kind: 'dec', low: true, get: (a) => x(a.xgN, a.xga), n: (a) => a.xgN, rate: true },
  gax: { k: 'gax', name: ['Conceded minus xGA', 'เสียลบ xGA'], kind: 'diff', low: true, get: (a) => (a.xgN === a.k ? x(a.xgN, a.ga - a.xga) : null) },
  shA: { k: 'shA', name: ['Shots faced', 'โดนยิง'], kind: 'int', low: true, get: (a) => x(a.shAN, a.shA), n: (a) => a.shAN, rate: true },
  sotA: { k: 'sotA', name: ['On target faced', 'โดนยิงตรงกรอบ'], kind: 'int', low: true, get: (a) => x(a.kN, a.sotA), n: (a) => a.kN, rate: true },
  saves: { k: 'saves', name: ['Saves', 'เซฟ'], kind: 'int', low: null, get: (a) => x(a.kN, a.saves), n: (a) => a.kN, rate: true },
  svp: { k: 'svp', name: ['Save %', 'เซฟ %'], kind: 'pct', get: (a) => (a.sotA ? (a.saves / a.sotA) * 100 : null), n: (a) => a.kN },
  cs: { k: 'cs', name: ['Clean sheets', 'คลีนชีต'], kind: 'int', get: (a) => a.cs, rate: true },
};
const LISTS: Record<PaceSide, string[]> = {
  attack: ['pts', 'gf', 'xg', 'gfx', 'sh', 'sot', 'sotp', 'gsh'],
  defense: ['pts', 'ga', 'xga', 'gax', 'shA', 'sotA', 'saves', 'svp', 'cs'],
};
const NEEDS_LOG = ['sh', 'sot', 'shA', 'sotA', 'sotp', 'gsh', 'saves', 'svp'];
const show = (k: Kind, v: number | null) => (v == null ? DASH : k === 'pct' ? `${n2(v)}%` : k === 'diff' ? plus(v) : k === 'dec' ? n2(v) : String(v));

/** The first N league matches of this season against the same stage of every other one. */
export function Pace({ side, slug, games }: { side: PaceSide; slug: string; games: Game[] }) {
  const { t } = useT();
  const { season: picked } = useSeason();
  const map = useMemo(() => bySeason(playedPl(rows(games))), [games]);
  const scope = useMemo(() => [...map.keys()].sort(), [map]);
  const cur = scope.includes(picked) ? picked : scope[scope.length - 1];
  const [cmpPick, setCmp] = useState<string | null>(null);
  const others = scope.filter((s) => s !== cur);
  const cmp = cmpPick && others.includes(cmpPick) ? cmpPick : others.filter((s) => s < cur).at(-1) ?? others[0] ?? null;
  const list = map.get(cur) ?? [];
  const [nPick, setN] = useState<{ s: string; n: number } | null>(null);
  const longest = Math.max(1, ...scope.map((s) => map.get(s)!.length));
  const n = Math.min(longest, nPick?.s === cur ? nPick.n : list.length);
  const [metric, setMetric] = useState<RaceMetric>('pts');
  const [every, setEvery] = useState(true);
  const [wide, setWide] = useState(false);
  const deep = NEEDS_LOG.includes(metric);

  // Shot figures live in one file per season: two are read at first, all only when a shot measure is ranked.
  const want = (deep ? scope : [cur, cmp]).filter((s): s is string => !!s);
  const files = useFiles<SeasonMatchlogs>(want.map((s) => `${slug}|${s}`), loadMatchlogs);
  const ready = files.every((f) => f !== undefined);
  const sig = files.map((f) => (f ? 1 : 0)).join('') + want.join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ex = useMemo(() => new Map<string, ExtrasMap>(want.map((s, i) => [s, extrasFrom(files[i] ?? null)])), [sig]);

  const agg = (s: string) => aggregate(s, map.get(s) ?? [], ex.get(s) ?? null, n);
  const defs = LISTS[side].map((k) => M[k]);
  const a = cur ? agg(cur) : null, b = cmp ? agg(cmp) : null;
  if (!a || !cur) return null;
  const nm = (m: Measure) => t(...m.name);
  const cov = (m: Measure, w: WinAgg) => { const c = m.n?.(w); return c != null && c > 0 && c < w.k ? <small> {c}/{w.k}</small> : null; };

  const race = RACE_DEFS[side];
  const rd = M[metric];
  const xMax = wide ? longest : Math.min(longest, Math.max(n + 5, 10));
  const covered = (s: string) => { const w = aggregate(s, map.get(s) ?? [], ex.get(s) ?? null, 99); return !rd.n || rd.n(w) / Math.max(1, w.k) >= 0.9; };
  const line = (s: string): (number | null)[] => {
    if (!covered(s)) return Array(xMax).fill(null);
    const c = cumSeries(map.get(s) ?? [], ex.get(s) ?? null, metric);
    return Array.from({ length: xMax }, (_, i) => c[i] ?? null);
  };
  const series: Series[] = [
    ...(every ? others.filter((s) => s !== cmp).map((s): Series => ({ k: s, name: seasonName(s), color: 'var(--ink-2)', v: line(s), faint: true })) : []),
    ...(cmp ? [{ k: cmp, name: seasonName(cmp), color: 'var(--el-zone)', v: line(cmp), dash: true }] : []),
    { k: cur, name: seasonName(cur), color: 'var(--cl)', v: line(cur) },
  ].filter((s) => s.v.some((v) => v != null));

  const cols = defs.filter((d) => deep || !NEEDS_LOG.includes(d.k));
  const rank = scope.map((s) => agg(s)).filter((w) => w.k >= Math.min(n, 1)).sort((p, q) => {
    const u = rd.get(p), v = rd.get(q);
    if (u == null || v == null) return u == null ? (v == null ? 0 : 1) : -1;
    return rd.low ? u - v : v - u;
  });
  const at = rank.findIndex((w) => w.season === cur) + 1;

  return (
    <section>
      <h2>{t(`The first ${n} league matches`, `${n} นัดแรกในลีก`)}</h2>
      <p className="dx-lede">{t('How this season stands beside the same stage of any other season. Premier League only.', 'เทียบฤดูกาลนี้กับช่วงเดียวกันของฤดูกาลอื่น เฉพาะพรีเมียร์ลีก')}</p>
      <div className="dx-ctrls">
        <label className="dx-range">
          <span>{t(`After ${n} matches`, `หลังแข่ง ${n} นัด`)}</span>
          <input type="range" min={1} max={longest} value={n} onChange={(e) => setN({ s: cur, n: +e.target.value })} />
        </label>
        {cmp && <label className="dx-field-l"><span>{t(`${seasonName(cur)} against`, `${seasonName(cur)} เทียบกับ`)}</span><SeasonSelect value={cmp} onChange={setCmp} options={others} label={t('Season to compare', 'ฤดูกาลที่จะเทียบ')} /></label>}
      </div>

      <DataTable
        rows={defs} id={(d) => d.k} head={t('Measure', 'ตัวชี้วัด')} name={nm}
        cols={[
          { k: 'a', h: seasonName(cur), v: (d) => d.get(a), f: (d) => <b>{show(d.kind, d.get(a))}{cov(d, a)}</b> },
          ...(b ? [
            { k: 'b', h: cmp ? seasonName(cmp) : '', v: (d: Measure) => d.get(b), f: (d: Measure) => <>{show(d.kind, d.get(b))}{cov(d, b)}</> },
            {
              k: 'd', h: t('Change', 'เปลี่ยน'), v: (d: Measure) => (d.get(a) == null || d.get(b) == null ? null : d.get(a)! - d.get(b)!),
              f: (d: Measure) => {
                const p = d.get(a), q = d.get(b);
                if (p == null || q == null) return DASH;
                const v = p - q;
                return <span className={d.low === null || Math.abs(v) < 0.005 ? undefined : (d.low ? v < 0 : v > 0) ? 'dx-tone-up' : 'dx-tone-down'}>{plus(v, d.kind === 'int' ? 0 : 2)}</span>;
              },
            },
          ] : []),
          { k: 'r', h: t('A match', 'ต่อนัด'), v: (d) => (d.rate ? per(d.get(a), d.n ? d.n(a) : a.k) : null), dec: 2 },
        ]}
      />
      {a.k < n && <p className="dx-note">{t(`${seasonName(cur)} has ${a.k} matches so far, so its total stops there.`, `${seasonName(cur)} แข่งไปแล้ว ${a.k} นัด ตัวเลขจึงคิดเท่าที่มี`)}</p>}

      <div className="dx-gap">
        <Figure
          title={t(`${rd.name[0]}, running total`, `${rd.name[1]}สะสม`)} file={`${slug}-pace-${metric}`} labels={false}
          side={<Tabs label={t('Matches shown', 'ช่วงนัด')} value={wide ? 'all' : 'near'} onChange={(v) => setWide(v === 'all')} options={[{ v: 'near', label: t('Start', 'ต้นฤดูกาล') }, { v: 'all', label: t('Whole season', 'ทั้งฤดูกาล') }]} />}
          legend={[{ label: seasonName(cur), color: 'var(--accent)' }]}
        >
          <div className="dx-ctrls dx-ctrls-tight">
            <Pills<RaceMetric> label={t('Measure', 'ตัวชี้วัด')} value={metric} onChange={setMetric} options={race.map((r) => ({ v: r.key, label: nm(M[r.key]) }))} />
            <Check checked={every} onChange={setEvery}>{t('Show every season', 'แสดงทุกฤดูกาล')}</Check>
          </div>
          <LineChart x={Array.from({ length: xMax }, (_, i) => String(i + 1))} xFull={(i) => t(`After ${i + 1} matches`, `หลังแข่ง ${i + 1} นัด`)} series={series} quiet name={t(`${rd.name[0]} by number of matches`, `${rd.name[1]}ตามจำนวนนัด`)} show={(v) => (rd.kind === 'int' ? String(v) : n2(v))} zero />
          {!ready && <p className="dx-note" role="status">{t('Reading the shot files', 'กำลังอ่านข้อมูลการยิง')}</p>}
        </Figure>
      </div>

      <div className="dx-gap">
        <Figure title={t(`Every season after ${n} matches`, `ทุกฤดูกาลหลังแข่ง ${n} นัด`)} file={`${slug}-starts-${side}`}
          lede={at > 0 && rd.get(a) != null ? t(`${seasonName(cur)} is ${at}${ordinal(at, 'en')} of ${rank.length} for ${rd.name[0].toLowerCase()}.`, `${seasonName(cur)} อยู่อันดับ ${at} จาก ${rank.length} ฤดูกาลในด้าน${rd.name[1]}`) : undefined}>
          <DataTable
            rows={rank} id={(w) => w.season} head={t('Season', 'ฤดูกาล')} name={(w) => seasonName(w.season)} limit={12}
            rowAttr={(w) => ({ 'data-me': w.season === cur ? '' : undefined, 'data-vs': w.season === cmp ? '' : undefined })}
            cols={[
              { k: 'wdl', h: t('W–D–L', 'ช–ส–พ'), v: (w) => w.w * 3 + w.d, f: (w) => `${w.w}–${w.d}–${w.l}` },
              ...cols.map((d): Col<WinAgg> => ({ k: d.k, h: nm(d), v: (w) => d.get(w), f: (w) => <>{show(d.kind, d.get(w))}{cov(d, w)}</>, low: !!d.low, best: d.low !== null })),
            ]}
          />
          {!deep && <p className="dx-note">{t('Choose a shot measure above to add the shot columns.', 'เลือกตัวชี้วัดเรื่องการยิงด้านบนเพื่อเพิ่มคอลัมน์การยิง')}</p>}
        </Figure>
      </div>

      {cmp && <Like side={side} slug={slug} n={n} cur={list} cmp={map.get(cmp) ?? []} names={[seasonName(cur), seasonName(cmp)]} ex={ex} />}
    </section>
  );
}

/** The same fixture, home or away, in both seasons. */
function Like({ side, slug, n, cur, cmp, names, ex }: { side: PaceSide; slug: string; n: number; cur: MatchRow[]; cmp: MatchRow[]; names: [string, string]; ex: Map<string, ExtrasMap> }) {
  const { t } = useT();
  const list = cur.slice(0, n).map((m, i) => ({ i, a: m, b: cmp.find((c) => c.opponent === m.opponent && c.venue === m.venue) ?? null }));
  type R = (typeof list)[number];
  const pts = (m: MatchRow) => (m.result === 'W' ? 3 : m.result === 'D' ? 1 : 0);
  const xg = (m: MatchRow | null) => (m ? (side === 'attack' ? m.xg : m.xga) : null);
  const sh = (m: MatchRow | null) => { const e = m ? ex.get(m.season)?.get(m.date) : null; return (side === 'attack' ? e?.sh : e?.shA) ?? null; };
  const both = list.filter((r) => r.b);
  const sum = (f: (m: MatchRow) => number | null, k: 'a' | 'b') => {
    const u = both.filter((r) => f(r.a) != null && f(r.b!) != null);
    return u.length ? u.reduce((s, r) => s + f(r[k]!)!, 0) : null;
  };
  const xn = side === 'attack' ? 'xG' : 'xGA', sn = side === 'attack' ? t('Shots', 'ยิง') : t('Faced', 'โดนยิง');
  const score = (m: MatchRow | null) => (m ? <span className="dx-inl dx-scorecell">{m.gf}–{m.ga} <ResultMark r={m.result!} /></span> : DASH);
  const cols: Col<R>[] = [
    { k: 'v', h: t('Venue', 'สนาม'), left: true, v: (r) => VENUE(r.a.venue, t) },
    { k: 'a', h: names[0], v: (r) => pts(r.a), f: (r) => score(r.a) }, { k: 'b', h: names[1], v: (r) => (r.b ? pts(r.b) : null), f: (r) => score(r.b) },
    { k: 'd', h: t('Points', 'แต้ม'), v: (r) => (r.b ? pts(r.a) - pts(r.b) : null), sign: true },
    { k: 'xa', h: `${xn} ${names[0]}`, v: (r) => xg(r.a), dec: 2 }, { k: 'xb', h: `${xn} ${names[1]}`, v: (r) => xg(r.b), dec: 2 },
    { k: 'sa', h: `${sn} ${names[0]}`, v: (r) => sh(r.a) }, { k: 'sb', h: `${sn} ${names[1]}`, v: (r) => sh(r.b) },
  ];
  const A = sum(pts, 'a'), B = sum(pts, 'b');
  const c = (v: number | null, dec = 0) => (v == null ? DASH : v.toFixed(dec));
  return (
    <div className="dx-gap">
      <Figure title={t('Same opponent, same venue', 'คู่แข่งเดียวกัน สนามเดียวกัน')} file={`${slug}-like-${side}`}
        lede={both.length ? t(`${both.length} of these ${list.length} fixtures were also played in ${names[1]}: ${A} points now, ${B} then.`, `มี ${both.length} จาก ${list.length} นัดที่เจอใน ${names[1]} ด้วย ตอนนี้ได้ ${A} แต้ม ตอนนั้นได้ ${B}`) : t(`None of these opponents were met at the same venue in ${names[1]}.`, `ไม่มีคู่แข่งที่เจอสนามเดียวกันใน ${names[1]}`)}>
        <DataTable
          rows={list} cols={cols} id={(r) => String(r.i)} head={t('Opponent', 'คู่แข่ง')} name={(r) => <Opponent m={r.a as unknown as Game} />} limit={12}
          total={both.length ? [{ name: t(`Total, ${both.length} in both`, `รวม ${both.length} นัดที่มีทั้งคู่`), cells: { a: A, b: B, d: plus((A ?? 0) - (B ?? 0), 0), xa: c(sum(xg, 'a'), 2), xb: c(sum(xg, 'b'), 2), sa: c(sum(sh, 'a')), sb: c(sum(sh, 'b')) } }] : undefined}
        />
      </Figure>
    </div>
  );
}
