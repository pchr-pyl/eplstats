'use client';

import Link from 'next/link';
import { useMemo, useState, type CSSProperties } from 'react';
import { mergedPlayersForGroup } from '@/lib/stats';
import type { PlayerSeasonStats, PlayersSeason, SquadPlayer, SquadSeason } from '@/lib/types';
import { clubSeason, loadClub, useFile, useT } from '../../lib/client';
import { playerKey } from '../../lib/key';
import { seasonName, useSeason } from '../../lib/season';
import { PlayerLink } from '../bits';
import { BarChart, LineChart } from '../charts';
import { Check, CompTabs, DASH, DataTable, Figure, Figures, HBars, Missing, Pills, RateTabs, SearchBox, Skeleton, Split, gbp, n2, pc, useComp, type Col } from '../kit';
import { groupName } from './shared';
import { section, type ViewProps } from './Section';

const loadStats = clubSeason<PlayersSeason>('players');
const loadWages = clubSeason<SquadSeason>('squad');

type P = 'G' | 'D' | 'M' | 'F';
const FIRST: Record<string, P> = { GK: 'G', DF: 'D', MF: 'M', FW: 'F', G: 'G', D: 'D', M: 'M', F: 'F' };
const main = (pos: string): P | null => FIRST[(pos ?? '').split(/[,/]/)[0].trim()] ?? null;
const plays = (pos: string, p: string) => p === 'all' || (pos ?? '').split(/[,/]/).some((x) => FIRST[x.trim()] === p);
const TONE: Record<P, string> = { G: 'var(--el-zone)', D: 'var(--cl-zone)', M: 'var(--won)', F: 'var(--cl)' };
function usePos() {
  const { t } = useT();
  const name: Record<P, string> = { G: t('Goalkeepers', 'ผู้รักษาประตู'), D: t('Defenders', 'กองหลัง'), M: t('Midfielders', 'กองกลาง'), F: t('Forwards', 'กองหน้า') };
  const short: Record<P, string> = { G: t('Goalkeeper', 'ผู้รักษาประตู'), D: t('Defender', 'กองหลัง'), M: t('Midfielder', 'กองกลาง'), F: t('Forward', 'กองหน้า') };
  return { name, short, options: [{ v: 'all', label: t('Everyone', 'ทุกตำแหน่ง') }, ...(['G', 'D', 'M', 'F'] as P[]).map((v) => ({ v: v as string, label: name[v] }))] };
}

