'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import { extrasFrom, type ExtrasMap } from '@/lib/pace';
import { rowsForGroup } from '@/lib/stats';
import type { CompGroup, LeagueSeasonData, PlayersSeason, SeasonMatchlogs } from '@/lib/types';
import { clubSeason, fmtDate, loadClub, loadGames, loadLeague, loadMatchlogs, loadWeeks, useFile, useFlip, useSeen, useT } from '../../lib/client';
import { playerKey } from '../../lib/key';
import { hasDetail, runOf } from '../../lib/league';
import { seasonName, useSeason } from '../../lib/season';
import type { ClubFile, ClubPlayer, Game, MetricStrip } from '../../lib/types';
import { Crest, MatchLink, PlayerLink, ResultMark, Tabs, useOpenMatch } from '../bits';
import { BarChart, LineChart, type Series } from '../charts';
import { CompTabs, DASH, DataTable, Figure, Figures, Missing, Skeleton, n2, pc, per, plus, useComp, type Col } from '../kit';
import { GameFilters, Opponent, VENUE, With, compName, day, gameLink, inSeason, isPlayed, ordinal, passes, tally, useClubNav, useGameFilter, useNames, useOppName, type Tally } from './shared';
import { section, type ViewProps } from './Section';

const loadPlayersSeason = clubSeason<PlayersSeason>('players');

function SeasonView({ slug, data }: ViewProps) {
  const { season } = useSeason();
  const [games] = useFile(slug, loadGames);
  const list = useMemo(() => (games.state === 'ok' ? inSeason(games.data, season, 'all') : null), [games, season]);
  return (
    <div className="dx-wrap dx-stack">
      {data ? <Run slug={slug} run={data.run} games={list} /> : <PastRun slug={slug} games={list} />}
      <Numbers slug={slug} all={games.state === 'ok' ? games.data : null} />
      <div className="dx-two">
        <Recent slug={slug} list={list} />
        <Top slug={slug} now={data?.players ?? null} />
      </div>
      {data ? <Strips slug={slug} metrics={data.metrics} updated={data.metricsUpdated} /> : <PastStrips slug={slug} />}
    </div>
  );
}

/** One season in figures, home and away, charts and the full match list. */
function SeasonDetail({ slug }: ViewProps) {
  const [games] = useFile(slug, loadGames);
  return <div className="dx-wrap dx-stack"><Numbers slug={slug} all={games.state === 'ok' ? games.data : null} /></div>;
}

function PastRun({ slug, games }: { slug: string; games: Game[] | null }) {
  const { season } = useSeason();
  return <With k={season} get={loadWeeks}>{(w) => <Run slug={slug} run={runOf(slug, w.weeks, 99)} games={games} teams={w.weeks[0]?.views.all.length ?? 20} />}</With>;
}

