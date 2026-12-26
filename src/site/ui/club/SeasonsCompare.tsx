'use client';

import { useMemo, useState } from 'react';
import { aggregate, extrasFrom, type ExtrasMap } from '@/lib/pace';
import type { SeasonMatchlogs } from '@/lib/types';
import { loadMatchlogs, useFiles, useQuery, useT } from '../../lib/client';
import { seasonName } from '../../lib/season';
import type { Game } from '../../lib/types';
import { Tabs } from '../bits';
import { LineChart, type Series } from '../charts';
import { CompTabs, DASH, DataTable, Figure, Missing, Pills, ShareButton, auto, n2, pc, per, plus, useComp } from '../kit';
import { WithGames, inSeason, isPlayed, rows, tally, type Tally } from './shared';
import { section, type ViewProps } from './Section';

const TONES = ['var(--cl)', 'var(--el-zone)', 'var(--cl-zone)', 'var(--won)', 'var(--lost)', 'var(--ink-2)'];

function SeasonsCompare({ slug }: ViewProps) {
  return <WithGames slug={slug}>{(games) => <Body slug={slug} games={games} />}</WithGames>;
}

type Metric = 'pts' | 'gd' | 'xg';
type S = Tally & { season: string; sh: number | null; sot: number | null; sota: number | null; saves: number | null };