function Squad({ slug }: ViewProps) {
  const { t } = useT();
  const { season, latest } = useSeason();
  const [group, setGroup] = useComp();
  const [stats] = useFile(`${slug}|${season}`, loadStats);
  const [wages] = useFile(season >= '2014' ? `${slug}|${season}` : null, loadWages);
  const file = stats.state === 'ok' ? stats.data : null;
  const people = useMemo(() => (!file ? [] : group === 'all' ? file.players ?? [] : mergedPlayersForGroup(file.byComp, group)), [file, group]);
  const roll = wages.state === 'ok' && Array.isArray(wages.data?.players) ? wages.data : null;
  const loading = stats.state === 'loading' || (wages.state === 'loading' && season >= '2014');
  if (loading) return <div className="dx-wrap dx-stack"><Skeleton h={600} /></div>;
  const keys = new Set((file?.players ?? []).map((p) => playerKey(p.player)));
  const past = season === latest ? undefined : season;
  const list = roll?.players ?? [];
  const sum = (f: (p: SquadPlayer) => number | null) => list.reduce((a, p) => a + (f(p) ?? 0), 0);
  const week = roll ? roll.summary?.grossWeekly ?? (sum((p) => p.weeklyGross) || null) : null;
  const year = roll ? roll.summary?.grossYearly ?? (sum((p) => p.yearlyGross) || null) : null;
  // without a wage list the ages come from the playing squad
  const ages = (list.length ? list : file?.players ?? []).map((p) => p.age).filter((a): a is number => a != null);
  const earner = list.filter((p) => p.weeklyGross != null).sort((a, b) => b.weeklyGross! - a.weeklyGross!)[0];
  const top = (k: 'gls' | 'ast') => [...people].filter((p) => (p[k] ?? 0) > 0).sort((a, b) => b[k]! - a[k]! || (b[k === 'gls' ? 'ast' : 'gls'] ?? 0) - (a[k === 'gls' ? 'ast' : 'gls'] ?? 0))[0];
  const g = top('gls'), a = top('ast');
  const link = (name: string) => (keys.has(playerKey(name)) ? <PlayerLink club={slug} k={playerKey(name)} season={past}>{name}</PlayerLink> : name);
  return (
    <div className="dx-wrap dx-stack">
      <section>
        <div className="dx-sechead"><h2>{t(`Squad, ${seasonName(season)}`, `นักเตะ ${seasonName(season)}`)}</h2></div>
        <Figures items={[
          { l: t('Players', 'จำนวนนักเตะ'), v: list.length || file?.players.length || DASH },
          { l: t('Average age', 'อายุเฉลี่ย'), v: n2(ages.length ? ages.reduce((x, y) => x + y, 0) / ages.length : null), sub: ages.length ? t(`From ${Math.min(...ages)} to ${Math.max(...ages)}`, `ตั้งแต่ ${Math.min(...ages)} ถึง ${Math.max(...ages)} ปี`) : undefined },
          { l: t('Wage bill a year', 'ค่าเหนื่อยต่อปี'), v: gbp(year, true), sub: week ? t(`${gbp(week)} a week, estimated`, `${gbp(week)} ต่อสัปดาห์ (ประมาณการ)`) : t('Wage estimates start in 2014/15', 'มีข้อมูลค่าเหนื่อยตั้งแต่ 2014/15') },
          roll?.summary?.grossTotalYearly && year && roll.summary.grossTotalYearly > year ? { l: t('With bonuses', 'รวมโบนัส'), v: gbp(roll.summary.grossTotalYearly, true), sub: t('A year', 'ต่อปี') } : null,
        ]} />
        <ul className="dx-list dx-tops">
          {earner && <li><span className="dx-list-a"><span className="dx-list-main"><small>{t('Highest wage', 'ค่าเหนื่อยสูงสุด')}</small><b>{link(earner.name)}</b></span><span className="dx-list-score">{gbp(earner.weeklyGross)}<small>{t('a week', 'ต่อสัปดาห์')}{week ? `, ${pc((earner.weeklyGross! / week) * 100)}` : ''}</small></span></span></li>}
          {g && <li><span className="dx-list-a"><span className="dx-list-main"><small>{t('Most goals', 'ดาวซัลโว')}, {groupName(group, t)}</small><b>{link(g.player)}</b></span><span className="dx-list-score">{g.gls}<small>{t(`${g.ast ?? 0} assists`, `${g.ast ?? 0} แอสซิสต์`)}</small></span></span></li>}
          {a && <li><span className="dx-list-a"><span className="dx-list-main"><small>{t('Most assists', 'แอสซิสต์สูงสุด')}, {groupName(group, t)}</small><b>{link(a.player)}</b></span><span className="dx-list-score">{a.ast}<small>{t(`${a.gls ?? 0} goals`, `${a.gls ?? 0} ประตู`)}</small></span></span></li>}
        </ul>
      </section>
      <Stats slug={slug} people={people} file={file} group={group} setGroup={setGroup} past={past} />
      {(list.length > 0 || ages.length > 0) && <Shape slug={slug} list={list} ages={ages} />}
      {list.length > 0 ? <Wages slug={slug} list={list} week={week} link={link} /> : (
        <section><h2>{t('Wages and contracts', 'ค่าเหนื่อยและสัญญา')}</h2><Missing>{season < '2014' ? t('Wage estimates are published from 2014/15 onwards.', 'มีข้อมูลค่าเหนื่อยประมาณการตั้งแต่ฤดูกาล 2014/15') : t('No wage estimates for this club in this season.', 'ไม่มีข้อมูลค่าเหนื่อยของสโมสรนี้ในฤดูกาลนี้')}</Missing></section>
      )}
      <Trend slug={slug} />
    </div>
  );
}

