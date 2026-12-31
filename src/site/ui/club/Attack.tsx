'use client';

import { useMemo } from 'react';
import { rowsForGroup, teamStatsForGroup } from '@/lib/stats';
import type { CompGroup } from '@/lib/types';
import { useT } from '../../lib/client';
import { seasonName, useSeason } from '../../lib/season';
import type { ClubFile } from '../../lib/types';
import { BarChart, LineChart } from '../charts';
import { CompTabs, DASH, DataTable, Figure, Figures, HBars, Missing, RateTabs, Split, auto, n2, pc, per, plus, useComp, useRate, type Col, type Fact } from '../kit';
import { StatLog } from './Games';
import { Pace } from './Pace';
import { WithClub, WithGames, inSeason } from './shared';
import { section, type ViewProps } from './Section';

function read(file: ClubFile, group: CompGroup) {
  const own = new Map(rowsForGroup(file.rows, group).map((r) => [r.season, r]));
  const league = new Map(file.rows.filter((r) => r.competition === 'Premier League').map((r) => [r.season, r]));
  return teamStatsForGroup(file.team, group).map((a) => {
    const x = group === 'all' ? league.get(a.season) : own.get(a.season);
    const c = file.xgIn[a.season];
    // shots are shown only when at least half of the matches have them
    const ok = a.shN / a.mp >= 0.5;
    const sh = ok ? a.sh : null, sot = ok ? a.sot : null;
    return {
      season: a.season, mp: a.mp, gls: a.gls, gpm: per(a.gls, a.mp), xg: x?.xg ?? null, xpm: per(x?.xg, c?.n), xgN: c?.n ?? 0, xgAll: x?.mp ?? 0, xgProvider: c?.provider, diff: x?.xg != null && c ? c.gf - x.xg : null,
      sh, spm: per(sh, a.shN), sot, tpm: per(sot, a.shN), acc: sot != null && sh ? (sot / sh) * 100 : null, conv: per(a.gls != null && sh ? a.gls : null, sh), shN: a.shN,
      pk: a.pk, pka: a.pkatt, top: (own.get(a.season) ?? x)?.topScorer ?? x?.topScorer ?? null,
    };
  });
}
type R = ReturnType<typeof read>[number];