/** League position after every matchweek; each point is that week's game. */
function Run({ slug, run, games, teams = 20 }: { slug: string; run: { wk: number; rank: number; pts: number }[]; games: Game[] | null; teams?: number }) {
  const { t } = useT();
  const name = useOppName();
  const ref = useSeen<HTMLDivElement>();
  const byWeek = useMemo(() => {
    const m = new Map<number, Game>();
    let i = 0;
    for (const x of games ?? []) {
      if (x.competition !== 'Premier League') continue;
      i += 1;
      m.set(+(/Matchweek (\d+)/.exec(x.round ?? '')?.[1] ?? i), x);
    }
    return m;
  }, [games]);
  if (!run.length) return null;
  const n = run.length;
  const X = (i: number) => (n < 2 ? 50 : (i / (n - 1)) * 100);
  const Y = (rank: number) => ((rank - 1) / (teams - 1)) * 100;
  const best = Math.min(...run.map((r) => r.rank)), worst = Math.max(...run.map((r) => r.rank));
  return (
    <section key={`${slug}${n}${run[n - 1].pts}`}>
      <h2>{t('Position by matchweek', 'อันดับรายนัด')}</h2>
      <p className="dx-lede">
        {best === worst
          ? t(`${best}${ordinal(best, 'en')} after every matchweek.`, `อยู่อันดับ ${best} ทุกนัด`)
          : t(`As high as ${best}${ordinal(best, 'en')}, as low as ${worst}${ordinal(worst, 'en')}.`, `สูงสุดอันดับ ${best} ต่ำสุดอันดับ ${worst}`)}
        {games?.[0] && hasDetail(games[0].season) ? ` ${t('Choose a point to open that match.', 'กดที่จุดเพื่อดูนัดนั้น')}` : ''}
      </p>
      <div className="dx-run" ref={ref}>
        <div className="dx-run-y" aria-hidden>{[1, 4, 10, teams - 3, teams].map((r) => <span key={r} style={{ top: `${Y(r)}%` }}>{r}</span>)}</div>
        <div className="dx-run-plot">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            {[4, teams - 3].map((r) => <line key={r} x1="0" x2="100" y1={Y(r + 0.5)} y2={Y(r + 0.5)} className="dx-run-cut" />)}
            <polyline pathLength={1} className="dx-run-line" points={run.map((r, i) => `${X(i)},${Y(r.rank)}`).join(' ')} />
          </svg>
          {run.map((r, i) => {
            const m = byWeek.get(r.wk);
            const pos = { left: `${X(i)}%`, top: `${Y(r.rank)}%` } as CSSProperties;
            const text = m?.result
              ? t(`Matchweek ${r.wk}: ${m.gf}–${m.ga} v ${name(m)}, ${r.rank}${ordinal(r.rank, 'en')}`, `นัดที่ ${r.wk}: ${m.gf}–${m.ga} พบ ${name(m)} อันดับ ${r.rank}`)
              : t(`Matchweek ${r.wk}: ${r.rank}${ordinal(r.rank, 'en')}`, `นัดที่ ${r.wk}: อันดับ ${r.rank}`);
            const cls = `dx-dot dx-dot-${m?.result ?? 'none'}`;
            const inner = <><span className="dx-dot-k" aria-hidden /><span className="dx-tip" data-edge={i < n * 0.2 ? 'l' : i > n * 0.8 ? 'r' : 'c'}>{text}</span></>;
            return m?.id && hasDetail(m.season)
              ? <MatchLink key={r.wk} id={m.id} className={cls} style={pos}>{inner}</MatchLink>
              : <span key={r.wk} className={cls} style={pos}>{inner}</span>;
          })}
        </div>
      </div>
      <ul className="dx-legend dx-legend-res">
        <li><i className="dx-dot-W" />{t('Won', 'ชนะ')}</li><li><i className="dx-dot-D" />{t('Drew', 'เสมอ')}</li><li><i className="dx-dot-L" />{t('Lost', 'แพ้')}</li>
      </ul>
    </section>
  );
}

/* ---------- the season in figures ---------- */

