'use client';

import { useMemo, type CSSProperties } from 'react';
import type { QuadrantClub } from '@/lib/quadrants';
import { useQuery, useSeen, useT } from '../_lib/client';
import { seasonName, useSeason } from '../_lib/season';
import { clubName, clubVars } from '../_lib/theme';
import { ClubLabel, Crest, Tabs } from './bits';
import { Check, DASH, DataTable, Figure, Missing, Select, auto, n2, pc, plus, type Col } from './kit';

interface Metric { k: string; g: 'att' | 'def' | 'all'; en: string; th: string; h: [string, string]; low?: boolean; get: (r: QuadrantClub) => number | null; show: (v: number) => string }
const div = (a: number | null, b: number | null) => (a == null || !b ? null : a / b);
const pct = (v: number | null) => (v == null ? null : v * 100);
const METRICS: Metric[] = [
  { k: 'gf', g: 'att', en: 'Goals', th: 'ประตูที่ยิงได้', h: ['Goals', 'ยิงได้'], get: (r) => r.gfTot, show: auto },
  { k: 'sh', g: 'att', en: 'Shots', th: 'จำนวนการยิง', h: ['Shots', 'ยิง'], get: (r) => r.shTot, show: auto },
  { k: 'conv', g: 'att', en: 'Shots that become goals', th: 'การยิงที่เป็นประตู', h: ['Scored %', 'เข้า %'], get: (r) => pct(div(r.gfTot, r.shTot)), show: pc },
  { k: 'xg', g: 'att', en: 'xG a match', th: 'xG ต่อนัด', h: ['xG', 'xG'], get: (r) => r.xg, show: n2 },
  { k: 'ga', g: 'def', en: 'Goals conceded', th: 'ประตูที่เสีย', h: ['Conceded', 'เสีย'], low: true, get: (r) => r.gaTot, show: auto },
  { k: 'sha', g: 'def', en: 'Shots faced', th: 'จำนวนครั้งที่โดนยิง', h: ['Faced', 'โดนยิง'], low: true, get: (r) => r.shATot, show: auto },
  { k: 'concr', g: 'def', en: 'Shots faced that go in', th: 'โดนยิงแล้วเสียประตู', h: ['Let in %', 'เสีย %'], low: true, get: (r) => pct(div(r.gaTot, r.shATot)), show: pc },
  { k: 'xga', g: 'def', en: 'xG against a match', th: 'xGA ต่อนัด', h: ['xGA', 'xGA'], low: true, get: (r) => r.xga, show: n2 },
  { k: 'xgaperf', g: 'def', en: 'Conceded minus xGA, a match', th: 'เสียจริงลบ xGA ต่อนัด', h: ['Against xGA', 'เทียบ xGA'], low: true, get: (r) => (r.xgGa == null || r.xga == null ? null : r.xgGa - r.xga), show: plus },
  { k: 'shq', g: 'def', en: 'Quality of shots faced (xGA per shot)', th: 'คุณภาพช็อตที่โดนยิง (xGA ต่อครั้ง)', h: ['xGA a shot', 'xGA ต่อช็อต'], low: true, get: (r) => div(r.xga, div(r.shATot, r.mp)), show: n2 },
  { k: 'pts', g: 'all', en: 'Points', th: 'แต้ม', h: ['Points', 'แต้ม'], get: (r) => r.pts, show: auto },
  { k: 'gd', g: 'all', en: 'Goal difference', th: 'ผลต่างประตู', h: ['+/−', '+/−'], get: (r) => r.gd, show: (v) => plus(v, 0) },
  { k: 'xgd', g: 'all', en: 'xG difference a match', th: 'ผลต่าง xG ต่อนัด', h: ['xG +/−', 'xG +/−'], get: (r) => (r.xg == null || r.xga == null ? null : r.xg - r.xga), show: plus },
];
const GROUPS = [['att', 'Attack', 'เกมรุก'], ['def', 'Defence', 'เกมรับ'], ['all', 'Overall', 'ภาพรวม']] as const;