/* ---------- playing figures ---------- */

type Row = PlayerSeasonStats;
function Stats({ slug, people, file, group, setGroup, past }: { slug: string; people: Row[]; file: PlayersSeason | null; group: ReturnType<typeof useComp>[0]; setGroup: ReturnType<typeof useComp>[1]; past?: string }) {
  const { t } = useT();
  const { season } = useSeason();
  const { options, short } = usePos();
  const [pos, setPos] = useState('all');
  const [q, setQ] = useState('');
  const [rate, setRate] = useState(false);
  const shown = people.filter((p) => plays(p.pos, pos) && (!q.trim() || playerKey(p.player).includes(playerKey(q))));
  const n90 = (p: Row) => (p.nineties ? p.nineties : p.min ? p.min / 90 : null);
  const r = (k: 'gls' | 'ast' | 'gPlusA' | 'sh' | 'sot' | 'crdY' | 'crdR') => (p: Row) => { const v = p[k], n = n90(p); return v == null ? null : rate ? (n ? v / n : null) : v; };
  const dec = rate ? 2 : undefined;
  const top = Math.max(1, ...people.map((p) => p.min ?? 0));
  const cols: Col<Row>[] = [
    { k: 'pos', h: t('Position', 'ตำแหน่ง'), left: true, wide: true, v: (p) => p.pos, f: (p) => { const m = main(p.pos); return m ? short[m] : p.pos || DASH; } },
    { k: 'age', h: t('Age', 'อายุ'), v: (p) => p.age }, { k: 'mp', h: t('Matches', 'นัด'), v: (p) => p.mp }, { k: 'st', h: t('Starts', 'ตัวจริง'), v: (p) => p.starts },
    { k: 'min', h: t('Minutes', 'นาที'), v: (p) => p.min, f: (p) => <span className="dx-minbar" style={{ '--v': (p.min ?? 0) / top } as CSSProperties}>{p.min?.toLocaleString('en-GB') ?? DASH}</span> },
    { k: 'gls', h: t('Goals', 'ประตู'), v: r('gls'), dec, best: true }, { k: 'ast', h: t('Assists', 'แอสซิสต์'), v: r('ast'), dec, best: true }, { k: 'ga', h: t('Both', 'รวม'), full: t('Goals and assists', 'ประตูรวมแอสซิสต์'), v: r('gPlusA'), dec, best: true },
    { k: 'sh', h: t('Shots', 'ยิง'), v: r('sh'), dec }, { k: 'sot', h: t('On target', 'ตรงกรอบ'), v: r('sot'), dec }, { k: 'sp', h: t('On target %', 'ตรงกรอบ %'), v: (p) => p.sotPct, dec: 2, suf: '%' }, { k: 'gs', h: t('Goals per shot', 'ประตูต่อการยิง'), v: (p) => p.gPerSh, dec: 2 },
    { k: 'y', h: t('Yellow', 'เหลือง'), v: r('crdY'), dec }, { k: 'r', h: t('Red', 'แดง'), v: r('crdR'), dec },
    { k: 'c', h: t('Compare', 'เทียบ'), v: () => null, f: (p) => (main(p.pos) !== 'G' && season >= '2014' ? <Link className="dx-link" href={`/players-compare/?sa=${season}&a=${encodeURIComponent(`${slug}|${p.player}`)}`}>{t('Compare', 'เทียบ')}</Link> : DASH) },
  ];
  const has = (c: Col<Row>) => c.k === 'pos' || c.k === 'c' || people.some((p) => c.v(p) != null);
  return (
    <Figure level={2} title={t('Playing figures', 'สถิติการเล่น')} file={`${slug}-players-${season}`}>
      <div className="dx-ctrls">
        <CompTabs value={group} onChange={setGroup} has={(g) => g === 'all' || mergedPlayersForGroup(file?.byComp, g).length > 0} />
        <RateTabs per={rate} onChange={setRate} unit={t('Per 90 minutes', 'ต่อ 90 นาที')} />
        <Pills label={t('Position', 'ตำแหน่ง')} value={pos} onChange={setPos} options={options} />
        <SearchBox value={q} onChange={setQ} label={t('Find a player', 'ค้นหานักเตะ')} />
      </div>
      {!people.length ? <Missing>{group !== 'all' ? t(`Player figures are not split out for ${groupName(group, t)} in ${seasonName(season)}.`, `ไม่มีสถิตินักเตะแยกเฉพาะ${groupName(group, t)}ของ ${seasonName(season)}`) : t('No player figures for this season.', 'ไม่มีข้อมูลนักเตะของฤดูกาลนี้')}</Missing> : (
        <DataTable rows={shown} cols={cols.filter(has)} id={(p) => p.player} head={t('Player', 'นักเตะ')} name={(p) => <PlayerLink club={slug} k={playerKey(p.player)} season={past}>{p.player}</PlayerLink>} initial={{ k: 'min', dir: 1 }} />
      )}
    </Figure>
  );
}

