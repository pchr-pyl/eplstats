'use client';

import { useMemo, useState } from 'react';
import { canonicalComp, compInGroup } from '@/lib/stats';
import type { CompGroup, MatchlogTable, MatchlogType, SeasonMatchlogs } from '@/lib/types';
import { fmtDate, kickoff, loadMatchlogs, useT } from '../../lib/client';
import { hasDetail } from '../../lib/league';
import { seasonName, useSeason } from '../../lib/season';
import type { Game } from '../../lib/types';
import { Crest, ResultMark, Tabs } from '../bits';
import { CompTabs, DASH, DataTable, Figure, Figures, Pills, n2, pc, per, plus, useComp, type Col } from '../kit';
import { useQuery } from '../../lib/client';
import {
  GameFilters, Opponent, VENUE, With, WithGames, compName, day, gameLink, groupName, inSeason, passes, tally, useGameFilter, useNames, useOppName,
} from './shared';
import { section } from './Section';

type Kind = 'results' | MatchlogType;

/** Fixtures, results and the three match-by-match stat logs of one season. */
function GamesView({ slug, first = 'results' }: { slug: string; first?: Kind }) {
  const { t } = useT();
  const [group, setGroup] = useComp();
  const [raw, setKind] = useQuery('log', first);
  const kind = (['results', 'shooting', 'keeper', 'misc'].includes(raw) ? raw : first) as Kind;
  const { season } = useSeason();
  return (
    <WithGames slug={slug}>
      {(all) => {
        const list = inSeason(all, season, group);
        return (
          <div className="dx-wrap dx-stack">
            <section>
              <div className="dx-sechead">
                <h2>{t(`Matches, ${seasonName(season)}`, `การแข่งขัน ${seasonName(season)}`)}</h2>
                <CompTabs value={group} onChange={setGroup} has={(g) => inSeason(all, season, g).length > 0} />
              </div>
              <Ribbon list={list} />
              <NextUp list={list} />
            </section>
            <section>
              <Pills<Kind>
                label={t('Log', 'ตารางข้อมูล')} value={kind} onChange={setKind}
                options={[
                  { v: 'results', label: t('Fixtures and results', 'โปรแกรมและผล') }, { v: 'shooting', label: t('Shooting', 'การยิง') },
                  { v: 'keeper', label: t('Goalkeeping', 'ผู้รักษาประตู') }, { v: 'misc', label: t('Fouls, cards and more', 'ฟาวล์ ใบ และอื่น ๆ') },
                ]}
              />
              {kind === 'results' ? <Results list={list} /> : <StatLog kind={kind} slug={slug} group={group} games={list} />}
            </section>
          </div>
        );
      }}
    </WithGames>
  );
}

function Ribbon({ list }: { list: Game[] }) {
  const { t } = useT();
  const s = tally(list);
  const left = list.length - s.mp;
  if (!list.length) return null;
  return (
    <Figures items={[
      { l: t('Won, drawn, lost', 'ชนะ เสมอ แพ้'), v: `${s.w}–${s.d}–${s.l}`, sub: t(`${s.mp} played${left ? `, ${left} to come` : ''}`, `แข่ง ${s.mp} นัด${left ? ` เหลือ ${left}` : ''}`) },
      { l: t('Win rate', 'อัตราชนะ'), v: pc(s.mp ? (s.w / s.mp) * 100 : null), sub: t(`${n2(per(s.pts, s.mp))} points a match`, `${n2(per(s.pts, s.mp))} แต้มต่อนัด`) },
      { l: t('Goals', 'ประตูได้เสีย'), v: s.mp ? `${s.gf}:${s.ga}` : DASH, sub: t(`${n2(per(s.gf, s.mp))} and ${n2(per(s.ga, s.mp))} a match`, `${n2(per(s.gf, s.mp))} และ ${n2(per(s.ga, s.mp))} ต่อนัด`) },
      s.xg != null
        ? { l: 'xG, xGA', v: `${n2(s.xg)}:${n2(s.xga)}`, sub: t(`${s.xgProvider} xG; goals minus xG ${plus(s.xgGf - s.xg)}, league, ${s.xgN} matches`, `xG จาก ${s.xgProvider}; ประตูลบ xG ${plus(s.xgGf - s.xg)} เฉพาะลีก ${s.xgN} นัด`) }
        : { l: t('Possession', 'ครองบอล'), v: pc(s.poss), sub: t('xG covers the league from 2014/15', 'xG มีเฉพาะในลีกตั้งแต่ 2014/15') },
      { l: t('Clean sheets', 'คลีนชีต'), v: s.mp ? s.cs : DASH, sub: t(`Did not score in ${s.fts}`, `ยิงไม่ได้ ${s.fts} นัด`) },
    ]} />
  );
}

