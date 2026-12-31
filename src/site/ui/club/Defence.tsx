'use client';

import { useMemo, useState } from 'react';
import { mergedGkRows, rowsForGroup, teamStatsForGroup } from '@/lib/stats';
import type { CompGroup, GkSeasonRow } from '@/lib/types';
import { useT } from '../../lib/client';
import { playerKey } from '../../lib/key';
import { seasonName, useSeason } from '../../lib/season';
import type { ClubFile } from '../../lib/types';
import { PlayerLink, Tabs } from '../bits';
import { BarChart, LineChart } from '../charts';
import { CompTabs, DataTable, Figure, Figures, HBars, Missing, Pills, RateTabs, auto, n2, pc, per, plus, useComp, useRate, type Col, type Fact } from '../kit';
import { StatLog } from './Games';
import { Pace } from './Pace';
import { WithClub, WithGames, groupName, inSeason } from './shared';
import { section, type ViewProps } from './Section';

function read(file: ClubFile, group: CompGroup) {
  const own = new Map(rowsForGroup(file.rows, group).map((r) => [r.season, r]));
  const league = new Map(file.rows.filter((r) => r.competition === 'Premier League').map((r) => [r.season, r]));
  return teamStatsForGroup(file.team, group).map((r) => {
    const x = group === 'all' ? league.get(r.season) : own.get(r.season);
    const c = file.xgIn[r.season];
    const s = r.shAN / r.mp >= 0.5, k = r.kN / r.mp >= 0.5;
    return {
      season: r.season, mp: r.mp, ga: r.ga, gpm: per(r.ga, r.mp), xga: x?.xga ?? null, xpm: per(x?.xga, c?.n), xgN: c?.n ?? 0, xgAll: x?.mp ?? 0, xgProvider: c?.provider, diff: x?.xga != null && c ? x.xga - c.ga : null,
      shA: s ? r.shA : null, spm: s ? per(r.shA, r.shAN) : null, sota: k ? r.sota : null, tpm: k ? per(r.sota, r.kN) : null, saves: k ? r.saves : null, vpm: k ? per(r.saves, r.kN) : null,
      svp: k && r.saves != null && r.sota ? (r.saves / r.sota) * 100 : null, cs: r.cs, csp: r.cs != null && r.kN ? (r.cs / r.kN) * 100 : null, kN: r.kN,
    };
  });
}
type R = ReturnType<typeof read>[number];

function Defence({ slug, there }: ViewProps) {
  return <WithClub slug={slug}>{(file) => <Body file={file} slug={slug} there={there} />}</WithClub>;
}