function Numbers({ slug, all }: { slug: string; all: Game[] | null }) {
  const { t } = useT();
  const { season } = useSeason();
  const [group, setGroup] = useComp();
  const [logs] = useFile(`${slug}|${season}`, loadMatchlogs);
  const [club] = useFile(slug, loadClub);
  const list = useMemo(() => (all ? inSeason(all, season, group).filter(isPlayed) : []), [all, season, group]);
  const ex = useMemo<ExtrasMap>(() => extrasFrom(logs.state === 'ok' ? (logs.data as SeasonMatchlogs) : null, group), [logs, group]);
  if (!all) return <Skeleton h={600} />;
  const s = tally(list);
  const add = (k: 'sh' | 'shA' | 'sot' | 'sotA' | 'saves') => {
    const v = list.map((m) => ex.get(m.date)?.[k]).filter((x): x is number => x != null);
    return { n: v.length, sum: v.reduce((a, x) => a + x, 0) };
  };
  const sh = add('sh'), shA = add('shA');
  const cov = (n: number) => (n < s.mp ? t(`, ${n} of ${s.mp} matches`, ` จาก ${n}/${s.mp} นัด`) : '');
  const each = (v: number, n: number) => t(`${n2(per(v, n))} a match${cov(n)}`, `${n2(per(v, n))} ต่อนัด${cov(n)}`);
  return (
    <>
      <section>
        <div className="dx-sechead">
          <h2>{t(`${seasonName(season)} in numbers`, `ตัวเลขฤดูกาล ${seasonName(season)}`)}</h2>
          <CompTabs value={group} onChange={setGroup} has={(g) => inSeason(all, season, g).some(isPlayed)} />
        </div>
        {!s.mp ? <Missing>{t('No matches played in this competition.', 'ยังไม่มีนัดที่แข่งในรายการนี้')}</Missing> : (
          <Figures items={[
            { l: t('Played', 'แข่ง'), v: s.mp, sub: t(`${s.pts} points, ${n2(per(s.pts, s.mp))} a match`, `${s.pts} แต้ม ${n2(per(s.pts, s.mp))} ต่อนัด`) },
            { l: t('Won, drawn, lost', 'ชนะ เสมอ แพ้'), v: `${s.w}–${s.d}–${s.l}`, sub: t(`${pc((s.w / s.mp) * 100)} won`, `ชนะ ${pc((s.w / s.mp) * 100)}`) },
            { l: t('Goals', 'ประตูที่ยิง'), v: s.gf, sub: each(s.gf, s.mp) },
            { l: t('Conceded', 'เสียประตู'), v: s.ga, sub: each(s.ga, s.mp) },
            { l: 'xG', v: n2(s.xg), sub: s.xg == null ? t('League only, from 2014/15', 'เฉพาะลีก ตั้งแต่ 2014/15') : t(`${s.xgProvider} xG; ${each(s.xg, s.xgN)}`, `xG จาก ${s.xgProvider}; ${each(s.xg, s.xgN)}`) },
            { l: 'xGA', v: n2(s.xga), sub: s.xga == null ? t('League only, from 2014/15', 'เฉพาะลีก ตั้งแต่ 2014/15') : t(`${s.xgProvider} xG; ${each(s.xga, s.xgN)}`, `xG จาก ${s.xgProvider}; ${each(s.xga, s.xgN)}`) },
            { l: t('Shots a match', 'ยิงต่อนัด'), v: sh.n ? n2(sh.sum / sh.n) : DASH, sub: sh.n ? t(`${sh.sum} in all${cov(sh.n)}`, `รวม ${sh.sum}${cov(sh.n)}`) : t('Not recorded', 'ไม่มีข้อมูล') },
            { l: t('Shots faced a match', 'โดนยิงต่อนัด'), v: shA.n ? n2(shA.sum / shA.n) : DASH, sub: shA.n ? t(`${shA.sum} in all${cov(shA.n)}`, `รวม ${shA.sum}${cov(shA.n)}`) : t('Not recorded', 'ไม่มีข้อมูล') },
            { l: t('Clean sheets', 'คลีนชีต'), v: s.cs, sub: pc((s.cs / s.mp) * 100) },
            { l: t('Possession', 'ครองบอล'), v: pc(s.poss), sub: s.possN ? t(`From ${s.possN} matches`, `จาก ${s.possN} นัด`) : t('Not recorded', 'ไม่มีข้อมูล') },
          ]} />
        )}
      </section>
      {s.mp > 0 && club.state === 'ok' && <Against file={club.data} all={all} group={group} />}
      {s.mp > 0 && <Splits list={list} />}
      {s.mp > 1 && <Charts slug={slug} list={list} ex={ex} />}
      {s.mp > 0 && <Ledger slug={slug} list={list} ex={ex} />}
    </>
  );
}