function NextUp({ list }: { list: Game[] }) {
  const { lang, t } = useT();
  const name = useOppName();
  const m = list.find((x) => !x.result);
  if (!m) return null;
  const k = kickoff(m.date, m.time);
  return (
    <p className="dx-nextup">
      <span>{t('Next', 'นัดต่อไป')}</span><Crest slug={m.oppSlug} name={m.opponent} size={26} /><b>{name(m)}</b>
      <span>{VENUE(m.venue, t)}</span><span>{compName(m.competition, lang)}{m.round && !m.round.includes(m.competition) ? `, ${m.round}` : ''}</span>
      <span>{fmtDate(k.date, lang, { weekday: 'short', day: 'numeric', month: 'short' })}{k.time ? ` ${k.time}` : ''}</span>
    </p>
  );
}

function Results({ list }: { list: Game[] }) {
  const { lang, t } = useT();
  const filter = useGameFilter();
  const names = useNames();
  const [order, setOrder] = useState<'old' | 'new'>('old');
  const shown = list.filter((m) => passes(filter.f, { venue: m.venue, result: m.result, names: names(m) }));
  const rows = order === 'new' ? [...shown].reverse() : shown;
  return (
    <>
      <GameFilters state={filter} shown={shown.length} total={list.length}>
        <Tabs label={t('Order', 'ลำดับ')} value={order} onChange={setOrder} options={[{ v: 'old', label: t('Oldest first', 'เก่าไปใหม่') }, { v: 'new', label: t('Newest first', 'ใหม่ไปเก่า') }]} />
      </GameFilters>
      {!rows.length && <p className="dx-none">{t('No matches with these filters.', 'ไม่มีนัดตามตัวกรองนี้')}</p>}
      <ul className="dx-list dx-games">
        {rows.map((m) => {
          const k = kickoff(m.date, m.time);
          const mw = /Matchweek (\d+)/.exec(m.round ?? '')?.[1];
          const bits = [
            compName(m.competition, lang), mw ? t(`matchweek ${mw}`, `นัดที่ ${mw}`) : m.round && !m.round.includes(m.competition) ? m.round : null,
            m.attendance ? t(`${m.attendance.toLocaleString('en-GB')} watched`, `ผู้ชม ${m.attendance.toLocaleString('en-GB')}`) : null,
            m.formation ? `${m.formation}${m.oppFormation ? ` ${t('v', 'พบ')} ${m.oppFormation}` : ''}` : null,
            m.captain ? t(`captain ${m.captain}`, `กัปตัน ${m.captain}`) : null, m.referee ? t(`referee ${m.referee}`, `ผู้ตัดสิน ${m.referee}`) : null, m.notes,
          ].filter(Boolean).join(', ');
          return (
            <li key={`${m.date}${m.opponent}${m.competition}`}>
              {gameLink(m, (
                <>
                  <span className="dx-games-d"><b>{fmtDate(k.date, lang)}</b><small>{fmtDate(k.date, lang, { weekday: 'short' })}{k.time ? ` ${k.time}` : ''}</small></span>
                  {m.result ? <ResultMark r={m.result} /> : <span className="dx-res dx-res-none" aria-hidden />}
                  <span className="dx-list-main"><b><Opponent m={m} /></b><small>{VENUE(m.venue, t)}, {bits}</small></span>
                  <span className="dx-games-x">{m.possession != null && <small>{t('Possession', 'ครองบอล')} <b>{m.possession}%</b></small>}{m.xg != null && <small>xG <b>{n2(m.xg)}:{n2(m.xga)}</b></small>}</span>
                  <span className="dx-list-score">{m.result ? `${m.gf}–${m.ga}` : '–'}{m.gfPens != null && <small>{t('pens', 'จุดโทษ')} {m.gfPens}–{m.gaPens}</small>}</span>
                </>
              ), 'dx-list-a')}
            </li>
          );
        })}
      </ul>
      {list.length > 0 && !hasDetail(list[0].season) && <p className="dx-note">{t('Match reports are not available for 2000/01 to 2013/14, so these rows do not open.', 'ฤดูกาล 2000/01 ถึง 2013/14 ไม่มีรายงานการแข่งขัน จึงเปิดดูรายละเอียดไม่ได้')}</p>}
    </>
  );
}