/* ---------- age and position ---------- */

const BANDS: [string, number][] = [['19−', 19], ['20–23', 23], ['24–27', 27], ['28–31', 31], ['32+', 99]];
function Shape({ slug, list, ages }: { slug: string; list: SquadPlayer[]; ages: number[] }) {
  const { t } = useT();
  const { season } = useSeason();
  const { name } = usePos();
  const pos = (['G', 'D', 'M', 'F'] as P[]).map((k) => { const l = list.filter((p) => main(p.pos) === k); return { k, n: l.length, w: l.reduce((a, p) => a + (p.weeklyGross ?? 0), 0) }; });
  const paid = pos.reduce((a, p) => a + p.w, 0);
  const tier = [
    { k: 'y', name: t('23 and under', '23 ปีลงมา'), n: ages.filter((a) => a <= 23).length, color: 'var(--cl-zone)' },
    { k: 'p', name: t('24 to 29', '24 ถึง 29 ปี'), n: ages.filter((a) => a > 23 && a <= 29).length, color: 'var(--cl)' },
    { k: 'v', name: t('30 and over', '30 ปีขึ้นไป'), n: ages.filter((a) => a > 29).length, color: 'var(--el-zone)' },
  ];
  const band = BANDS.map(([, max], i) => ages.filter((a) => a <= max && a > (i ? BANDS[i - 1][1] : 0)).length);
  return (
    <section>
      <h2>{t('Age and positions', 'อายุและตำแหน่ง')}</h2>
      <div className="dx-grid2" style={{ marginTop: 22 }}>
        {paid > 0 && (
          <Figure title={t('Where the wages go', 'ค่าเหนื่อยแบ่งตามตำแหน่ง')} file={`${slug}-wage-share-${season}`} lede={t(`${gbp(paid)} a week for the players with a known wage.`, `${gbp(paid)} ต่อสัปดาห์ นับเฉพาะคนที่มีข้อมูล`)}>
            <Split parts={pos.map((p) => ({ k: p.k, name: name[p.k], v: p.w, color: TONE[p.k], show: gbp(p.w) }))} />
          </Figure>
        )}
        {list.length > 0 && <Figure title={t('Players by position', 'จำนวนตามตำแหน่ง')} file={`${slug}-positions-${season}`}><Split parts={pos.map((p) => ({ k: p.k, name: name[p.k], v: p.n, color: TONE[p.k] }))} /></Figure>}
        {ages.length > 0 && <Figure title={t('Young, prime, experienced', 'ดาวรุ่ง ช่วงพีค มากประสบการณ์')} file={`${slug}-ages-${season}`}><Split parts={tier.map((x) => ({ k: x.k, name: x.name, v: x.n, color: x.color }))} /></Figure>}
        {ages.length > 0 && <Figure labels title={t('Players in each age band', 'จำนวนในแต่ละช่วงอายุ')} file={`${slug}-age-bands-${season}`}>{(l) => <BarChart x={BANDS.map((b) => b[0])} h={230} labels={l} name={t('Players by age', 'จำนวนนักเตะตามอายุ')} series={[{ k: 'n', name: t('Players', 'นักเตะ'), color: 'var(--cl)', v: band }]} />}</Figure>}
      </div>
    </section>
  );
}