function Body({ file, slug, there }: { file: ClubFile; slug: string; there: boolean }) {
  const { t } = useT();
  const { season, setSeason } = useSeason();
  const [group, setGroup] = useComp();
  const [rate, setRate] = useRate();
  const data = useMemo(() => read(file, group), [file, group]);
  const i = data.findIndex((r) => r.season === season);
  const r = data[i] ?? data[data.length - 1];
  const prev = data[data.indexOf(r) - 1];
  const best = data.filter((x) => x.gpm != null && x.mp >= 5).sort((a, b) => a.gpm! - b.gpm!)[0];
  const step = (f: (x: R) => number | null, low = false): Pick<Fact, 'sub' | 'tone'> => {
    const a = r ? f(r) : null, b = prev ? f(prev) : null;
    if (a == null || b == null) return {};
    const d = a - b;
    return { sub: t(`${plus(d)} on ${seasonName(prev.season)}`, `${plus(d)} จาก ${seasonName(prev.season)}`), tone: Math.abs(d) < 0.005 ? undefined : (low ? d < 0 : d > 0) ? 'up' : 'down' };
  };
  const psx = file.psxg.filter((p) => p.psxgPlusMinus != null);
  const lastPsx = psx.find((p) => p.season === r?.season) ?? psx[psx.length - 1];
  const x = data.map((d) => seasonName(d.season));
  const own = 'var(--cl)', grey = 'var(--ink-2)', warm = 'var(--el-zone)';
  const cols: Col<R>[] = [
    { k: 'mp', h: t('Played', 'แข่ง'), v: (d) => d.mp }, { k: 'ga', h: t('Conceded', 'เสีย'), v: (d) => d.ga, low: true, best: true }, { k: 'gpm', h: t('A match', 'ต่อนัด'), full: t('Conceded a match', 'เสียต่อนัด'), v: (d) => d.gpm, dec: 2, low: true, best: true },
    { k: 'xga', h: 'xGA', v: (d) => d.xga, dec: 2, low: true }, { k: 'diff', h: t('xGA − conceded', 'xGA − ประตูเสีย'), v: (d) => d.diff, dec: 2, sign: true, best: true },
    { k: 'shA', h: t('Shots faced', 'โดนยิง'), v: (d) => d.shA, low: true }, { k: 'sota', h: t('On target faced', 'โดนตรงกรอบ'), v: (d) => d.sota, low: true }, { k: 'saves', h: t('Saves', 'เซฟ'), v: (d) => d.saves },
    { k: 'svp', h: t('Save %', 'เซฟ %'), v: (d) => d.svp, dec: 2, suf: '%', best: true }, { k: 'cs', h: t('Clean sheets', 'คลีนชีต'), v: (d) => d.cs, best: true }, { k: 'csp', h: t('Clean sheet %', 'คลีนชีต %'), v: (d) => d.csp, dec: 2, suf: '%', best: true },
  ];
  return (
    <div className="dx-wrap dx-stack">
      <section>
        <div className="dx-sechead">
          <h2>{r ? t(`Defence, ${seasonName(r.season)}`, `เกมรับ ${seasonName(r.season)}`) : t('Defence', 'เกมรับ')}</h2>
          <div className="dx-ctrls dx-ctrls-tight"><CompTabs value={group} onChange={setGroup} has={(g) => teamStatsForGroup(file.team, g).length > 0} /><RateTabs per={rate} onChange={setRate} /></div>
        </div>
        {!r ? <Missing>{t('No figures for this competition.', 'ไม่มีข้อมูลในรายการนี้')}</Missing> : (
          <>
            {i < 0 && <p className="dx-note">{t(`No matches in this competition in ${seasonName(season)}; showing the most recent season with some.`, `${seasonName(season)} ไม่มีนัดในรายการนี้ จึงแสดงฤดูกาลล่าสุดที่มี`)}</p>}
            <Figures items={[
              rate ? { l: t('Conceded a match', 'เสียประตูต่อนัด'), v: n2(r.gpm), ...step((d) => d.gpm, true) } : { l: t('Goals conceded', 'เสียประตู'), v: auto(r.ga), sub: t(`${r.mp} matches`, `${r.mp} นัด`) },
              rate ? { l: t('xGA a match, league', 'xGA ต่อนัด เฉพาะลีก'), v: n2(r.xpm), sub: t(`${r.xgProvider ?? 'Understat'} xG`, `xG จาก ${r.xgProvider ?? 'Understat'}`) } : { l: t('xGA, league', 'xGA เฉพาะลีก'), v: n2(r.xga), sub: r.xga == null ? t('From 2014/15', 'ตั้งแต่ 2014/15') : t(`${r.xgProvider ?? 'Understat'} xG; ${n2(r.xpm)} a match, ${r.xgN} of ${r.xgAll} matches`, `xG จาก ${r.xgProvider ?? 'Understat'}; ${n2(r.xpm)} ต่อนัด, ${r.xgN}/${r.xgAll} นัด`) },
              { l: t('xGA minus conceded', 'xGA ลบประตูที่เสีย'), v: plus(r.diff), sub: r.diff == null ? t('League only, from 2014/15', 'เฉพาะลีก ตั้งแต่ 2014/15') : r.diff > 0 ? t('Conceding fewer than the chances suggest', 'เสียน้อยกว่าที่โอกาสควรให้') : r.diff < 0 ? t('Conceding more than the chances suggest', 'เสียมากกว่าที่โอกาสควรให้') : undefined, tone: !r.diff ? undefined : r.diff > 0 ? 'up' : 'down' },
              { l: t('Clean sheets', 'คลีนชีต'), v: rate ? pc(r.csp) : auto(r.cs), sub: rate ? step((d) => d.csp).sub : pc(r.csp), tone: rate ? step((d) => d.csp).tone : undefined },
              { l: t('Save %', 'เซฟ %'), v: pc(r.svp), ...(r.svp == null ? { sub: t('Not recorded', 'ไม่มีข้อมูล') } : step((d) => d.svp)) },
              lastPsx ? { l: t('Goals prevented', 'ประตูที่ป้องกันได้'), v: plus(lastPsx.psxgPlusMinus), sub: t(`League, ${seasonName(lastPsx.season)}`, `เฉพาะลีก ${seasonName(lastPsx.season)}`), tone: lastPsx.psxgPlusMinus! > 0 ? 'up' : 'down' }
                : { l: rate ? t('Shots faced a match', 'โดนยิงต่อนัด') : t('Shots faced', 'โดนยิง'), v: rate ? n2(r.spm) : auto(r.shA), sub: r.shA == null ? t('Not recorded', 'ไม่มีข้อมูล') : undefined },
            ]} />
          </>
        )}
      </section>
      {data.length > 1 && (
        <section>
          <h2>{t('Season by season', 'รายฤดูกาล')}</h2>
          <p className="dx-lede">{t('Choose a season in a chart to switch the page to it.', 'กดฤดูกาลในกราฟเพื่อเปลี่ยนทั้งหน้าไปฤดูกาลนั้น')}</p>
          <div className="dx-grid2" style={{ marginTop: 26 }}>
            <Figure labels title={rate ? t('Conceded and xGA a match', 'เสียประตูและ xGA ต่อนัด') : t('Conceded and xGA', 'เสียประตูและ xGA')} file={`${slug}-conceded`}>
              {(l) => <BarChart x={x} labels={l} h={300} onPick={(k) => setSeason(data[k].season)} dec={rate ? 2 : undefined} name={t('Goals conceded and xGA by season', 'ประตูเสียและ xGA รายฤดูกาล')}
                series={[{ k: 'g', name: t('Conceded', 'เสียประตู'), color: own, v: data.map((d) => (rate ? d.gpm : d.ga)) }]} line={data.some((d) => d.xga != null) ? { k: 'x', name: t('xGA, league', 'xGA เฉพาะลีก'), color: warm, v: data.map((d) => (rate ? d.xpm : d.xga)) } : undefined} />}
            </Figure>
            <Figure labels title={rate ? t('Shots on target faced and saved a match', 'โดนยิงตรงกรอบและเซฟต่อนัด') : t('Shots on target faced and saved', 'โดนยิงตรงกรอบและเซฟ')} file={`${slug}-saves`}>
              {(l) => (data.some((d) => d.sota != null) ? <BarChart x={x} labels={l} h={300} onPick={(k) => setSeason(data[k].season)} dec={rate ? 2 : undefined} name={t('Shots on target faced and saves by season', 'โดนยิงตรงกรอบและเซฟรายฤดูกาล')}
                series={[{ k: 's', name: t('On target faced', 'โดนยิงตรงกรอบ'), color: grey, v: data.map((d) => (rate ? d.tpm : d.sota)), faint: true }, { k: 'v', name: t('Saved', 'เซฟ'), color: own, v: data.map((d) => (rate ? d.vpm : d.saves)) }]} /> : <Missing>{t('Not recorded in these seasons.', 'ไม่มีข้อมูลในช่วงนี้')}</Missing>)}
            </Figure>
            <Figure labels title={t('Save rate and clean sheets', 'อัตราเซฟและคลีนชีต')} file={`${slug}-save-rate`}>
              {(l) => <LineChart x={x} labels={l} h={260} onPick={(k) => setSeason(data[k].season)} name={t('Save rate and clean sheet rate by season', 'อัตราเซฟและคลีนชีตรายฤดูกาล')} show={(v) => pc(v)} series={[{ k: 's', name: t('Save %', 'เซฟ %'), color: own, v: data.map((d) => d.svp) }, { k: 'c', name: t('Clean sheet %', 'คลีนชีต %'), color: warm, v: data.map((d) => d.csp) }].filter((s) => s.v.some((v) => v != null))} />}
            </Figure>
            <Figure labels={!!psx.length} title={t('Goals prevented by goalkeepers', 'ประตูที่ผู้รักษาประตูป้องกันได้')} file={`${slug}-psxg`}>
              {(l) => (psx.length ? (
                <>
                  <BarChart x={psx.map((p) => seasonName(p.season))} labels={l} h={260} name={t('Post-shot xG minus goals conceded', 'PSxG ลบประตูที่เสีย')} show={(v) => plus(v)} series={[{ k: 'p', name: 'PSxG +/−', color: own, v: psx.map((p) => p.psxgPlusMinus) }]} xFull={(k) => `${seasonName(psx[k].season)}, PSxG ${n2(psx[k].psxg)}, ${t('conceded', 'เสีย')} ${psx[k].ga ?? '—'}`} />
                  <p className="dx-note">{t('Post-shot xG minus goals conceded, own goals removed. League only. fbref no longer publishes it, so this comes from an older record.', 'PSxG ลบประตูที่เสีย ไม่นับทำเข้าประตูตัวเอง เฉพาะลีก fbref เลิกเผยแพร่แล้ว จึงใช้ข้อมูลที่บันทึกไว้เดิม')}</p>
                </>
              ) : <Missing>{t('Post-shot xG was never saved for this club, and fbref no longer publishes it.', 'ไม่มีข้อมูล PSxG ของสโมสรนี้ และ fbref เลิกเผยแพร่แล้ว')}</Missing>)}
            </Figure>
          </div>
        </section>
      )}
      <Keepers file={file} slug={slug} group={group} />
      <WithGames slug={slug}>{(games) => <Pace side="defense" slug={slug} games={games} />}</WithGames>
      {data.length > 0 && (
        <Figure level={2} title={t('Every season, defence', 'ทุกฤดูกาล เกมรับ')} file={`${slug}-defence-seasons`} lede={best ? t(`Tightest: ${n2(best.gpm)} conceded a match in ${seasonName(best.season)}.`, `เสียน้อยที่สุด ${n2(best.gpm)} ประตูต่อนัด ใน ${seasonName(best.season)}`) : undefined}>
          <DataTable rows={data} cols={cols} id={(d) => d.season} head={t('Season', 'ฤดูกาล')} name={(d) => seasonName(d.season)} limit={14} newest rowAttr={(d) => ({ 'data-me': d.season === r?.season ? '' : undefined })} />
        </Figure>
      )}
      {there && <WithGames slug={slug}>{(games) => <section><h2>{t(`Goalkeeping log, ${seasonName(season)}`, `บันทึกผู้รักษาประตู ${seasonName(season)}`)}</h2><StatLog kind="keeper" slug={slug} group={group} games={inSeason(games, season, group)} /></section>}</WithGames>}
    </div>
  );
}