interface Cell { v: number | null; rank: number | null; tie: boolean }
/** Rank per metric; equal at two decimals shares the place. */
function rankAll(rows: QuadrantClub[]) {
  const key = (v: number) => Math.round(v * 100);
  const out = new Map(rows.map((r) => [r.slug, {} as Record<string, Cell>]));
  for (const m of METRICS) {
    const vals = rows.map((r) => ({ slug: r.slug, v: m.get(r) }));
    const real = vals.map((x) => x.v).filter((v): v is number => v != null && Number.isFinite(v)).map(key);
    for (const { slug, v } of vals)
      out.get(slug)![m.k] = v == null || !Number.isFinite(v) ? { v: null, rank: null, tie: false } : { v, rank: real.filter((o) => (m.low ? o < key(v) : o > key(v))).length + 1, tie: real.filter((o) => o === key(v)).length > 1 };
  }
  return out;
}
export const place = (n: number, lang: string) => {
  if (lang === 'th') return `อันดับ ${n}`;
  return `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
};

export function RankMap({ rows }: { rows: QuadrantClub[] }) {
  const { lang, t } = useT();
  const { map, season } = useSeason();
  const [view, setView] = useQuery('as', 'club');
  const [pick, setClub] = useQuery('club', 'man-utd');
  const [vals, setVals] = useQuery('values', '');
  const seen = useSeen<HTMLDivElement>();
  const ranks = useMemo(() => rankAll(rows), [rows]);
  const nm = (s: string) => clubName(map[s], lang, true) || s;
  if (!rows.length) return <div className="dx-wrap dx-stack"><Missing>{t('No results yet this season.', 'ฤดูกาลนี้ยังไม่มีผล')}</Missing></div>;
  const me = rows.find((r) => r.slug === pick) ?? rows[0];
  const mine = ranks.get(me.slug)!;
  const at = (c: Cell) => (c.rank == null ? DASH : `${place(c.rank, lang)}${c.tie ? '=' : ''}`);
  const scored = METRICS.filter((m) => m.g !== 'all' && mine[m.k].rank != null);
  const best = [...scored].sort((a, b) => mine[a.k].rank! - mine[b.k].rank!).slice(0, 2);
  const worst = [...scored].sort((a, b) => mine[b.k].rank! - mine[a.k].rank!).slice(0, 2).filter((m) => mine[m.k].rank! > rows.length / 2);
  const say = (l: Metric[]) => l.map((m) => `${t(m.en, m.th)} (${at(mine[m.k])})`).join(', ');
  const n = rows.length;
  const cols: Col<QuadrantClub>[] = METRICS.map((m) => ({
    k: m.k, h: t(...m.h), full: t(m.en, m.th), low: true, heat: true, v: (r) => ranks.get(r.slug)![m.k].rank,
    f: (r) => { const c = ranks.get(r.slug)![m.k]; return <span title={c.v == null ? undefined : m.show(c.v)}>{c.rank == null ? DASH : vals ? m.show(c.v!) : `${c.rank}${c.tie ? '=' : ''}`}</span>; },
  }));
  const gaps = [rows.every((r) => r.shTot == null) && t('Shot totals are missing for this season.', 'ฤดูกาลนี้ไม่มีจำนวนการยิง'), rows.every((r) => r.xg == null) && t('xG starts in 2014/15.', 'xG เริ่มปี 2014/15')].filter(Boolean).join(' ');
  return (
    <div className="dx-wrap dx-stack">
      <section>
        <div className="dx-ctrls dx-ctrls-tight">
          <Tabs label={t('Show', 'แสดง')} value={view === 'all' ? 'all' : 'club'} onChange={setView} options={[{ v: 'club', label: t('One club', 'ทีละสโมสร') }, { v: 'all', label: t('Whole league', 'ทั้งลีก') }]} />
          {view !== 'all' && <Select hideLabel label={t('Club', 'สโมสร')} value={me.slug} onChange={setClub} options={rows.map((r) => ({ v: r.slug, label: nm(r.slug) })).sort((a, b) => a.label.localeCompare(b.label))} />}
          {view === 'all' && <Check checked={!!vals} onChange={(v) => setVals(v ? '1' : '')}>{t('Show the values', 'แสดงค่าจริง')}</Check>}
        </div>
        {view === 'all' ? (
          <Figure level={2} title={t('Every club, every ranking', 'ทุกสโมสร ทุกอันดับ')} file={`rankings-${season}`} lede={t('1 is the best in the league. Green is near the top, red near the bottom. Press a column to sort, or a club to see it on its own.', '1 คือดีที่สุดในลีก เขียวคือกลุ่มบน แดงคือกลุ่มท้าย กดหัวคอลัมน์เพื่อเรียง หรือกดสโมสรเพื่อดูทีละทีม')}>
            <DataTable rows={rows} cols={cols} id={(r) => r.slug} head={t('Club', 'สโมสร')} initial={{ k: 'pts', dir: -1 }} name={(r) => <button type="button" className="dx-dt-x" onClick={() => { setClub(r.slug); setView('club'); }}><ClubLabel club={map[r.slug]} size={22} /></button>} />
          </Figure>
        ) : (
          <Figure level={2} title={t(`Where ${nm(me.slug)} rank`, `${nm(me.slug)} อยู่อันดับไหน`)} file={`rank-${me.slug}-${season}`}
            lede={<>{best.length > 0 && t(`Best: ${say(best)}. `, `จุดแข็ง: ${say(best)} `)}{worst.length > 0 && t(`Weakest: ${say(worst)}.`, `จุดอ่อน: ${say(worst)}`)}</>}>
            <div ref={seen} className="dx-ladder" style={clubVars(map[me.slug]?.color ?? '#777777')}>
              {GROUPS.map(([g, en, th]) => (
                <section key={g}>
                  <h3>{t(en, th)}</h3>
                  <ul>
                    {METRICS.filter((m) => m.g === g).map((m) => {
                      const c = mine[m.k];
                      return (
                        <li key={m.k}>
                          <span className="dx-strip-l">{t(m.en, m.th)}</span>
                          <span className="dx-ladder-t" aria-hidden style={{ '--n': n } as CSSProperties}>
                            {rows.map((_, i) => <i key={i} />)}
                            {c.rank != null && <span style={{ '--x': (c.rank - 0.5) / n } as CSSProperties}><Crest slug={me.slug} size={28} /></span>}
                          </span>
                          <b>{c.v == null ? DASH : m.show(c.v)}</b><small>{at(c)}</small>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
              <p className="dx-ladder-k" aria-hidden><span>{t('Best in the league', 'ดีที่สุดในลีก')}</span><span>{t('Bottom', 'ท้ายตาราง')}</span></p>
            </div>
          </Figure>
        )}
        <p className="dx-note">
          {t(`${seasonName(season)}, ${me.mp} matches. An equals sign means a shared place. xG figures are per match, over the ${me.xgMp} matches of ${nm(me.slug)} that have xG.`, `${seasonName(season)}, ${me.mp} นัด เครื่องหมายเท่ากับคืออันดับร่วม ค่า xG คิดต่อนัดจาก ${me.xgMp} นัดของ ${nm(me.slug)} ที่มี xG`)} {gaps}
        </p>
      </section>
    </div>
  );
}