const FULL: Record<string, [string, string]> = {
  Gls: ['Goals', 'ประตู'], Sh: ['Shots', 'ยิง'], SoT: ['On target', 'ตรงกรอบ'], 'SoT%': ['On target %', 'ตรงกรอบ %'], 'G/Sh': ['Goals per shot', 'ประตูต่อการยิง'], 'G/SoT': ['Goals per shot on target', 'ประตูต่อยิงตรงกรอบ'],
  PK: ['Penalties scored', 'จุดโทษเข้า'], PKatt: ['Penalties taken', 'ได้จุดโทษ'], SoTA: ['Shots on target faced', 'โดนยิงตรงกรอบ'], GA: ['Conceded', 'เสียประตู'], Saves: ['Saves', 'เซฟ'], 'Save%': ['Save %', 'เซฟ %'], CS: ['Clean sheet', 'คลีนชีต'],
  PKA: ['Penalties conceded', 'เสียจุดโทษ'], PKsv: ['Penalties saved', 'เซฟจุดโทษ'], PKm: ['Penalties missed by rivals', 'คู่แข่งยิงจุดโทษพลาด'],
  CrdY: ['Yellow cards', 'ใบเหลือง'], CrdR: ['Red cards', 'ใบแดง'], '2CrdY': ['Second yellows', 'เหลืองสอง'], Fls: ['Fouls', 'ฟาวล์'], Fld: ['Fouled', 'โดนฟาวล์'], Off: ['Offsides', 'ล้ำหน้า'], Crs: ['Crosses', 'ครอส'], Int: ['Interceptions', 'ตัดบอล'], TklW: ['Tackles won', 'แท็กเกิลสำเร็จ'],
  PKwon: ['Penalties won', 'เรียกจุดโทษ'], PKcon: ['Penalties given away', 'เสียจุดโทษ'], OG: ['Own goals', 'ทำเข้าประตูตัวเอง'],
};
const RATIO: Record<string, [string, string, number]> = { 'SoT%': ['SoT', 'Sh', 100], 'G/Sh': ['Gls', 'Sh', 1], 'G/SoT': ['Gls', 'SoT', 1], 'Save%': ['Saves', 'SoTA', 100] };

interface LogRow { id: string; date: string; comp: string; venue: string; result: string; gf: string; ga: string; opp: string; m: Game | undefined; v: Record<string, number | null> }
function readLog(table: MatchlogTable, group: CompGroup, games: Game[], against: boolean): { rows: LogRow[]; cols: string[] } {
  const at = (c: string) => table.columns.indexOf(c);
  const o = at('Opponent');
  const cols = table.columns.slice(o + 1).filter((c) => c !== 'Match Report');
  const flip = (r: string) => (r === 'W' ? 'L' : r === 'L' ? 'W' : r);
  const seat = (v: string) => (v === 'Home' ? 'Away' : v === 'Away' ? 'Home' : v);
  const rows = table.rows.filter((r) => /^\d{4}-/.test(r[at('Date')] ?? '') && compInGroup(r[at('Comp')] ?? '', group)).map((r, i): LogRow => {
    const date = r[at('Date')] ?? '', comp = canonicalComp(r[at('Comp')] ?? '');
    // fbref writes the "against" log from the opponent's side; show our result and venue in both.
    return {
      id: `${date}${i}`, date, comp, venue: against ? seat(r[at('Venue')] ?? '') : r[at('Venue')] ?? '', result: against ? flip(r[at('Result')] ?? '') : r[at('Result')] ?? '',
      gf: (against ? r[at('GA')] : r[at('GF')]) ?? '', ga: (against ? r[at('GF')] : r[at('GA')]) ?? '', opp: r[o] ?? '',
      m: games.find((g) => g.date === date && canonicalComp(g.competition) === comp),
      v: Object.fromEntries(cols.map((c, k) => { const x = parseFloat(r[o + 1 + k]); return [c, Number.isFinite(x) ? x : null]; })),
    };
  });
  return { rows, cols: cols.filter((c) => rows.some((r) => r.v[c] != null)) };
}
function totals(rows: LogRow[], cols: string[]): Record<string, number | null> {
  return Object.fromEntries(cols.map((c) => {
    const q = RATIO[c];
    if (q) {
      const u = rows.filter((r) => r.v[q[0]] != null && r.v[q[1]] != null);
      const a = u.reduce((x, r) => x + r.v[q[0]]!, 0), b = u.reduce((x, r) => x + r.v[q[1]]!, 0);
      return [c, b ? (a / b) * q[2] : null];
    }
    const u = rows.filter((r) => r.v[c] != null);
    return [c, u.length ? u.reduce((x, r) => x + r.v[c]!, 0) : null];
  }));
}