/** This season beside the one before and the club's average. */
function Against({ file, all, group }: { file: ClubFile; all: Game[]; group: CompGroup }) {
  const { t } = useT();
  const { season } = useSeason();
  const rows = useMemo(() => rowsForGroup(file.rows, group), [file, group]);
  const i = rows.findIndex((r) => r.season === season);
  const prev = i > 0 ? rows[i - 1].season : null;
  const table = useMemo(() => {
    const by = new Map(rows.map((r) => [r.season, { ...tally(inSeason(all, r.season, group)), sota: r.sota, rmp: r.mp }]));
    type T = Tally & { sota: number | null; rmp: number | null };
    const M: { k: string; en: string; th: string; f: (x: T) => number | null; pct?: boolean; sign?: boolean; low?: boolean }[] = [
      { k: 'ppg', en: 'Points a match', th: 'แต้มต่อนัด', f: (x) => per(x.pts, x.mp) },
      { k: 'win', en: 'Matches won', th: 'อัตราชนะ', f: (x) => per(x.w * 100, x.mp), pct: true },
      { k: 'gf', en: 'Goals a match', th: 'ประตูต่อนัด', f: (x) => per(x.gf, x.mp) },
      { k: 'ga', en: 'Conceded a match', th: 'เสียประตูต่อนัด', f: (x) => per(x.ga, x.mp), low: true },
      { k: 'gd', en: 'Goal difference a match', th: 'ผลต่างประตูต่อนัด', f: (x) => per(x.gf - x.ga, x.mp), sign: true },
      { k: 'cs', en: 'Clean sheets', th: 'คลีนชีต', f: (x) => per(x.cs * 100, x.mp), pct: true },
      { k: 'fts', en: 'Did not score', th: 'นัดที่ยิงไม่ได้', f: (x) => per(x.fts * 100, x.mp), pct: true, low: true },
      { k: 'xg', en: 'xG a match', th: 'xG ต่อนัด', f: (x) => per(x.xg, x.xgN) },
      { k: 'xga', en: 'xGA a match', th: 'xGA ต่อนัด', f: (x) => per(x.xga, x.xgN), low: true },
      { k: 'xgd', en: 'xG difference a match', th: 'ผลต่าง xG ต่อนัด', f: (x) => (x.xg == null || x.xga == null ? null : per(x.xg - x.xga, x.xgN)), sign: true },
      { k: 'sota', en: 'Shots on target faced a match', th: 'โดนยิงตรงกรอบต่อนัด', f: (x) => per(x.sota, x.rmp), low: true },
    ];
    const me = by.get(season);
    if (!me) return [];
    return M.map((m) => {
      const v = [...by.values()].map((x) => m.f(x as T)).filter((x): x is number => x != null);
      return { ...m, now: m.f(me as T), before: prev ? m.f(by.get(prev) as T) : null, mean: v.length ? v.reduce((a, x) => a + x, 0) / v.length : null, n: v.length };
    }).filter((x) => x.now != null);
  }, [rows, all, group, season, prev]);
  if (!table.length || rows.length < 2) return null;
  type R = (typeof table)[number];
  const show = (r: R, v: number | null) => (v == null ? DASH : r.pct ? pc(v) : r.sign ? plus(v) : n2(v));
  const diff = (r: R, base: number | null) => {
    if (base == null || r.now == null) return DASH;
    const d = r.now - base;
    return <span className={Math.abs(d) < 0.005 ? undefined : (r.low ? d < 0 : d > 0) ? 'dx-tone-up' : 'dx-tone-down'}>{plus(d)}{r.pct ? t(' points', ' จุด') : ''}</span>;
  };
  const cols: Col<R>[] = [
    { k: 'now', h: seasonName(season), v: (r) => r.now, f: (r) => <b>{show(r, r.now)}</b> },
    ...(prev ? [
      { k: 'before', h: seasonName(prev), v: (r: R) => r.before, f: (r: R) => show(r, r.before) },
      { k: 'd1', h: t('Change', 'เปลี่ยน'), v: (r: R) => (r.before == null ? null : r.now! - r.before), f: (r: R) => diff(r, r.before) },
    ] : []),
    { k: 'mean', h: t('Club average', 'ค่าเฉลี่ยสโมสร'), v: (r) => r.mean, f: (r) => show(r, r.mean) },
    { k: 'd2', h: t('Against average', 'เทียบค่าเฉลี่ย'), v: (r) => r.now! - (r.mean ?? 0), f: (r) => diff(r, r.mean) },
  ];
  return (
    <Figure level={2} title={t('Better or worse than before?', 'ดีขึ้นหรือแย่ลง')} file={`${file.slug}-against-${season}`} lede={t(`The average covers the club’s ${rows.length} Premier League era seasons in this competition.`, `ค่าเฉลี่ยคิดจาก ${rows.length} ฤดูกาลของสโมสรในรายการนี้`)}>
      <DataTable rows={table} cols={cols} id={(r) => r.k} head={t('Measure', 'ตัวชี้วัด')} name={(r) => t(r.en, r.th)} />
    </Figure>
  );
}

function Splits({ list }: { list: Game[] }) {
  const { t } = useT();
  const rows = ['Home', 'Away', 'Neutral'].map((v) => ({ v, ...tally(list.filter((m) => m.venue === v)) })).filter((r) => r.mp);
  type R = (typeof rows)[number];
  const cols: Col<R>[] = [
    { k: 'mp', h: t('Played', 'แข่ง'), v: (r) => r.mp }, { k: 'w', h: t('Won', 'ชนะ'), v: (r) => r.w }, { k: 'd', h: t('Drew', 'เสมอ'), v: (r) => r.d }, { k: 'l', h: t('Lost', 'แพ้'), v: (r) => r.l, low: true },
    { k: 'pts', h: t('Points', 'แต้ม'), v: (r) => r.pts }, { k: 'ppg', h: t('A match', 'ต่อนัด'), full: t('Points a match', 'แต้มต่อนัด'), v: (r) => r.pts / r.mp, dec: 2, best: true },
    { k: 'win', h: t('Won %', 'ชนะ %'), v: (r) => (r.w / r.mp) * 100, dec: 2, suf: '%', best: true },
    { k: 'gf', h: t('Goals', 'ยิง'), v: (r) => r.gf }, { k: 'ga', h: t('Conceded', 'เสีย'), v: (r) => r.ga, low: true }, { k: 'gd', h: '+/−', full: t('Goal difference', 'ผลต่างประตู'), v: (r) => r.gf - r.ga, sign: true },
    { k: 'cs', h: t('Clean sheets', 'คลีนชีต'), v: (r) => r.cs },
    { k: 'xg', h: 'xG', v: (r) => r.xg, dec: 2 }, { k: 'xga', h: 'xGA', v: (r) => r.xga, dec: 2, low: true }, { k: 'xgd', h: t('xG difference', 'ผลต่าง xG'), v: (r) => (r.xg == null ? null : r.xg - r.xga!), dec: 2, sign: true },
    { k: 'poss', h: t('Possession', 'ครองบอล'), v: (r) => r.poss, dec: 2, suf: '%' },
  ];
  return (
    <section>
      <h2>{t('Home and away', 'เหย้าและเยือน')}</h2>
      <DataTable rows={rows} cols={cols} id={(r) => r.v} head={t('Venue', 'สนาม')} name={(r) => VENUE(r.v, t)} />
    </section>
  );
}