/** Two to six of the club's own seasons side by side. */
function Body({ slug, games }: { slug: string; games: Game[] }) {
  const { t } = useT();
  const [group, setGroup] = useComp();
  const [raw, setRaw] = useQuery('vs', '');
  const [scope, setScope] = useState<'same' | 'full'>('same');
  const [metric, setMetric] = useState<Metric>('pts');
  const by = useMemo(() => {
    const m = new Map<string, Game[]>();
    for (const s of [...new Set(games.map((g) => g.season))].sort()) { const l = inSeason(games, s, group).filter(isPlayed); if (l.length) m.set(s, l); }
    return m;
  }, [games, group]);
  const all = [...by.keys()].reverse();
  const asked = raw.split(',').filter((s) => by.has(s)).slice(0, 6);
  const on = (asked.length ? asked : all.slice(0, 2)).sort((a, b) => b.localeCompare(a));
  const files = useFiles<SeasonMatchlogs>(on.map((s) => `${slug}|${s}`), loadMatchlogs);
  const lens = on.map((s) => by.get(s)!.length);
  const least = Math.min(...lens), most = Math.max(...lens);
  const n = scope === 'same' ? least : most;
  if (all.length < 1) return <div className="dx-wrap dx-stack"><section><CompTabs value={group} onChange={setGroup} /><Missing>{t('No matches in this competition.', 'ไม่มีนัดในรายการนี้')}</Missing></section></div>;
  const ppg = (s: string) => { const x = tally(by.get(s)!); return x.pts / x.mp; };
  const ranked = all.filter((s) => by.get(s)!.length >= (group === 'all' || group === 'premier-league' ? 10 : 3)).sort((a, b) => ppg(b) - ppg(a));
  const uniq = (l: (string | undefined)[]) => [...new Set(l.filter((x): x is string => !!x))];
  const presets = [
    { v: 'best', label: t('Latest and best', 'ล่าสุดกับดีที่สุด'), s: uniq([all[0], ranked.find((s) => s !== all[0])]) },
    { v: 'prev', label: t('Latest two', '2 ฤดูกาลล่าสุด'), s: all.slice(0, 2) }, { v: 'three', label: t('Last three', '3 ฤดูกาลล่าสุด'), s: all.slice(0, 3) }, { v: 'top', label: t('Best four', '4 ฤดูกาลที่ดีที่สุด'), s: ranked.slice(0, 4) },
  ].filter((p) => p.s.length > 1);
  const active = presets.find((p) => p.s.length === on.length && p.s.every((s) => on.includes(s)))?.v ?? '';
  const put = (l: string[]) => setRaw(l.join(','));
  const toggle = (s: string) => put(on.includes(s) ? (on.length > 1 ? on.filter((x) => x !== s) : on) : [...on, s].slice(-6));
  const ex = on.map((_, i): ExtrasMap => extrasFrom(files[i] ?? null, group));
  const data: S[] = on.map((s, i) => {
    const l = by.get(s)!.slice(0, n), a = aggregate(s, rows(l), ex[i], n);
    return { ...tally(l), season: s, sh: a.shN ? a.sh : null, sot: a.shN ? a.sot : null, sota: a.kN ? a.sotA : null, saves: a.kN ? a.saves : null };
  });
  const cum = (s: string) => { let x = 0; return by.get(s)!.map((m) => { const v = metric === 'pts' ? (m.result === 'W' ? 3 : m.result === 'D' ? 1 : 0) : metric === 'gd' ? m.gf! - m.ga! : m.xg; if (v == null) return null; x += v; return Math.round(x * 100) / 100; }); };
  const span = scope === 'same' ? least : most;
  const series: Series[] = on.map((s, i) => { const c = cum(s); return { k: s, name: seasonName(s), color: TONES[i], v: Array.from({ length: span }, (_, k) => c[k] ?? null) }; });
  type M = { k: string; l: string; f: (s: S) => number | null; show: (v: number) => string; low?: boolean; none?: boolean };
  const d2 = (v: number) => n2(v), pct = (v: number) => pc(v);
  const measures: M[] = [
    { k: 'mp', l: t('Played', 'แข่ง'), f: (s) => s.mp, show: auto, none: true }, { k: 'pts', l: t('Points', 'แต้ม'), f: (s) => s.pts, show: auto }, { k: 'ppg', l: t('Points a match', 'แต้มต่อนัด'), f: (s) => per(s.pts, s.mp), show: d2 },
    { k: 'w', l: t('Won', 'ชนะ'), f: (s) => s.w, show: auto }, { k: 'd', l: t('Drew', 'เสมอ'), f: (s) => s.d, show: auto, none: true }, { k: 'l', l: t('Lost', 'แพ้'), f: (s) => s.l, show: auto, low: true },
    { k: 'win', l: t('Won %', 'ชนะ %'), f: (s) => per(s.w * 100, s.mp), show: pct }, { k: 'dr', l: t('Drew %', 'เสมอ %'), f: (s) => per(s.d * 100, s.mp), show: pct, none: true }, { k: 'lo', l: t('Lost %', 'แพ้ %'), f: (s) => per(s.l * 100, s.mp), show: pct, low: true },
    { k: 'gf', l: t('Goals', 'ประตู'), f: (s) => s.gf, show: auto }, { k: 'gfm', l: t('Goals a match', 'ประตูต่อนัด'), f: (s) => per(s.gf, s.mp), show: d2 }, { k: 'ga', l: t('Conceded', 'เสียประตู'), f: (s) => s.ga, show: auto, low: true }, { k: 'gam', l: t('Conceded a match', 'เสียต่อนัด'), f: (s) => per(s.ga, s.mp), show: d2, low: true },
    { k: 'gd', l: t('Goal difference', 'ผลต่างประตู'), f: (s) => s.gf - s.ga, show: (v) => plus(v, 0) }, { k: 'cs', l: t('Clean sheet %', 'คลีนชีต %'), f: (s) => per(s.cs * 100, s.mp), show: pct },
    { k: 'xg', l: t('xG a match, league', 'xG ต่อนัด เฉพาะลีก'), f: (s) => per(s.xg, s.xgN), show: d2 }, { k: 'xga', l: t('xGA a match, league', 'xGA ต่อนัด เฉพาะลีก'), f: (s) => per(s.xga, s.xgN), show: d2, low: true }, { k: 'xgd', l: t('xG difference a match', 'ผลต่าง xG ต่อนัด'), f: (s) => (s.xg == null || s.xga == null ? null : per(s.xg - s.xga, s.xgN)), show: (v) => plus(v) },
    { k: 'sh', l: t('Shots', 'ยิง'), f: (s) => s.sh, show: auto }, { k: 'sot', l: t('On target', 'ตรงกรอบ'), f: (s) => s.sot, show: auto }, { k: 'sota', l: t('On target faced', 'โดนยิงตรงกรอบ'), f: (s) => s.sota, show: auto, low: true }, { k: 'sv', l: t('Saves', 'เซฟ'), f: (s) => s.saves, show: auto, none: true },
  ];
  const lead = (m: M) => { if (m.none || data.length < 2) return null; const v = data.map(m.f).filter((x): x is number => x != null); return v.length < 2 || new Set(v).size < 2 ? null : m.low ? Math.min(...v) : Math.max(...v); };
  const list = measures.filter((m) => data.some((s) => m.f(s) != null));
  const wins = data.map((s) => list.filter((m) => { const x = lead(m); return x != null && m.f(s) === x; }).length);
  const hasXg = on.some((s) => by.get(s)!.some((m) => m.xg != null));
  return (
    <div className="dx-wrap dx-stack">
      <section>
        <div className="dx-sechead"><h2>{t('Compare seasons', 'เทียบฤดูกาล')}</h2><ShareButton /></div>
        <p className="dx-lede">{t('Up to six seasons of this club. The choice stays in the address, so the link can be shared.', 'เลือกได้ไม่เกิน 6 ฤดูกาลของสโมสรนี้ ตัวเลือกอยู่ในลิงก์ แชร์ต่อได้')}</p>
        <div className="dx-ctrls"><CompTabs value={group} onChange={setGroup} has={(g) => games.some((m) => isPlayed(m) && inSeason([m], m.season, g).length > 0)} /><Pills label={t('Quick choices', 'ชุดแนะนำ')} value={active} onChange={(v) => put(presets.find((p) => p.v === v)!.s)} options={presets} /></div>
        <div className="dx-chips" role="group" aria-label={t('Seasons', 'ฤดูกาล')}>
          {all.map((s) => <button key={s} type="button" aria-pressed={on.includes(s)} disabled={!on.includes(s) && on.length >= 6} onClick={() => toggle(s)} style={on.includes(s) ? { boxShadow: `inset 0 -4px 0 ${TONES[on.indexOf(s)]}` } : undefined}>{seasonName(s)}</button>)}
        </div>
      </section>
      <Figure level={2} title={t('Through the season', 'เส้นทางตลอดฤดูกาล')} file={`${slug}-seasons-race`} legend={undefined}>
        <div className="dx-ctrls dx-ctrls-tight">
          <Pills<Metric> label={t('Measure', 'ตัวชี้วัด')} value={metric} onChange={setMetric} options={[{ v: 'pts', label: t('Points', 'แต้ม') }, { v: 'gd', label: t('Goal difference', 'ผลต่างประตู') }, { v: 'xg', label: 'xG', off: !hasXg }]} />
          {least !== most && <Tabs label={t('Matches counted', 'จำนวนนัดที่นับ')} value={scope} onChange={setScope} options={[{ v: 'same', label: t(`First ${least} of each`, `${least} นัดแรกเท่ากัน`) }, { v: 'full', label: t('Whole seasons', 'ทั้งฤดูกาล') }]} />}
        </div>
        <LineChart x={Array.from({ length: span }, (_, i) => String(i + 1))} xFull={(i) => t(`After ${i + 1} matches`, `หลังแข่ง ${i + 1} นัด`)} series={series} zero dec={metric === 'xg' ? 2 : 0} h={360} name={t('Running total by season', 'ยอดสะสมรายฤดูกาล')} />
      </Figure>
      <Figure level={2} title={scope === 'same' && least !== most ? t(`After ${least} matches each`, `หลังแข่งเท่ากัน ${least} นัด`) : t('Season against season', 'เทียบทีละตัวเลข')} file={`${slug}-seasons-table`} lede={data.length > 1 ? data.map((s, i) => `${seasonName(s.season)}: ${t(`best in ${wins[i]}`, `ดีที่สุด ${wins[i]} ด้าน`)}`).join(', ') : undefined}>
        <DataTable rows={list} id={(m) => m.k} head={t('Measure', 'ตัวชี้วัด')} name={(m) => m.l}
          cols={data.map((s) => ({ k: s.season, h: seasonName(s.season), v: (m: M) => m.f(s), f: (m: M) => { const v = m.f(s); return v == null ? DASH : v === lead(m) ? <b className="dx-lead">{m.show(v)}</b> : m.show(v); } }))} />
        <p className="dx-note">{t('Underlined is the best of the seasons chosen.', 'ขีดเส้นใต้คือดีที่สุดในฤดูกาลที่เลือก')}</p>
      </Figure>
    </div>
  );
}

export const SeasonsComparePage = section('compare', SeasonsCompare);