export function StatLog({ kind, slug, group, games, title }: { kind: MatchlogType; slug: string; group: CompGroup; games: Game[]; title?: string }) {
  const { season } = useSeason();
  return <With k={`${slug}|${season}`} get={loadMatchlogs}>{(logs: SeasonMatchlogs) => <LogView kind={kind} logs={logs} group={group} games={games} title={title} slug={slug} />}</With>;
}

function LogView({ kind, logs, group, games, title, slug }: { kind: MatchlogType; logs: SeasonMatchlogs; group: CompGroup; games: Game[]; title?: string; slug: string }) {
  const { lang, t } = useT();
  const { season } = useSeason();
  const filter = useGameFilter();
  const names = useNames();
  const [side, setSide] = useState<'for' | 'against'>('for');
  const table = logs[kind]?.[side];
  const { rows, cols } = useMemo(() => (table ? readLog(table, group, games, side === 'against') : { rows: [], cols: [] }), [table, group, games, side]);
  const shown = rows.filter((r) => passes(filter.f, { venue: r.venue, result: r.result, names: [r.opp, ...(r.m ? names(r.m) : [])] }));
  const sum = totals(shown, cols);
  const defs: Col<LogRow>[] = [
    { k: 'opp', h: t('Opponent', 'คู่แข่ง'), left: true, v: (r) => r.opp, f: (r) => (r.m ? gameLink(r.m, <Opponent m={r.m} />) : r.opp) },
    { k: 'comp', h: t('Competition', 'รายการ'), left: true, wide: true, v: (r) => compName(r.comp, lang) },
    { k: 'venue', h: t('Venue', 'สนาม'), left: true, wide: true, v: (r) => VENUE(r.venue || null, t) },
    { k: 'res', h: t('Score', 'สกอร์'), v: (r) => (r.result === 'W' ? 3 : r.result === 'D' ? 1 : 0), f: (r) => <span className="dx-inl dx-scorecell">{r.gf}–{r.ga} <ResultMark r={r.result} /></span> },
    ...cols.map((c): Col<LogRow> => ({ k: c, h: FULL[c] ? t(...FULL[c]) : c, v: (r) => r.v[c], dec: RATIO[c] ? 2 : undefined })),
  ];
  const f = (c: string) => (sum[c] == null ? DASH : RATIO[c] ? n2(sum[c]) : String(sum[c]));
  const avg = (c: string) => { const u = shown.filter((r) => r.v[c] != null); return sum[c] == null || !u.length ? null : sum[c]! / u.length; };
  const fig = (c: string) => ({ l: t(...FULL[c]), v: f(c), sub: avg(c) == null ? t('Not recorded', 'ไม่มีข้อมูล') : t(`${n2(avg(c))} a match`, `${n2(avg(c))} ต่อนัด`) });
  return (
    <>
      <GameFilters state={filter} shown={shown.length} total={rows.length}>
        <Tabs label={t('Side', 'ฝั่ง')} value={side} onChange={setSide} options={[{ v: 'for', label: t('This club', 'ทีมนี้') }, { v: 'against', label: t('Opponents', 'คู่แข่ง') }]} />
      </GameFilters>
      {kind === 'misc' && shown.length > 0 && <Figures items={['CrdY', 'CrdR', 'Fls', 'Fld', 'Off', 'Crs', 'Int', 'TklW'].map(fig)} />}
      {!cols.length ? <p className="dx-none">{t(`fbref has no figures of this kind for ${seasonName(season)}.`, `fbref ไม่มีข้อมูลชุดนี้ของฤดูกาล ${seasonName(season)}`)}</p> : (
        <Figure title={title ?? `${groupName(group, t)}, ${seasonName(season)}`} file={`${slug}-${kind}-${season}`}>
          <DataTable
            rows={shown} cols={defs} id={(r) => r.id} head={t('Date', 'วันที่')} name={(r) => day(r.date, lang)}
            total={shown.length ? [{ name: t('Total', 'รวม'), cells: { ...Object.fromEntries(cols.map((c) => [c, f(c)])), res: `${shown.filter((r) => r.result === 'W').length}–${shown.filter((r) => r.result === 'D').length}–${shown.filter((r) => r.result === 'L').length}` } }] : undefined}
          />
        </Figure>
      )}
      {cols.length > 0 && cols.length < (table?.columns.length ?? 0) - 11 && <p className="dx-note">{t('Columns with no figures for this season are left out.', 'คอลัมน์ที่ไม่มีข้อมูลในฤดูกาลนี้ถูกตัดออก')}</p>}
    </>
  );
}

function MiscView({ slug }: { slug: string }) {
  return <GamesView slug={slug} first="misc" />;
}

export const GamesPage = section('matches', GamesView);
export const MiscPage = section('matches', MiscView);
