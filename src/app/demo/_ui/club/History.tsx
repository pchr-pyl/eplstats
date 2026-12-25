'use client';

import { useMemo, useState } from 'react';
import { rowsForGroup } from '@/lib/stats';
import type { SeasonRow } from '@/lib/types';
import { useT } from '../../_lib/client';
import { SeasonSelect, seasonName, useSeason } from '../../_lib/season';
import type { ClubFile } from '../../_lib/types';
import { BarChart, LineChart } from '../charts';
import { CompTabs, DASH, DataTable, Figure, Figures, Missing, SearchBox, auto, n2, pc, per, plus, useComp, type Col } from '../kit';
import { WithClub, compName, groupName } from './shared';
import { useQuery } from '../../_lib/client';
import type { ViewProps } from './views';

export function History({ slug }: ViewProps) {
  return <WithClub slug={slug}>{(file) => <Body slug={slug} file={file} />}</WithClub>;
}

function Body({ slug, file }: { slug: string; file: ClubFile }) {
  const { lang, t } = useT();
  const { setSeason } = useSeason();
  const [, setView] = useQuery('view', 'season');
  const [group, setGroup] = useComp();
  const [span, setSpan] = useState<[string, string] | null>(null);
  const [q, setQ] = useState('');
  const own = useMemo(() => rowsForGroup(file.rows, group), [file, group]);
  // league xG and finishing place stand beside every competition choice
  const league = useMemo(() => new Map(rowsForGroup(file.rows, 'premier-league').map((r) => [r.season, r])), [file]);
  const names = own.map((r) => r.season);
  const from = span && names.includes(span[0]) ? span[0] : names[0], to = span && names.includes(span[1]) ? span[1] : names[names.length - 1];
  const rows = own.filter((r) => r.season >= from && r.season <= to);
  const xg = (r: SeasonRow) => (group === 'all' ? league.get(r.season) ?? null : r);
  const open = (s: string) => { setSeason(s); setView('season', true); window.scrollTo({ top: 0 }); };
  const place = (r: SeasonRow) => { const m = /^(\d+)/.exec(league.get(r.season)?.rank ?? ''); return m ? +m[1] : null; };
  const own2 = 'var(--cl)', warm = 'var(--el-zone)';
  const x = rows.map((r) => seasonName(r.season));
  const pick = (i: number) => open(rows[i].season);
  const done = rows.filter((r) => r.mp);
  const by = (f: (r: SeasonRow) => number | null, low = false) => [...done].filter((r) => f(r) != null && r.mp! >= 5).sort((a, b) => (low ? f(a)! - f(b)! : f(b)! - f(a)!))[0];
  const top = by((r) => per(r.pts, r.mp)), bad = by((r) => per(r.pts, r.mp), true), atk = by((r) => per(r.gf, r.mp)), def = by((r) => per(r.ga, r.mp), true);
  const best = done.map(place).filter((p): p is number => p != null);
  const sum = (k: 'mp' | 'w' | 'd' | 'l' | 'gf' | 'ga' | 'pts') => done.reduce((a, r) => a + (r[k] ?? 0), 0);
  const cols: Col<SeasonRow>[] = [
    { k: 'pl', h: t('Place', 'อันดับ'), full: t('League position', 'อันดับในลีก'), v: place, low: true, best: true },
    { k: 'mp', h: t('Played', 'แข่ง'), v: (r) => r.mp }, { k: 'w', h: t('Won', 'ชนะ'), v: (r) => r.w }, { k: 'd', h: t('Drew', 'เสมอ'), v: (r) => r.d }, { k: 'l', h: t('Lost', 'แพ้'), v: (r) => r.l, low: true },
    { k: 'gf', h: t('Goals', 'ยิง'), v: (r) => r.gf }, { k: 'ga', h: t('Conceded', 'เสีย'), v: (r) => r.ga, low: true }, { k: 'gd', h: '+/−', full: t('Goal difference', 'ผลต่างประตู'), v: (r) => r.gd, sign: true, best: true },
    { k: 'pts', h: t('Points', 'แต้ม'), v: (r) => r.pts }, { k: 'ppg', h: t('A match', 'ต่อนัด'), full: t('Points a match', 'แต้มต่อนัด'), v: (r) => per(r.pts, r.mp), dec: 2, best: true },
    { k: 'xg', h: 'xG', v: (r) => xg(r)?.xg, dec: 2 }, { k: 'xga', h: 'xGA', v: (r) => xg(r)?.xga, dec: 2, low: true }, { k: 'xgd', h: t('xG difference', 'ผลต่าง xG'), v: (r) => xg(r)?.xgd, dec: 2, sign: true },
    { k: 'win', h: t('Won %', 'ชนะ %'), v: (r) => per((r.w ?? 0) * 100, r.mp), dec: 2, suf: '%' }, { k: 'cs', h: t('Clean sheets', 'คลีนชีต'), v: (r) => r.cs }, { k: 'csp', h: t('Clean sheet %', 'คลีนชีต %'), v: (r) => (r.cs == null ? null : per(r.cs * 100, r.mp)), dec: 2, suf: '%' },
    { k: 'top', h: t('Top scorer', 'ดาวซัลโว'), left: true, v: (r) => r.topScorer ?? (group === 'all' ? league.get(r.season)?.topScorer : null) }, { k: 'gk', h: t('Goalkeeper', 'ผู้รักษาประตู'), left: true, v: (r) => r.goalkeeper ?? (group === 'all' ? league.get(r.season)?.goalkeeper : null) },
    { k: 'n', h: t('Notes', 'หมายเหตุ'), left: true, v: (r) => (r.notes ?? (group === 'all' ? league.get(r.season)?.notes : null))?.replace(/^→\s*/, '') },
  ];
  const shown = rows.filter((r) => { const s = q.trim().toLowerCase(); return !s || [r.season, seasonName(r.season), ...cols.filter((c) => c.left).map((c) => String(c.v(r) ?? ''))].some((v) => v.toLowerCase().includes(s)); });
  const range = <div className="dx-ctrls">
    <CompTabs value={group} onChange={setGroup} has={(g) => rowsForGroup(file.rows, g).length > 0} />
    {names.length > 1 && <>
      <label className="dx-field-l"><span>{t('From', 'ตั้งแต่')}</span><SeasonSelect value={from} onChange={(s) => setSpan([s, s > to ? s : to])} options={names} label={t('First season', 'ฤดูกาลแรก')} /></label>
      <label className="dx-field-l"><span>{t('To', 'ถึง')}</span><SeasonSelect value={to} onChange={(s) => setSpan([s < from ? s : from, s])} options={names} label={t('Last season', 'ฤดูกาลสุดท้าย')} /></label>
      {(from !== names[0] || to !== names[names.length - 1]) && <button type="button" className="dx-btn" onClick={() => setSpan(null)}>{t('All seasons', 'ทุกฤดูกาล')}</button>}
    </>}
  </div>;
  if (!own.length) return <div className="dx-wrap dx-stack"><section><h2>{t('All seasons', 'ทุกฤดูกาล')}</h2>{range}<Missing>{t(`This club has no ${groupName(group, t)} matches on record.`, `ไม่มีข้อมูล${groupName(group, t)}ของสโมสรนี้`)}</Missing></section></div>;
  const say = (r: SeasonRow | undefined, v: string) => (r ? { v, sub: seasonName(r.season) } : { v: DASH });
  return (
    <div className="dx-wrap dx-stack">
      <section>
        <h2>{t(`${rows.length} seasons, ${groupName(group, t)}`, `${rows.length} ฤดูกาล ${groupName(group, t)}`)}</h2>
        {range}
        <Figures items={[
          { l: t('Played', 'แข่ง'), v: auto(sum('mp')), sub: `${sum('w')}–${sum('d')}–${sum('l')}` },
          { l: t('Goals', 'ประตูได้เสีย'), v: `${auto(sum('gf'))}:${auto(sum('ga'))}`, sub: plus(sum('gf') - sum('ga'), 0) },
          { l: t('Best season', 'ฤดูกาลที่ดีที่สุด'), ...say(top, `${n2(per(top?.pts, top?.mp))}`) }, { l: t('Worst season', 'ฤดูกาลที่แย่ที่สุด'), ...say(bad, `${n2(per(bad?.pts, bad?.mp))}`) },
          { l: t('Most goals a match', 'ยิงต่อนัดมากสุด'), ...say(atk, n2(per(atk?.gf, atk?.mp))) }, { l: t('Fewest conceded a match', 'เสียต่อนัดน้อยสุด'), ...say(def, n2(per(def?.ga, def?.mp))) },
          best.length ? { l: t('Highest league finish', 'อันดับลีกสูงสุด'), v: Math.min(...best), sub: t(`${best.filter((p) => p === Math.min(...best)).length} times`, `${best.filter((p) => p === Math.min(...best)).length} ครั้ง`) } : null,
        ]} />
        <p className="dx-note">{t('Best and worst season are by points a match.', 'ฤดูกาลที่ดีและแย่ที่สุดวัดจากแต้มต่อนัด')} {t('xG is league only, divided by the matches that have it.', 'xG มีเฉพาะลีก หารด้วยนัดที่มีข้อมูล')}</p>
      </section>
      <section>
        <h2>{t('How it has changed', 'เปลี่ยนไปอย่างไร')}</h2>
        <p className="dx-lede">{t('Choose a season in any chart to open it.', 'กดฤดูกาลในกราฟเพื่อเปิดดู')}</p>
        <div className="dx-grid2" style={{ marginTop: 26 }}>
          {rows.some((r) => place(r) != null) && (
            <Figure labels title={t('League position', 'อันดับในลีก')} file={`${slug}-position`}>
              {(l) => <LineChart x={x} labels={l} invert min={1} max={22} onPick={pick} dec={0} name={t('League position by season', 'อันดับในลีกรายฤดูกาล')} series={[{ k: 'p', name: t('Position', 'อันดับ'), color: own2, v: rows.map(place) }]} />}
            </Figure>
          )}
          <Figure labels title={t('Points a match', 'แต้มต่อนัด')} file={`${slug}-ppg`}>
            {(l) => <LineChart x={x} labels={l} onPick={pick} dec={2} name={t('Points a match by season', 'แต้มต่อนัดรายฤดูกาล')} series={[{ k: 'p', name: t('Points a match', 'แต้มต่อนัด'), color: own2, v: rows.map((r) => per(r.pts, r.mp)) }]} />}
          </Figure>
          <Figure labels title={t('Goals a match, with xG', 'ประตูต่อนัด เทียบ xG')} file={`${slug}-gf`}>
            {(l) => <BarChart x={x} labels={l} h={300} onPick={pick} dec={2} name={t('Goals a match by season', 'ประตูต่อนัดรายฤดูกาล')} series={[{ k: 'g', name: t('Goals', 'ประตู'), color: own2, v: rows.map((r) => per(r.gf, r.mp)) }]} line={rows.some((r) => xg(r)?.xg != null) ? { k: 'x', name: t('xG, league', 'xG เฉพาะลีก'), color: warm, v: rows.map((r) => per(xg(r)?.xg, file.xgIn[r.season]?.n)) } : undefined} />}
          </Figure>
          <Figure labels title={t('Conceded a match, with xGA', 'เสียประตูต่อนัด เทียบ xGA')} file={`${slug}-ga`}>
            {(l) => <BarChart x={x} labels={l} h={300} onPick={pick} dec={2} name={t('Goals conceded a match by season', 'เสียประตูต่อนัดรายฤดูกาล')} series={[{ k: 'g', name: t('Conceded', 'เสียประตู'), color: 'var(--ink-2)', v: rows.map((r) => per(r.ga, r.mp)) }]} line={rows.some((r) => xg(r)?.xga != null) ? { k: 'x', name: t('xGA, league', 'xGA เฉพาะลีก'), color: warm, v: rows.map((r) => per(xg(r)?.xga, file.xgIn[r.season]?.n)) } : undefined} />}
          </Figure>
          <Figure labels title={t('Matches won and clean sheets', 'อัตราชนะและคลีนชีต')} file={`${slug}-rates`}>
            {(l) => <LineChart x={x} labels={l} onPick={pick} zero name={t('Win rate and clean sheet rate by season', 'อัตราชนะและคลีนชีตรายฤดูกาล')} show={(v) => pc(v)} series={[{ k: 'w', name: t('Won %', 'ชนะ %'), color: own2, v: rows.map((r) => per((r.w ?? 0) * 100, r.mp)) }, { k: 'c', name: t('Clean sheet %', 'คลีนชีต %'), color: warm, v: rows.map((r) => (r.cs == null ? null : per(r.cs * 100, r.mp))) }]} />}
          </Figure>
        </div>
      </section>
      <Figure level={2} title={t('Season table', 'ตารางทุกฤดูกาล')} file={`${slug}-seasons`} lede={t('Open a row for the split by competition.', 'กดที่แถวเพื่อดูแยกรายการ')} side={<SearchBox value={q} onChange={setQ} label={t('Find a season, player or note', 'ค้นหาฤดูกาล นักเตะ หรือหมายเหตุ')} />}>
        <DataTable rows={shown} newest cols={cols.filter((c) => rows.some((r) => c.v(r) != null))} id={(r) => r.season} head={t('Season', 'ฤดูกาล')} name={(r) => seasonName(r.season)} limit={16}
          expand={(r) => (
            <>
              <button type="button" className="dx-btn" onClick={() => open(r.season)}>{t(`Open ${seasonName(r.season)}`, `เปิดฤดูกาล ${seasonName(r.season)}`)}</button>
              <DataTable rows={file.rows.filter((c) => c.season === r.season && c.competition !== 'All Competitions')} id={(c) => c.competition} head={t('Competition', 'รายการ')} name={(c) => compName(c.competition, lang)}
                cols={[{ k: 'rk', h: t('Finish', 'จบที่'), v: (c) => c.rank?.replace(/\*/g, '') }, ...cols.slice(1, 10), { k: 'cs', h: t('Clean sheets', 'คลีนชีต'), v: (c) => c.cs }, { k: 'att', h: t('Average crowd', 'ผู้ชมเฉลี่ย'), v: (c) => c.attendance, f: (c) => (c.attendance ? Math.round(c.attendance).toLocaleString('en-GB') : DASH) }]} />
            </>
          )} />
      </Figure>
    </div>
  );
}