function Charts({ slug, list, ex }: { slug: string; list: Game[]; ex: ExtrasMap }) {
  const { lang, t } = useT();
  const { season } = useSeason();
  const name = useOppName();
  const [cum, setCum] = useState(false);
  const x = list.map((_, i) => String(i + 1));
  const e = (k: 'sh' | 'shA' | 'sot' | 'sotA' | 'saves') => list.map((m) => ex.get(m.date)?.[k] ?? null);
  const run = (f: (m: Game) => number | null) => { let s = 0; return list.map((m) => { const v = f(m); if (v == null) return null; s += v; return Math.round(s * 100) / 100; }); };
  const xFull = (i: number) => `${fmtDate(list[i].date, lang)} ${name(list[i])} ${list[i].gf}–${list[i].ga}${list[i].xg != null ? ` · ${list[i].xgSource ?? 'Understat'} xG` : ''}`;
  const has = (v: (number | null)[]) => v.some((y) => y != null);
  const go = useOpenMatch();
  const open = (i: number) => { const m = list[i]; if (m.id && hasDetail(m.season)) go(m.id); };
  const own = 'var(--cl)', opp = 'var(--ink-2)';
  const S = (k: string, n: string, color: string, v: (number | null)[], more?: Partial<Series>): Series => ({ k, name: n, color, v, ...more });
  const none = (what: string) => <Missing>{t(`${what}: not recorded for ${seasonName(season)} in this competition.`, `${what}: ไม่มีข้อมูลฤดูกาล ${seasonName(season)} ในรายการนี้`)}</Missing>;
  const f = (k: string) => `${slug}-${season}-${k}`;
  const common = { x, xFull, onPick: open };
  const xg = list.map((m) => m.xg), poss = list.map((m) => m.possession);
  return (
    <section>
      <h2>{t('Match by match', 'รายนัด')}</h2>
      <p className="dx-lede">{t('Matches in order of play. Point at a match for its figures.', 'เรียงตามลำดับการแข่ง ชี้ที่นัดเพื่อดูตัวเลข')}</p>
      <div className="dx-grid2" style={{ marginTop: 28 }}>
        <Figure labels title={t('Shots', 'การยิง')} file={f('shots')}>
          {(l) => (has(e('sh')) || has(e('sotA')) ? <LineChart {...common} labels={l} zero name={t('Shots per match', 'การยิงรายนัด')} series={[
            S('sh', t('Shots', 'ยิง'), own, e('sh')), S('shA', t('Shots faced', 'โดนยิง'), opp, e('shA')),
            S('sot', t('On target', 'ตรงกรอบ'), own, e('sot'), { dash: true }), S('sotA', t('On target faced', 'โดนยิงตรงกรอบ'), opp, e('sotA'), { dash: true }),
          ].filter((s) => has(s.v))} /> : none(t('Shots', 'การยิง')))}
        </Figure>
        <Figure labels title={t('Goals', 'ประตู')} file={f('goals')} side={<Tabs label={t('Goals shown as', 'รูปแบบประตู')} value={cum ? 'c' : 'm'} onChange={(v) => setCum(v === 'c')} options={[{ v: 'm', label: t('Each match', 'รายนัด') }, { v: 'c', label: t('Running total', 'สะสม') }]} />}>
          {(l) => cum
            ? <LineChart {...common} labels={l} zero name={t('Goals, running total', 'ประตูสะสม')} series={[S('gf', t('Scored', 'ยิงได้'), own, run((m) => m.gf)), S('ga', t('Conceded', 'เสีย'), opp, run((m) => m.ga))]} />
            : <BarChart {...common} labels={l} h={300} name={t('Goals per match', 'ประตูรายนัด')} series={[S('gf', t('Scored', 'ยิงได้'), own, list.map((m) => m.gf)), S('ga', t('Conceded', 'เสีย'), opp, list.map((m) => m.ga))]} />}
        </Figure>
        <Figure labels title={t('Goals and xG', 'ประตูกับ xG')} file={f('xg')}>
          {(l) => (has(xg) ? <BarChart {...common} labels={l} h={300} name={t('Goals and xG per match', 'ประตูและ xG รายนัด')} series={[S('gf', t('Goals', 'ประตู'), own, list.map((m) => m.gf), { faint: true })]} line={S('xg', 'xG', 'var(--el-zone)', xg)} show={(v, s) => (s.k === 'xg' ? n2(v) : String(v))} /> : none('xG'))}
        </Figure>
        <Figure labels title={t('Goal difference, running total', 'ผลต่างประตูสะสม')} file={f('gd')}>
          {(l) => <LineChart {...common} labels={l} zero name={t('Goal difference and xG difference', 'ผลต่างประตูและ xG')} show={(v, s) => plus(v, s.k === 'xgd' ? 2 : 0)} series={[
            S('gd', t('Goals', 'ประตู'), own, run((m) => m.gf! - m.ga!)), S('xgd', 'xG', opp, run((m) => (m.xg != null && m.xga != null ? m.xg - m.xga : null)), { dash: true }),
          ].filter((s) => has(s.v))} />}
        </Figure>
        <Figure labels title={t('Goalkeeper workload', 'งานของผู้รักษาประตู')} file={f('saves')}>
          {(l) => (has(e('sotA')) ? <BarChart {...common} labels={l} h={300} name={t('Shots on target faced and saves', 'ยิงตรงกรอบและเซฟ')} series={[S('sotA', t('On target faced', 'โดนยิงตรงกรอบ'), opp, e('sotA')), S('saves', t('Saved', 'เซฟ'), own, e('saves'))]} /> : none(t('Saves', 'การเซฟ')))}
        </Figure>
        <Figure labels title={t('Possession', 'ครองบอล')} file={f('poss')}>
          {(l) => (has(poss) ? <LineChart {...common} labels={l} min={0} max={100} guides={[{ v: 50, label: '50%' }]} name={t('Possession per match', 'ครองบอลรายนัด')} show={(v) => `${v}%`} series={[S('p', t('Possession', 'ครองบอล'), own, poss)]} /> : none(t('Possession', 'ครองบอล')))}
        </Figure>
      </div>
    </section>
  );
}