/* ---------- wages ---------- */

const year = (s: string | null | undefined) => { const m = /(\d{4})/.exec(s ?? ''); return m ? +m[1] : null; };
function Wages({ slug, list, week, link }: { slug: string; list: SquadPlayer[]; week: number | null; link: (n: string) => React.ReactNode }) {
  const { t } = useT();
  const { season } = useSeason();
  const { options, short } = usePos();
  const [pos, setPos] = useState('all');
  const [q, setQ] = useState('');
  const [ends, setEnds] = useState(false);
  const end = +season.slice(5);
  const known = list.reduce((a, p) => a + (p.weeklyGross ?? 0), 0);
  const base = Math.max(week ?? 0, known);
  const share = (p: SquadPlayer) => (p.weeklyGross != null && base ? (p.weeklyGross / base) * 100 : null);
  const soon = list.filter((p) => { const y = year(p.expires); return y != null && y <= end; });
  const shown = list.filter((p) => plays(p.pos, pos) && (!ends || soon.includes(p)) && (!q.trim() || playerKey(`${p.name} ${p.country ?? ''}`).includes(playerKey(q))));
  const years = [...new Set(list.map((p) => year(p.expires)).filter((y): y is number => y != null))].sort();
  const cols: Col<SquadPlayer>[] = [
    { k: 'pos', h: t('Position', 'ตำแหน่ง'), left: true, wide: true, v: (p) => p.pos, f: (p) => { const m = main(p.pos); return `${m ? short[m] : p.pos || DASH}${p.subPos ? ` (${p.subPos})` : ''}`; } },
    { k: 'age', h: t('Age', 'อายุ'), v: (p) => p.age }, { k: 'w', h: t('A week', 'ต่อสัปดาห์'), v: (p) => p.weeklyGross, f: (p) => gbp(p.weeklyGross), best: true }, { k: 'y', h: t('A year', 'ต่อปี'), v: (p) => p.yearlyGross, f: (p) => gbp(p.yearlyGross) },
    { k: 's', h: t('Share', 'สัดส่วน'), full: t('Share of the wage bill', 'สัดส่วนของค่าเหนื่อยทั้งทีม'), v: share, dec: 2, suf: '%' },
    { k: 'b', h: t('Bonus a year', 'โบนัสต่อปี'), v: (p) => p.bonusYearly, f: (p) => gbp(p.bonusYearly) },
    { k: 'sg', h: t('Signed', 'เซ็นเมื่อ'), left: true, v: (p) => p.signed }, { k: 'e', h: t('Contract to', 'สัญญาถึง'), v: (p) => year(p.expires), f: (p) => { const y = year(p.expires); return <span className={y == null ? undefined : y <= end ? 'dx-tone-down' : y === end + 1 ? 'dx-tone-mid' : undefined}>{p.expires ?? DASH}</span>; } },
    { k: 'st', h: t('Status', 'สถานะ'), left: true, v: (p) => (p.onLoan ? 'Loan' : p.status), f: (p) => (p.onLoan ? t('On loan', 'ยืมตัว') : p.status === 'Active' || !p.status ? t('In the squad', 'อยู่ในทีม') : p.status) },
  ];
  return (
    <section>
      <h2>{t('Wages and contracts', 'ค่าเหนื่อยและสัญญา')}</h2>
      <p className="dx-lede">{t('Capology estimates before tax, not official figures.', 'ตัวเลขประมาณการจาก Capology ก่อนหักภาษี ไม่ใช่ตัวเลขทางการ')}{soon.length > 0 ? ` ${t(`${soon.length} contracts end by ${end}.`, `มี ${soon.length} สัญญาที่หมดภายในปี ${end}`)}` : ''}</p>
      <div className="dx-grid2" style={{ marginTop: 22 }}>
        <Figure title={t('Highest paid', 'ค่าเหนื่อยสูงสุด')} file={`${slug}-wages-${season}`}>
          <HBars wide items={[...list].filter((p) => p.weeklyGross).sort((a, b) => b.weeklyGross! - a.weeklyGross!).slice(0, 10).map((p) => ({ k: p.name, name: link(p.name), v: p.weeklyGross, color: TONE[main(p.pos) ?? 'F'], show: gbp(p.weeklyGross) }))} />
        </Figure>
        <Figure labels title={t('When contracts end', 'สัญญาหมดปีไหน')} file={`${slug}-contracts-${season}`}>
          {(l) => (years.length ? <BarChart x={years.map(String)} labels={l} h={320} name={t('Contracts ending each year', 'จำนวนสัญญาที่หมดในแต่ละปี')} series={[{ k: 'n', name: t('Contracts', 'สัญญา'), color: 'var(--cl)', v: years.map((y) => list.filter((p) => year(p.expires) === y).length) }]} /> : <Missing>{t('Contract dates are not listed for this season.', 'ไม่มีข้อมูลวันหมดสัญญาของฤดูกาลนี้')}</Missing>)}
        </Figure>
      </div>
      <div className="dx-ctrls">
        <Pills label={t('Position', 'ตำแหน่ง')} value={pos} onChange={setPos} options={options} />
        <SearchBox value={q} onChange={setQ} label={t('Find a player or country', 'ค้นหานักเตะหรือประเทศ')} />
        {soon.length > 0 && <Check checked={ends} onChange={setEnds}>{t(`Contracts to ${end} only`, `เฉพาะสัญญาถึงปี ${end}`)}</Check>}
      </div>
      <DataTable rows={shown} cols={cols.filter((c) => ['pos', 'st'].includes(c.k) || list.some((p) => c.v(p) != null))} id={(p) => p.name} head={t('Player', 'นักเตะ')} initial={{ k: 'w', dir: 1 }}
        name={(p) => <>{link(p.name)}{p.country && <small className="dx-sub"> {p.country}</small>}</>} />
    </section>
  );
}