function Attack({ slug, there }: ViewProps) {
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
  const has = (g: CompGroup) => teamStatsForGroup(file.team, g).length > 0;
  const best = data.filter((x) => x.gpm != null && x.mp >= 5).sort((a, b) => b.gpm! - a.gpm!)[0];
  const prev = data[data.indexOf(r) - 1];
  const step = (f: (x: R) => number | null, dec = 2): Pick<Fact, 'sub' | 'tone'> => {
    const a = r ? f(r) : null, b = prev ? f(prev) : null;
    if (a == null || b == null) return {};
    const d = a - b;
    return { sub: t(`${plus(d, dec)} on ${seasonName(prev.season)}`, `${plus(d, dec)} จาก ${seasonName(prev.season)}`), tone: Math.abs(d) < 0.005 ? undefined : d > 0 ? 'up' : 'down' };
  };
  const x = data.map((d) => seasonName(d.season));
  const own = 'var(--cl)', grey = 'var(--ink-2)';
  const cols: Col<R>[] = [
    { k: 'mp', h: t('Played', 'แข่ง'), v: (d) => d.mp }, { k: 'gls', h: t('Goals', 'ประตู'), v: (d) => d.gls, best: true }, { k: 'gpm', h: t('A match', 'ต่อนัด'), full: t('Goals a match', 'ประตูต่อนัด'), v: (d) => d.gpm, dec: 2, best: true },
    { k: 'xg', h: 'xG', v: (d) => d.xg, dec: 2 }, { k: 'diff', h: t('Goals − xG', 'ประตู − xG'), v: (d) => d.diff, dec: 2, sign: true, best: true },
    { k: 'sh', h: t('Shots', 'ยิง'), v: (d) => d.sh }, { k: 'sot', h: t('On target', 'ตรงกรอบ'), v: (d) => d.sot }, { k: 'acc', h: t('On target %', 'ตรงกรอบ %'), v: (d) => d.acc, dec: 2, suf: '%', best: true },
    { k: 'conv', h: t('Goals per shot', 'ประตูต่อการยิง'), v: (d) => d.conv, dec: 2, best: true }, { k: 'pk', h: t('Penalties scored', 'จุดโทษเข้า'), v: (d) => d.pk }, { k: 'pka', h: t('taken', 'ได้ยิง'), full: t('Penalties taken', 'จุดโทษที่ได้'), v: (d) => d.pka },
    { k: 'top', h: t('Top scorer', 'ดาวซัลโว'), left: true, v: (d) => d.top },
  ];
  return (
    <div className="dx-wrap dx-stack">
      <section>
        <div className="dx-sechead">
          <h2>{r ? t(`Attack, ${seasonName(r.season)}`, `เกมรุก ${seasonName(r.season)}`) : t('Attack', 'เกมรุก')}</h2>
          <div className="dx-ctrls dx-ctrls-tight"><CompTabs value={group} onChange={setGroup} has={has} /><RateTabs per={rate} onChange={setRate} /></div>
        </div>
        {!r ? <Missing>{t('No figures for this competition.', 'ไม่มีข้อมูลในรายการนี้')}</Missing> : (
          <>
            {i < 0 && <p className="dx-note">{t(`No matches in this competition in ${seasonName(season)}; showing the most recent season with some.`, `${seasonName(season)} ไม่มีนัดในรายการนี้ จึงแสดงฤดูกาลล่าสุดที่มี`)}</p>}
            <Figures items={[
              rate ? { l: t('Goals a match', 'ประตูต่อนัด'), v: n2(r.gpm), ...step((d) => d.gpm) } : { l: t('Goals', 'ประตู'), v: auto(r.gls), sub: t(`${r.mp} matches`, `${r.mp} นัด`) },
              rate ? { l: t('xG a match, league', 'xG ต่อนัด เฉพาะลีก'), v: n2(r.xpm), sub: t(`${r.xgProvider ?? 'Understat'} xG`, `xG จาก ${r.xgProvider ?? 'Understat'}`) } : { l: t('xG, league', 'xG เฉพาะลีก'), v: n2(r.xg), sub: r.xg == null ? t('From 2014/15', 'ตั้งแต่ 2014/15') : t(`${r.xgProvider ?? 'Understat'} xG; ${n2(r.xpm)} a match, ${r.xgN} of ${r.xgAll} matches`, `xG จาก ${r.xgProvider ?? 'Understat'}; ${n2(r.xpm)} ต่อนัด, ${r.xgN}/${r.xgAll} นัด`) },
              { l: t('Goals minus xG', 'ประตูลบ xG'), v: plus(r.diff), sub: r.diff == null ? t('League only, from 2014/15', 'เฉพาะลีก ตั้งแต่ 2014/15') : r.diff > 0 ? t('Scoring more than the chances suggest', 'ยิงได้มากกว่าที่โอกาสควรให้') : r.diff < 0 ? t('Scoring fewer than the chances suggest', 'ยิงได้น้อยกว่าที่โอกาสควรให้') : undefined, tone: r.diff == null || !r.diff ? undefined : r.diff > 0 ? 'up' : 'down' },
              rate ? { l: t('Shots a match', 'ยิงต่อนัด'), v: n2(r.spm), ...step((d) => d.spm) } : { l: t('Shots', 'ยิง'), v: auto(r.sh), sub: r.sh == null ? t('Not recorded', 'ไม่มีข้อมูล') : r.shN < r.mp ? t(`From ${r.shN} of ${r.mp} matches`, `จาก ${r.shN}/${r.mp} นัด`) : t(`${n2(r.spm)} a match`, `${n2(r.spm)} ต่อนัด`) },
              { l: t('Goals per shot', 'ประตูต่อการยิง'), v: n2(r.conv), ...step((d) => d.conv) },
            ]} />
          </>
        )}
      </section>
      {r && (
        <div className="dx-grid2">
          <Figure title={t('From shot to goal', 'จากการยิงถึงประตู')} file={`${slug}-funnel`}>
            {r.sh == null || r.sot == null || r.gls == null ? <Missing>{t(`Shots were not recorded for ${seasonName(r.season)}.`, `ไม่มีข้อมูลการยิงของ ${seasonName(r.season)}`)}</Missing> : (
              <HBars items={[
                { k: 'sh', name: t('Shots', 'ยิง'), v: r.sh, color: own },
                { k: 'sot', name: t('On target', 'ตรงกรอบ'), v: r.sot, color: own, sub: t(`${pc(r.acc)} of shots`, `${pc(r.acc)} ของการยิง`) },
                { k: 'g', name: t('Goals', 'ประตู'), v: r.gls, color: own, sub: t(`${pc(per(r.gls * 100, r.sot))} of those on target`, `${pc(per(r.gls * 100, r.sot))} ของที่ตรงกรอบ`) },
              ]} />
            )}
          </Figure>
          <Figure title={t('Penalties', 'จุดโทษ')} file={`${slug}-penalties`}>
            {r.pk == null || r.gls == null ? <Missing>{t(`Penalties were not recorded for ${seasonName(r.season)}.`, `ไม่มีข้อมูลจุดโทษของ ${seasonName(r.season)}`)}</Missing> : (
              <>
                <p>{r.pka ? t(`${r.pk} scored from ${r.pka} (${pc((r.pk / r.pka) * 100)}).`, `ยิงเข้า ${r.pk} จาก ${r.pka} ครั้ง (${pc((r.pk / r.pka) * 100)})`) : t('None taken.', 'ไม่ได้ยิงจุดโทษ')}</p>
                {r.gls > 0 && <Split parts={[{ k: 'o', name: t('Other goals', 'ประตูอื่น'), v: Math.max(0, r.gls - r.pk), color: own }, { k: 'p', name: t('Penalties', 'จุดโทษ'), v: r.pk, color: grey }]} />}
              </>
            )}
          </Figure>
        </div>
      )}
      {data.length > 1 && (
        <section>
          <h2>{t('Season by season', 'รายฤดูกาล')}</h2>
          <p className="dx-lede">{t('Choose a season in a chart to switch the page to it.', 'กดฤดูกาลในกราฟเพื่อเปลี่ยนทั้งหน้าไปฤดูกาลนั้น')}</p>
          <div className="dx-grid2" style={{ marginTop: 26 }}>
            <Figure labels title={rate ? t('Goals and xG a match', 'ประตูและ xG ต่อนัด') : t('Goals and xG', 'ประตูและ xG')} file={`${slug}-goals`}>
              {(l) => <BarChart x={x} labels={l} h={300} onPick={(k) => setSeason(data[k].season)} name={t('Goals and xG by season', 'ประตูและ xG รายฤดูกาล')} dec={rate ? 2 : undefined}
                series={[{ k: 'g', name: t('Goals', 'ประตู'), color: own, v: data.map((d) => (rate ? d.gpm : d.gls)) }]} line={data.some((d) => d.xg != null) ? { k: 'x', name: t('xG, league', 'xG เฉพาะลีก'), color: 'var(--el-zone)', v: data.map((d) => (rate ? d.xpm : d.xg)) } : undefined} />}
            </Figure>
            <Figure labels title={rate ? t('Shots a match', 'การยิงต่อนัด') : t('Shots', 'การยิง')} file={`${slug}-shots`}>
              {(l) => (data.some((d) => d.sh != null) ? <BarChart x={x} labels={l} h={300} onPick={(k) => setSeason(data[k].season)} name={t('Shots by season', 'การยิงรายฤดูกาล')} dec={rate ? 2 : undefined}
                series={[{ k: 's', name: t('Shots', 'ยิง'), color: grey, v: data.map((d) => (rate ? d.spm : d.sh)), faint: true }, { k: 't', name: t('On target', 'ตรงกรอบ'), color: own, v: data.map((d) => (rate ? d.tpm : d.sot)) }]} /> : <Missing>{t('Shots are not recorded in these seasons.', 'ไม่มีข้อมูลการยิงในช่วงนี้')}</Missing>)}
            </Figure>
            <Figure labels title={t('Shots on target, share', 'สัดส่วนยิงตรงกรอบ')} file={`${slug}-accuracy`}>
              {(l) => (data.some((d) => d.acc != null) ? <LineChart x={x} labels={l} h={260} onPick={(k) => setSeason(data[k].season)} name={t('On target share by season', 'สัดส่วนตรงกรอบรายฤดูกาล')} show={(v) => pc(v)} series={[{ k: 'a', name: t('On target %', 'ตรงกรอบ %'), color: own, v: data.map((d) => d.acc) }]} /> : <Missing>{t('Shots are not recorded in these seasons.', 'ไม่มีข้อมูลการยิงในช่วงนี้')}</Missing>)}
            </Figure>
            <Figure labels title={t('Goals per shot', 'ประตูต่อการยิง')} file={`${slug}-conversion`}>
              {(l) => (data.some((d) => d.conv != null) ? <LineChart x={x} labels={l} h={260} onPick={(k) => setSeason(data[k].season)} name={t('Goals per shot by season', 'ประตูต่อการยิงรายฤดูกาล')} dec={2} series={[{ k: 'c', name: t('Goals per shot', 'ประตูต่อการยิง'), color: own, v: data.map((d) => d.conv) }]} /> : <Missing>{t('Shots are not recorded in these seasons.', 'ไม่มีข้อมูลการยิงในช่วงนี้')}</Missing>)}
            </Figure>
          </div>
        </section>
      )}
      <WithGames slug={slug}>{(games) => <Pace side="attack" slug={slug} games={games} />}</WithGames>
      {data.length > 0 && (
        <Figure level={2} title={t('Every season, attack', 'ทุกฤดูกาล เกมรุก')} file={`${slug}-attack-seasons`} lede={best ? t(`Best rate: ${n2(best.gpm)} goals a match in ${seasonName(best.season)}.`, `ยิงถี่ที่สุด ${n2(best.gpm)} ประตูต่อนัด ใน ${seasonName(best.season)}`) : undefined}>
          <DataTable rows={data} cols={cols} id={(d) => d.season} head={t('Season', 'ฤดูกาล')} name={(d) => seasonName(d.season)} sortKey={undefined} initial={null} limit={14} newest rowAttr={(d) => ({ 'data-me': d.season === r?.season ? '' : undefined })} />
        </Figure>
      )}
      {there && <WithGames slug={slug}>{(games) => <section><h2>{t(`Shooting log, ${seasonName(season)}`, `บันทึกการยิง ${seasonName(season)}`)}</h2><StatLog kind="shooting" slug={slug} group={group} games={inSeason(games, season, group)} /></section>}</WithGames>}
      <p className="dx-note">{r && r.xg == null ? t('xG covers Premier League matches from 2014/15.', 'xG มีเฉพาะพรีเมียร์ลีกตั้งแต่ 2014/15') : t('xG covers Premier League matches only.', 'xG มีเฉพาะพรีเมียร์ลีก')} {DASH} {t('means the figure was not recorded.', 'หมายถึงไม่มีข้อมูล')}</p>
    </div>
  );
}

export const AttackPage = section('attack', Attack);