function Ledger({ slug, list, ex }: { slug: string; list: Game[]; ex: ExtrasMap }) {
  const { lang, t } = useT();
  const { season } = useSeason();
  const filter = useGameFilter();
  const names = useNames();
  const rows = list.map((m, i) => ({ m, i: i + 1, e: ex.get(m.date) }));
  type R = (typeof rows)[number];
  const shown = rows.filter(({ m }) => passes(filter.f, { venue: m.venue, result: m.result, names: names(m) }));
  const cols: Col<R>[] = [
    { k: 'opp', h: t('Opponent', 'คู่แข่ง'), left: true, v: (r) => r.m.opponent, f: ({ m }) => gameLink(m, <Opponent m={m} />) },
    { k: 'score', h: t('Score', 'สกอร์'), v: ({ m }) => (m.result === 'W' ? 3 : m.result === 'D' ? 1 : 0), f: ({ m }) => <span className="dx-inl dx-scorecell">{m.gf}–{m.ga} <ResultMark r={m.result!} /></span> },
    { k: 'date', h: t('Date', 'วันที่'), left: true, v: ({ m }) => m.date, f: ({ m }) => day(m.date, lang) },
    { k: 'comp', h: t('Competition', 'รายการ'), left: true, wide: true, v: ({ m }) => compName(m.competition, lang) },
    { k: 'venue', h: t('Venue', 'สนาม'), left: true, v: ({ m }) => VENUE(m.venue, t) },
    { k: 'xg', h: 'xG', v: ({ m }) => m.xg, dec: 2 }, { k: 'xga', h: 'xGA', v: ({ m }) => m.xga, dec: 2, low: true },
    { k: 'sh', h: t('Shots', 'ยิง'), v: ({ e }) => e?.sh }, { k: 'shA', h: t('Faced', 'โดนยิง'), full: t('Shots faced', 'โดนยิง'), v: ({ e }) => e?.shA, low: true },
    { k: 'sot', h: t('On target', 'ตรงกรอบ'), v: ({ e }) => e?.sot }, { k: 'sotA', h: t('On target faced', 'โดนตรงกรอบ'), v: ({ e }) => e?.sotA, low: true },
    { k: 'poss', h: t('Possession', 'ครองบอล'), v: ({ m }) => m.possession, suf: '%' },
  ];
  return (
    <Figure level={2} title={t('Every match in figures', 'ตัวเลขทุกนัด')} file={`${slug}-${season}-matches`}>
      <GameFilters state={filter} shown={shown.length} total={rows.length} />
      <DataTable rows={shown} cols={cols.filter((c) => c.left || rows.some((r) => c.v(r) != null))} id={(r) => String(r.i)} head="#" name={(r) => r.i} limit={20} />
    </Figure>
  );
}