/** Career figures at the club for everyone who kept goal. */
function Keepers({ file, slug, group }: { file: ClubFile; slug: string; group: CompGroup }) {
  const { t } = useT();
  const { season, latest } = useSeason();
  const [scope, setScope] = useState<'all' | 'now'>('all');
  const [m, setM] = useState<'svp' | 'saves' | 'ga' | 'cs'>('svp');
  const own = useMemo(() => (group === 'all' ? file.gk : mergedGkRows(file.gkComp, group)), [file, group]);
  const back = group !== 'all' && !own.length;
  const all = back ? file.gk : own;
  const use = scope === 'now' ? all.filter((r) => r.season === season) : all;
  const psx = useMemo(() => {
    const by = new Map<string, number>();
    for (const p of file.psxgGk) if (p.psxgPlusMinus != null) by.set(p.player, (by.get(p.player) ?? 0) + p.psxgPlusMinus);
    return by;
  }, [file]);
  const people = useMemo(() => {
    const g = new Map<string, GkSeasonRow[]>();
    for (const r of use) g.set(r.player, [...(g.get(r.player) ?? []), r]);
    const s = (l: GkSeasonRow[], k: 'mp' | 'ga' | 'sota' | 'saves' | 'cs') => (l.some((r) => r[k] != null) ? l.reduce((a, r) => a + (r[k] ?? 0), 0) : null);
    return [...g].map(([player, l]) => {
      const sota = s(l, 'sota'), saves = s(l, 'saves'), mp = s(l, 'mp') ?? 0, ga = s(l, 'ga'), cs = s(l, 'cs');
      return { player, last: l.map((r) => r.season).sort().at(-1)!, n: l.length, mp, sota, saves, ga, cs, svp: sota && saves != null ? (saves / sota) * 100 : null, gpm: per(ga, mp), csp: mp && cs != null ? (cs / mp) * 100 : null, psx: scope === 'all' ? psx.get(player) ?? null : null };
    }).sort((a, b) => b.mp - a.mp);
  }, [use, psx, scope]);
  if (!all.length) return null;
  type P = (typeof people)[number];
  const link = (p: P) => <PlayerLink club={slug} k={playerKey(p.player)} season={p.last === latest ? undefined : p.last}>{p.player}</PlayerLink>;
  const val = (p: P) => (m === 'svp' ? p.svp : m === 'saves' ? per(p.saves, p.mp) : m === 'ga' ? p.gpm : p.csp);
  const bars = people.filter((p) => val(p) != null && (scope === 'now' || p.mp >= 5)).sort((a, b) => (m === 'ga' ? val(a)! - val(b)! : val(b)! - val(a)!)).slice(0, 12);
  const cols: Col<P>[] = [
    ...(scope === 'all' ? [{ k: 'n', h: t('Seasons', 'ฤดูกาล'), v: (p: P) => p.n }] : []),
    { k: 'mp', h: t('Matches', 'นัด'), v: (p) => p.mp }, { k: 'ga', h: t('Conceded', 'เสีย'), v: (p) => p.ga, low: true }, { k: 'gpm', h: t('A match', 'ต่อนัด'), full: t('Conceded a match', 'เสียต่อนัด'), v: (p) => p.gpm, dec: 2, low: true },
    { k: 'sota', h: t('On target faced', 'โดนตรงกรอบ'), v: (p) => p.sota }, { k: 'saves', h: t('Saves', 'เซฟ'), v: (p) => p.saves }, { k: 'svp', h: t('Save %', 'เซฟ %'), v: (p) => p.svp, dec: 2, suf: '%' },
    { k: 'cs', h: t('Clean sheets', 'คลีนชีต'), v: (p) => p.cs }, { k: 'csp', h: t('Clean sheet %', 'คลีนชีต %'), v: (p) => p.csp, dec: 2, suf: '%' },
    ...(people.some((p) => p.psx != null) ? [{ k: 'psx', h: t('Goals prevented', 'ป้องกันได้'), v: (p: P) => p.psx, dec: 2, sign: true }] : []),
  ];
  const seasons: Col<GkSeasonRow>[] = [
    { k: 'mp', h: t('Matches', 'นัด'), v: (r) => r.mp }, { k: 'ga', h: t('Conceded', 'เสีย'), v: (r) => r.ga, low: true }, { k: 'sota', h: t('On target faced', 'โดนตรงกรอบ'), v: (r) => r.sota }, { k: 'saves', h: t('Saves', 'เซฟ'), v: (r) => r.saves },
    { k: 'svp', h: t('Save %', 'เซฟ %'), v: (r) => r.savePct, dec: 2, suf: '%' }, { k: 'cs', h: t('Clean sheets', 'คลีนชีต'), v: (r) => r.cs },
    { k: 'pk', h: t('Penalties saved', 'เซฟจุดโทษ'), v: (r) => r.pksv, f: (r) => (r.pkatt ? `${r.pksv ?? 0}/${r.pkatt}` : '—') },
  ];
  return (
    <section>
      <div className="dx-sechead">
        <h2>{t('Goalkeepers', 'ผู้รักษาประตู')}</h2>
        <Tabs label={t('Seasons', 'ช่วงฤดูกาล')} value={scope} onChange={setScope} options={[{ v: 'all', label: t('All seasons', 'ทุกฤดูกาล') }, { v: 'now', label: seasonName(season), off: !all.some((r) => r.season === season) }]} />
      </div>
      {back && <p className="dx-note">{t(`Goalkeeper figures are not split out for ${groupName(group, t)}; these cover all competitions.`, `ไม่มีข้อมูลผู้รักษาประตูแยกเฉพาะ${groupName(group, t)} จึงแสดงทุกรายการรวมกัน`)}</p>}
      <Figure title={t('Compared', 'เทียบกัน')} file={`${slug}-keepers`} side={<Pills label={t('Measure', 'ตัวชี้วัด')} value={m} onChange={setM} options={[{ v: 'svp', label: t('Save %', 'เซฟ %') }, { v: 'saves', label: t('Saves a match', 'เซฟต่อนัด') }, { v: 'ga', label: t('Conceded a match', 'เสียต่อนัด') }, { v: 'cs', label: t('Clean sheet %', 'คลีนชีต %') }]} />}
        lede={scope === 'all' ? t('At least five matches. Up to twelve shown.', 'อย่างน้อย 5 นัด แสดงไม่เกิน 12 คน') : undefined}>
        {bars.length ? <HBars wide items={bars.map((p) => ({ k: p.player, name: link(p), v: val(p), color: 'var(--cl)', sub: t(`${p.mp} matches`, `${p.mp} นัด`), show: m === 'svp' || m === 'cs' ? pc(val(p)) : n2(val(p)) }))} /> : <Missing>{t('Not recorded in these seasons.', 'ไม่มีข้อมูลในช่วงนี้')}</Missing>}
      </Figure>
      <DataTable
        rows={people} cols={cols} id={(p) => p.player} head={t('Goalkeeper', 'ผู้รักษาประตู')} name={(p) => p.player} limit={10}
        expand={(p) => <><p>{link(p)}</p><DataTable rows={use.filter((r) => r.player === p.player).sort((a, b) => b.season.localeCompare(a.season))} cols={seasons} id={(r) => r.season} head={t('Season', 'ฤดูกาล')} name={(r) => seasonName(r.season)} /></>}
      />
    </section>
  );
}

export const DefencePage = section('defence', Defence);