function Trend({ slug }: { slug: string }) {
  const { t } = useT();
  const { setSeason } = useSeason();
  const [f] = useFile(slug, loadClub);
  const rows = f.state === 'ok' ? f.data.wages.filter((w) => w.weekly) : [];
  if (rows.length < 2) return null;
  return (
    <Figure level={2} labels title={t('Wage bill over time', 'ค่าเหนื่อยรวมแต่ละฤดูกาล')} file={`${slug}-wage-trend`} lede={t('Weekly, in millions of pounds. Choose a season to open its squad.', 'ต่อสัปดาห์ หน่วยล้านปอนด์ กดเพื่อดูนักเตะของฤดูกาลนั้น')}>
      {(l) => <LineChart x={rows.map((r) => seasonName(r.season))} labels={l} zero onPick={(i) => setSeason(rows[i].season)} name={t('Weekly wage bill by season', 'ค่าเหนื่อยต่อสัปดาห์รายฤดูกาล')} show={(v) => `£${v.toFixed(2)}M`} series={[{ k: 'w', name: t('Wage bill', 'ค่าเหนื่อย'), color: 'var(--cl)', v: rows.map((r) => r.weekly! / 1e6) }]} />}
    </Figure>
  );
}

export const SquadPage = section('squad', Squad);