/* ---------- short lists ---------- */

function Recent({ slug, list }: { slug: string; list: Game[] | null }) {
  const { lang, t } = useT();
  const go = useClubNav(slug);
  if (!list) return <Skeleton h={420} />;
  const last = list.filter(isPlayed).slice(-8).reverse();
  return (
    <section>
      <div className="dx-sechead"><h2>{t('Latest results', 'ผลล่าสุด')}</h2></div>
      <ul className="dx-list">
        {last.map((m) => (
          <li key={`${m.date}${m.opponent}`}>
            {gameLink(m, (
              <>
                <ResultMark r={m.result!} />
                <span className="dx-list-main"><Opponent m={m} /><small>{compName(m.competition, lang)}, {VENUE(m.venue, t)}</small></span>
                <time dateTime={m.date}>{fmtDate(m.date, lang)}</time>
                <span className="dx-list-score">{m.gf}–{m.ga}{m.gfPens != null && <small>{t('pens', 'จุดโทษ')} {m.gfPens}–{m.gaPens}</small>}</span>
              </>
            ), 'dx-list-a')}
          </li>
        ))}
      </ul>
      <button type="button" className="dx-btn" onClick={() => go('matches')}>{t(`All ${list.length} matches`, `ดูทั้งหมด ${list.length} นัด`)}</button>
    </section>
  );
}

type SquadSort = 'min' | 'gls' | 'ast';
function Top({ slug, now }: { slug: string; now: ClubPlayer[] | null }) {
  const { season } = useSeason();
  if (now) return <TopList slug={slug} players={now} />;
  return (
    <With k={`${slug}|${season}`} get={loadPlayersSeason} h={420}>
      {(f) => <TopList slug={slug} past={season} players={(f?.players ?? []).map((p) => ({ key: playerKey(p.player), name: p.player, num: null, pos: p.pos ?? '', mp: p.mp ?? 0, min: p.min ?? 0, gls: p.gls ?? 0, ast: p.ast ?? 0 }))} />}
    </With>
  );
}
function TopList({ slug, players, past }: { slug: string; players: ClubPlayer[]; past?: string }) {
  const { t } = useT();
  const [pick, setSort] = useState<SquadSort>('min');
  const go = useClubNav(slug);
  const sort: SquadSort = pick;
  const list = useMemo(() => [...players].sort((a, b) => b[sort] - a[sort] || b.min - a.min || b.mp - a.mp).slice(0, 8), [players, sort]);
  const ref = useFlip<HTMLUListElement>(list);
  const max = Math.max(1, list[0]?.[sort] ?? 1);
  return (
    <section>
      <div className="dx-sechead">
        <h2>{t('Players', 'นักเตะ')}</h2>
        <Tabs label={t('Sort players by', 'เรียงนักเตะตาม')} value={sort} onChange={setSort} options={[{ v: 'min', label: t('Minutes', 'นาที') }, { v: 'gls', label: t('Goals', 'ประตู') }, { v: 'ast', label: t('Assists', 'แอสซิสต์') }]} />
      </div>
      {!list.length ? <Missing>{t('No player figures for this season.', 'ไม่มีข้อมูลนักเตะของฤดูกาลนี้')}</Missing> : (
        <ul className="dx-list dx-squad" ref={ref}>
          {list.map((p) => (
            <li key={p.key} data-flip={p.key} style={{ '--v': p[sort] / max } as CSSProperties}>
              <PlayerLink club={slug} k={p.key} season={past} className="dx-list-a">
                {!past && <span className="dx-num">{p.num ?? '–'}</span>}
                <span className="dx-list-main"><b className="dx-trunc">{p.name}</b><small>{p.pos}</small></span>
                <span className="dx-list-score">{p[sort].toLocaleString('en-GB')}</span>
                <i className="dx-squad-bar" aria-hidden />
              </PlayerLink>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="dx-btn" onClick={() => go('squad')}>{t('Whole squad and wages', 'ดูนักเตะทั้งทีมและค่าเหนื่อย')}</button>
    </section>
  );
}

/* ---------- against the league ---------- */

function PastStrips({ slug }: { slug: string }) {
  const { season } = useSeason();
  return <With k={season} get={loadLeague}>{(lg: LeagueSeasonData) => {
    const all = lg.views.all;
    const m = (key: string, f: (r: (typeof all)[number]) => number | null, low?: boolean, pct?: boolean): MetricStrip | null => {
      const vals = Object.fromEntries(all.flatMap((r) => { const v = f(r); return v == null || !r.mp ? [] : [[r.slug, v]]; }));
      return Object.keys(vals).length === all.length ? { key, vals, low, pct } : null;
    };
    return <Strips slug={slug} updated={null} metrics={[
      m('ppg', (r) => r.pts / r.mp), m('goals', (r) => r.gf / r.mp), m('xg', (r) => (r.xg == null ? null : r.xg / r.mp)),
      m('ga', (r) => r.ga / r.mp, true), m('xga', (r) => (r.xga == null ? null : r.xga / r.mp), true), m('cs', (r) => (r.cs / r.mp) * 100, false, true),
    ].filter((x): x is MetricStrip => !!x)} />;
  }}</With>;
}

function Strips({ slug, metrics, updated }: { slug: string; metrics: MetricStrip[]; updated: string | null }) {
  const { lang, t } = useT();
  const ref = useSeen<HTMLUListElement>();
  if (!metrics.length) return null;
  const label: Record<string, string> = {
    ppg: t('Points', 'แต้ม'), goals: t('Goals', 'ประตูที่ยิง'), xg: 'xG', shots: t('Shots', 'ยิงทั้งหมด'), box: t('Touches in the box', 'สัมผัสบอลในกรอบเขตโทษ'), poss: t('Possession', 'ครองบอล'),
    ga: t('Goals conceded', 'ประตูที่เสีย'), xga: t('xG conceded', 'xG ที่เสีย'), shotsA: t('Shots conceded', 'โดนยิง'), cs: t('Clean sheets', 'คลีนชีต'),
  };
  return (
    <section>
      <h2>{t('Against the rest of the league', 'เทียบกับทั้งลีก')}</h2>
      <p className="dx-lede">{t('League matches, per match. Each mark is a club; further right is better.', 'เฉพาะในลีก ค่าเฉลี่ยต่อนัด แต่ละขีดคือหนึ่งสโมสร ยิ่งไปทางขวายิ่งดี')}</p>
      <ul className="dx-strips" ref={ref}>
        {metrics.map((m) => {
          const vs = Object.values(m.vals);
          const lo = Math.min(...vs), hi = Math.max(...vs);
          const at = (v: number) => { const x = hi === lo ? 0.5 : (v - lo) / (hi - lo); return m.low ? 1 - x : x; };
          const mine = m.vals[slug];
          if (mine == null) return null;
          const rank = vs.filter((v) => (m.low ? v < mine : v > mine)).length + 1;
          return (
            <li key={m.key}>
              <span className="dx-strip-l">{label[m.key] ?? m.key}</span>
              <span className="dx-strip-t" aria-hidden>
                {Object.entries(m.vals).filter(([s]) => s !== slug).map(([s, v]) => <i key={s} style={{ left: `${at(v) * 100}%` }} />)}
                <i className="dx-strip-me" style={{ '--x': at(mine) } as CSSProperties}><Crest slug={slug} size={26} /></i>
              </span>
              <b>{mine.toFixed(2)}{m.pct ? '%' : ''}</b>
              <small>{t(`${rank}${ordinal(rank, 'en')} of ${vs.length}`, `ที่ ${rank} จาก ${vs.length}`)}</small>
            </li>
          );
        })}
      </ul>
      {updated && <p className="dx-note">{t('Opta, updated', 'ข้อมูล Opta อัปเดต')} {fmtDate(updated, lang)}</p>}
    </section>
  );
}

export const SeasonPage = section('season', SeasonView);
export const SeasonDetailPage = section('season', SeasonDetail);
