'use client';

import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { fmtDate, loadGames, useFile, useT } from '../lib/client';
import { playerKey } from '../lib/key';
import { useSeason } from '../lib/season';
import { clubName, type matchHex } from '../lib/theme';
import type { Game, LineupMan, MatchFile, Side } from '../lib/types';
import { ClubLabel, Crest, MatchLink, PlayerLink, ResultMark, Tabs } from './bits';
import { LineChart } from './charts';
import { Opponent, VENUE, compName, day } from './club/shared';
import { DataTable, Duel, Figure, HBars, Missing, Pills, SearchBox, auto, n2, type Col, type DuelRow } from './kit';
import { Key, Marks, marksOf, shotBody, shotFrom, shotResult, shotsOf, type Shot } from './Pitch';

export interface MatchCtx { m: MatchFile; colors: Record<Side, CSSProperties>; hex: ReturnType<typeof matchHex>; names: Record<Side, string> }
export const SIDES: Side[] = ['home', 'away'];
const GOALS = ['goal', 'pen_goal', 'own_goal'];
const CARDS = ['yellow', 'second_yellow', 'red'];

/** Name that opens the player page when the club has one. */
export function Who({ m, side, name }: { m: MatchFile; side: Side; name: string }) {
  const { map, latest } = useSeason();
  const slug = m[side].slug;
  if (!slug || !map[slug]) return <>{name}</>;
  return <PlayerLink club={slug} k={playerKey(name)} season={m.season === latest ? undefined : m.season}>{name}</PlayerLink>;
}

export function Events({ m, colors, names }: MatchCtx) {
  const { t } = useT();
  const [f, setF] = useState('all');
  const word: Record<string, string> = {
    goal: t('Goal', 'ประตู'), pen_goal: t('Penalty scored', 'จุดโทษเข้า'), own_goal: t('Own goal', 'ทำเข้าประตูตัวเอง'), penalty_miss: t('Penalty missed', 'พลาดจุดโทษ'), pen_miss: t('Penalty missed', 'พลาดจุดโทษ'),
    yellow: t('Yellow card', 'ใบเหลือง'), second_yellow: t('Second yellow, sent off', 'เหลืองที่สอง ไล่ออก'), red: t('Red card', 'ใบแดง'), sub: t('Substitution', 'เปลี่ยนตัว'),
    penalty_shootout_goal: t('Shoot-out, scored', 'ดวลจุดโทษ เข้า'), penalty_shootout_miss: t('Shoot-out, missed', 'ดวลจุดโทษ พลาด'), becomes_gk: t('Went in goal', 'ลงเฝ้าเสาแทน'),
  };
  const list = [...m.events].sort((a, b) => a.sort - b.sort)
    .filter((e) => f === 'all' || (f === 'goals' ? GOALS.includes(e.type) || e.type.startsWith('pen') : f === 'cards' ? CARDS.includes(e.type) : e.type === 'sub'));
  const has = (l: (x: string) => boolean) => m.events.some((e) => l(e.type));
  return (
    <section>
      <div className="dx-sechead">
        <h2>{t('Events', 'เหตุการณ์')}</h2>
        <Pills label={t('Show', 'แสดง')} value={f} onChange={setF} options={[
          { v: 'all', label: t('Everything', 'ทั้งหมด') }, { v: 'goals', label: t('Goals', 'ประตู') }, { v: 'cards', label: t('Cards', 'ใบเหลืองแดง'), off: !has((x) => CARDS.includes(x)) }, { v: 'subs', label: t('Substitutions', 'เปลี่ยนตัว'), off: !has((x) => x === 'sub') },
        ]} />
      </div>
      {!list.length ? <Missing>{t('None recorded.', 'ไม่มีเหตุการณ์')}</Missing> : (
        <ol className="dx-evs">
          {list.map((e, i) => (
            <li key={`${f}${i}`} data-side={e.side} data-goal={GOALS.includes(e.type) || undefined} style={{ ...colors[e.side], '--k': Math.min(i, 16) } as CSSProperties}>
              <span className="dx-evs-m">{e.minute}&apos;</span>
              <span className="dx-evs-b">
                <small><i className={`dx-mk-${GOALS.includes(e.type) || e.type === 'penalty_shootout_goal' ? 'goal' : e.type === 'yellow' ? 'yellow' : CARDS.includes(e.type) ? 'red' : 'sub'}`} aria-hidden />{word[e.type] ?? e.type}<span className="dx-sr">, {names[e.side]}</span></small>
                {e.type === 'sub'
                  ? <span><b>{e.playerIn ? <Who m={m} side={e.side} name={e.playerIn} /> : '—'}</b> {t('for', 'แทน')} {e.playerOut ? <Who m={m} side={e.side} name={e.playerOut} /> : '—'}</span>
                  : <span><b>{e.player ? <Who m={m} side={e.side} name={e.player} /> : '—'}</b>{e.assist ? <>, {t('assist', 'แอสซิสต์')} <Who m={m} side={e.side} name={e.assist} /></> : null}</span>}
              </span>
              {(GOALS.includes(e.type) || e.type === 'penalty_shootout_goal') && e.score && <span className="dx-evs-s">{e.score.replace(':', '–')}</span>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function Teams({ m, colors, names }: MatchCtx) {
  const { t } = useT();
  const marks = marksOf(m);
  const any = SIDES.some((s) => m.lineups?.[s]?.xi.length || m.lineups?.[s]?.bench.length);
  const man = (s: Side, p: LineupMan) => (
    <li key={p.name}><span className="dx-num">{p.number || '–'}</span><span className="dx-list-main"><b className="dx-trunc"><Who m={m} side={s} name={p.name} /></b></span><Marks e={marks[s].get(p.name)} /></li>
  );
  return (
    <section>
      <h2>{t('Teams', 'รายชื่อผู้เล่น')}</h2>
      <div className="dx-two dx-gap-s">
        {SIDES.map((s) => (
          <div key={s} style={colors[s]} className="dx-team">
            <h3><Key style={colors[s]}>{names[s]}</Key></h3>
            <p className="dx-note">{[m[s].manager && `${t('Manager', 'ผู้จัดการทีม')} ${m[s].manager}`, m[s].captain && `${t('captain', 'กัปตัน')} ${m[s].captain}`, m[s].formation].filter(Boolean).join(', ')}</p>
            {m.lineups?.[s]?.xi.length ? (
              <>
                <h4>{t('Starting eleven', 'ตัวจริง')}</h4>
                <ul className="dx-men">{m.lineups[s].xi.map((p) => man(s, p))}</ul>
                <h4>{t('Bench', 'ตัวสำรอง')}</h4>
                <ul className="dx-men">{m.lineups[s].bench.map((p) => man(s, p))}</ul>
              </>
            ) : m.playerStats?.[s]?.rows.length ? (
              <><h4>{t('Players used', 'ผู้เล่นที่ลงสนาม')}</h4><ul className="dx-men">{m.playerStats[s].rows.map((r) => man(s, { name: r.player, number: r.shirtnumber }))}</ul></>
            ) : null}
          </div>
        ))}
      </div>
      {!any && <p className="dx-note">{t('Line-ups were not recorded for this match, so only the players who appeared are listed.', 'นัดนี้ไม่มีข้อมูลไลน์อัป จึงแสดงเฉพาะผู้เล่นที่ลงสนาม')}</p>}
    </section>
  );
}

export function ShotRace({ m, colors, hex, names }: MatchCtx) {
  const { t } = useT();
  const shots = useMemo(() => shotsOf(m).sort((a, b) => a.minute - b.minute), [m]);
  const [side, setSide] = useState<'all' | Side>('all');
  if (!shots.length) return null;
  const end = Math.max(90, ...shots.map((s) => s.minute));
  const run = (s: Side) => { let i = 0, sum = 0; const l = shots.filter((x) => x.side === s && !x.own); return Array.from({ length: end + 1 }, (_, k) => { while (i < l.length && l[i].minute <= k) sum += l[i++].xg ?? 0; return Math.round(sum * 100) / 100; }); };
  const list = shots.filter((s) => side === 'all' || s.side === side);
  const cols: Col<Shot & { i: number }>[] = [
    { k: 'p', h: t('Player', 'นักเตะ'), left: true, v: (s) => s.player, f: (s) => <b><Who m={m} side={s.side} name={s.player} /></b> },
    { k: 's', h: t('Club', 'สโมสร'), left: true, wide: true, v: (s) => names[s.side], f: (s) => <Key style={colors[s.side]}>{names[s.side]}</Key> },
    { k: 'r', h: t('Result', 'ผล'), left: true, v: (s) => shotResult(s, t), f: (s) => (s.goal || s.own ? <b>{shotResult(s, t)}</b> : shotResult(s, t)) },
    { k: 'f', h: t('From', 'จังหวะ'), left: true, wide: true, v: (s) => shotFrom(s, t) }, { k: 'b', h: t('With', 'ใช้'), left: true, wide: true, v: (s) => shotBody(s, t) },
    { k: 'x', h: 'xG', v: (s) => s.xg, dec: 2, best: true },
  ];
  const goals = shots.filter((s) => s.goal);
  const shotTotal = (s: Side) => Math.round(shots.filter((x) => x.side === s && !x.own).reduce((sum, x) => sum + (x.xg ?? 0), 0) * 100) / 100;
  const teamTotal = (s: Side) => m[s].xg;
  const fotmobXg = m.source === 'fotmob' || !!m.tactical?.sources?.xg || !!m.tactical?.sources?.fotmob;
  const teamSource = fotmobXg ? t('FotMob team stats', 'สถิติทีม FotMob') : m.shots?.length ? t('Understat team xG', 'xG ทีม Understat') : t('team stats', 'สถิติทีม');
  const shotSource = fotmobXg ? t('FotMob shot map', 'แผนที่ช็อต FotMob') : m.shots?.length ? t('Understat shots', 'ช็อต Understat') : t('shot map', 'แผนที่ช็อต');
  const totalsReady = SIDES.every((s) => Number.isFinite(teamTotal(s)));
  const totalsDiffer = totalsReady && SIDES.some((s) => Math.abs((teamTotal(s) ?? 0) - shotTotal(s)) >= 0.005);
  const fmtPair = (value: (s: Side) => number) => `${value('home')!.toFixed(2)} / ${value('away')!.toFixed(2)}`;
  const sourceNote = totalsReady
    ? `${t('Team xG', 'xG รวมทีม')} (${teamSource}) ${fmtPair((s) => teamTotal(s)!)}; ${t('shot-map sum', 'ผลรวมจากแผนที่ช็อต')} (${shotSource}) ${fmtPair(shotTotal)}.${totalsDiffer ? ` ${t('The team aggregate and shot-map sum differ; both are shown as reported.', 'ผลรวมทีมและผลรวมแผนที่ช็อตต่างกัน โดยแสดงค่าตามที่แต่ละแหล่งรายงาน')}` : ''}`
    : `${t('Cumulative xG from', 'xG สะสมจาก')} ${shotSource}.`;
  return (
    <section id="shots">
      <Figure level={2} title={t('Chances through the match', 'โอกาสสะสมตลอดเกม')} file={`${m.id}-xg`} lede={[goals.length ? `${t('Goals', 'ประตู')}: ${goals.map((g) => `${g.player} ${g.minute}'`).join(', ')}` : null, sourceNote].filter(Boolean).join(' · ')}>
        <LineChart x={Array.from({ length: end + 1 }, (_, i) => `${i}'`)} name={t('Running xG by minute', 'xG สะสมรายนาที')} dec={2} zero h={300}
          series={SIDES.map((s) => ({ k: s, name: `${names[s]} xG`, color: hex[s], v: run(s) }))} />
      </Figure>
      <Figure title={t('Every shot', 'การยิงทุกครั้ง')} file={`${m.id}-shots`} side={<Tabs label={t('Team', 'ทีม')} value={side} onChange={setSide} options={[{ v: 'all', label: t('Both', 'สองทีม') }, { v: 'home', label: names.home }, { v: 'away', label: names.away }]} />}>
        <DataTable rows={list.map((s, i) => ({ ...s, i }))} cols={cols} id={(s) => `${s.i}${s.side}`} head={t('Minute', 'นาที')} name={(s) => `${s.minute}'`} limit={10} />
      </Figure>
    </section>
  );
}

const num = (v: unknown) => { const x = parseFloat(String(v ?? '').replace(/,/g, '')); return Number.isFinite(x) ? x : null; };
const GROUPS: { en: string; th: string; rows: [string, string, string, ('pct' | 'dec' | 'low' | 'lowdec')?][] }[] = [
  { en: 'Main figures', th: 'ภาพรวม', rows: [['possession', 'Possession', 'ครองบอล', 'pct'], ['xg', 'xG', 'xG', 'dec'], ['shots', 'Shots', 'ยิง'], ['sot', 'On target', 'ยิงตรงกรอบ'], ['corners', 'Corners', 'เตะมุม']] },
  { en: 'Attack', th: 'เกมรุก', rows: [['touchesInOppBox', 'Touches in the box', 'สัมผัสบอลในกรอบเขตโทษ'], ['deep', 'Passes completed near the box', 'จ่ายสำเร็จใกล้กรอบเขตโทษ'], ['passAccuracy', 'Pass accuracy', 'จ่ายแม่นยำ', 'pct'], ['successfulDribbles', 'Dribbles completed', 'เลี้ยงผ่าน'], ['crosses', 'Crosses', 'ครอส'], ['touches', 'Touches', 'สัมผัสบอล'], ['offsides', 'Offsides', 'ล้ำหน้า', 'low']] },
  { en: 'Defence', th: 'เกมรับ', rows: [['saves', 'Saves', 'เซฟ'], ['tackles', 'Tackles', 'แท็กเกิล'], ['interceptions', 'Interceptions', 'ตัดบอล'], ['clearances', 'Clearances', 'เคลียร์บอล'], ['aerials', 'Aerials won', 'ชนะลูกกลางอากาศ'], ['duelsWon', 'Duels won', 'ชนะการดวล'], ['ppda', 'Passes allowed per defensive action', 'PPDA', 'lowdec']] },
  { en: 'Discipline', th: 'วินัย', rows: [['fouls', 'Fouls', 'ฟาวล์', 'low'], ['yellow', 'Yellow cards', 'ใบเหลือง', 'low'], ['red', 'Red cards', 'ใบแดง', 'low']] },
];
const FALL: Record<string, string> = { shots: 'totalShots', sot: 'shotsOnTarget' };

export function TeamStats({ m, hex, names }: MatchCtx) {
  const { t } = useT();
  const get = (k: string, s: Side) => {
    const v = num(m.teamStats?.[k]?.[s]) ?? num(m.tactical?.teamStats?.[FALL[k] ?? k]?.[s]);
    return v ?? (k === 'xg' ? num(m[s].xg) : null);
  };
  const groups = GROUPS.map((g) => ({
    ...g, list: g.rows.flatMap(([k, en, th, kind]): DuelRow[] => {
      const a = get(k, 'home'), b = get(k, 'away');
      if (a == null && b == null) return [];
      return [{ k, l: t(en, th), a, b, low: kind === 'low' || kind === 'lowdec', show: kind === 'pct' ? (v) => `${auto(v)}%` : kind === 'dec' || kind === 'lowdec' ? (v) => n2(v) : auto }];
    }),
  })).filter((g) => g.list.length);
  return (
    <section>
      <h2>{t('Team stats', 'สถิติทีม')}</h2>
      {!groups.length ? <Missing>{t('No team stats for this match.', 'นัดนี้ไม่มีสถิติทีม')}</Missing> : (
        <div className="dx-statgroups">
          {groups.map((g) => <div key={g.en}><h3>{t(g.en, g.th)}</h3><Duel rows={g.list} a={names.home} b={names.away} colors={[hex.home, hex.away]} /></div>)}
        </div>
      )}
      {groups.length > 0 && groups.length < 3 && <p className="dx-note">{t('fbref kept few team figures for this match. Only what exists is shown.', 'fbref มีสถิติทีมของนัดนี้น้อย จึงแสดงเท่าที่มี')}</p>}
    </section>
  );
}

const LEAD: [string, 'xg' | 'xa' | 'defActions', string, string][] = [['xg', 'xg', 'Most xG', 'xG สูงสุด'], ['xa', 'xa', 'Most xA', 'xA สูงสุด'], ['def', 'defActions', 'Most defensive actions', 'เกมรับมากที่สุด']];
export function Leaders({ m, hex }: MatchCtx) {
  const { t } = useT();
  const L = m.tactical?.leaders;
  const groups = LEAD.map(([k, f, en, th]) => ({ k, f, name: t(en, th), list: SIDES.flatMap((s) => (L?.[s]?.[f] ?? []).map((x) => ({ ...x, s }))).sort((a, b) => b.value - a.value).slice(0, 6) })).filter((g) => g.list.length);
  if (!groups.length) return null;
  return (
    <section>
      <h2>{t('Leading players', 'คนเด่นของนัดนี้')}</h2>
      <div className="dx-grid3 dx-gap-s">
        {groups.map((g) => (
          <div key={g.k}>
            <h3>{g.name}</h3>
            <HBars items={g.list.map((x) => ({ k: x.s + x.player, v: x.value, color: hex[x.s], name: <Who m={m} side={x.s} name={x.player} />, show: g.f === 'defActions' ? String(x.value) : n2(x.value) }))} />
          </div>
        ))}
      </div>
      {m.tactical?.leaders && <p className="dx-note">{t('Defensive actions are tackles, interceptions, clearances, recoveries and aerials won.', 'เกมรับนับแท็กเกิล ตัดบอล เคลียร์บอล เก็บบอลคืน และชนะลูกกลางอากาศ')}</p>}
    </section>
  );
}

const PCOL: Record<string, [string, string]> = {
  shirtnumber: ['No.', 'เบอร์'], position: ['Position', 'ตำแหน่ง'], minutes: ['Minutes', 'นาที'], goals: ['Goals', 'ประตู'], assists: ['Assists', 'แอสซิสต์'], pens_made: ['Penalties scored', 'จุดโทษเข้า'], pens_att: ['Penalties taken', 'ยิงจุดโทษ'],
  shots: ['Shots', 'ยิง'], shots_on_target: ['On target', 'ตรงกรอบ'], cards_yellow: ['Yellow', 'เหลือง'], cards_red: ['Red', 'แดง'], fouls: ['Fouls', 'ฟาวล์'], fouled: ['Fouled', 'โดนฟาวล์'], offsides: ['Offsides', 'ล้ำหน้า'], crosses: ['Crosses', 'ครอส'],
  tackles_won: ['Tackles won', 'แท็กเกิลสำเร็จ'], interceptions: ['Interceptions', 'ตัดบอล'], own_goals: ['Own goals', 'ทำเข้าประตูตัวเอง'], pens_won: ['Penalties won', 'เรียกจุดโทษ'], pens_conceded: ['Penalties conceded', 'เสียจุดโทษ'],
  xg: ['xG', 'xG'], xa: ['xA', 'xA'], key_passes: ['Key passes', 'คีย์พาส'], chances_created: ['Chances created', 'สร้างโอกาส'], touches: ['Touches', 'สัมผัสบอล'], saves: ['Saves', 'เซฟ'],
  gk_shots_on_target_against: ['On target faced', 'โดนยิงตรงกรอบ'], gk_goals_against: ['Conceded', 'เสียประตู'], gk_saves: ['Saves', 'เซฟ'], gk_save_pct: ['Save %', 'เซฟ %'], nationality: ['Country', 'สัญชาติ'], age: ['Age', 'อายุ'],
};
const TEXT = new Set(['position', 'nationality']);
type PRow = Record<string, string>;
export function PlayerTables({ m, names }: MatchCtx) {
  const { t } = useT();
  const [side, setSide] = useState<Side>('home');
  const [q, setQ] = useState('');
  const cols = (sheet: { columns: { stat: string; label: string }[]; rows: PRow[] }): Col<PRow>[] =>
    sheet.columns.filter((c) => c.stat !== 'player' && sheet.rows.some((r) => r[c.stat])).map((c) => ({
      k: c.stat, h: PCOL[c.stat] ? t(...PCOL[c.stat]) : c.label, left: TEXT.has(c.stat), wide: c.stat === 'nationality' || c.stat === 'age',
      v: (r) => { const v = r[c.stat]; if (v == null || v === '') return null; return TEXT.has(c.stat) ? v.replace(/^[a-z]+ /, '') : c.stat === 'age' ? num(v.split('-')[0]) : num(v); },
      dec: c.stat === 'xg' || c.stat === 'xa' || c.stat === 'gk_save_pct' ? 2 : undefined, best: ['goals', 'assists', 'shots', 'shots_on_target', 'xg', 'xa', 'key_passes', 'tackles_won', 'interceptions'].includes(c.stat),
    }));
  const p = m.playerStats?.[side], k = m.keepers?.[side];
  const rows = (p?.rows ?? []).filter((r) => r.player.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <section>
      <div className="dx-sechead">
        <h2>{t('Player figures', 'สถิติผู้เล่น')}</h2>
        <Tabs<Side> label={t('Team', 'ทีม')} value={side} onChange={setSide} options={SIDES.map((s) => ({ v: s, label: names[s] }))} />
      </div>
      {!p?.rows.length ? <Missing>{t('No player figures for this match.', 'นัดนี้ไม่มีสถิติผู้เล่น')}</Missing> : (
        <>
          <Figure title={t('Outfield and all players', 'ผู้เล่นทั้งหมด')} file={`${m.id}-${side}-players`} side={<SearchBox value={q} onChange={setQ} label={t('Find a player', 'ค้นหานักเตะ')} />}>
            <DataTable key={side} rows={rows} cols={cols(p)} id={(r) => r.player} head={t('Player', 'นักเตะ')} name={(r) => <Who m={m} side={side} name={r.player} />} />
          </Figure>
          {k?.rows.length ? (
            <Figure title={t('Goalkeepers', 'ผู้รักษาประตู')} file={`${m.id}-${side}-gk`}>
              <DataTable key={`${side}gk`} rows={k.rows} cols={cols(k)} id={(r) => r.player} head={t('Player', 'นักเตะ')} name={(r) => <Who m={m} side={side} name={r.player} />} />
            </Figure>
          ) : null}
          <p className="dx-note">{t('Columns nobody has a figure for are left out.', 'คอลัมน์ที่ไม่มีข้อมูลถูกตัดออก')}</p>
        </>
      )}
    </section>
  );
}

export function Before({ m, colors, names }: MatchCtx) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const list = (m.h2h ?? []).filter((h) => h.gf != null && h.ga != null);
  const tone = (d: number) => (d > 0 ? 'home' : d < 0 ? 'away' : null);
  const sum = { home: list.filter((h) => h.gf! > h.ga!).length, draw: list.filter((h) => h.gf === h.ga).length, away: list.filter((h) => h.gf! < h.ga!).length };
  const nm = (slug: string | null, alt: string) => (slug && map[slug] ? clubName(map[slug], lang, true) : alt);
  return (
    <section>
      <h2>{t('Earlier meetings', 'เคยพบกัน')}</h2>
      {!list.length ? <Missing>{t('No earlier meetings on record.', 'ไม่มีข้อมูลการพบกันก่อนหน้านี้')}</Missing> : (
        <>
          <p className="dx-lede">{t(`Last ${list.length}: ${names.home} won ${sum.home}, drawn ${sum.draw}, ${names.away} won ${sum.away}.`, `${list.length} นัดหลังสุด ${names.home} ชนะ ${sum.home} เสมอ ${sum.draw} ${names.away} ชนะ ${sum.away}`)}</p>
          <ul className="dx-list">
            {list.map((h) => {
              // the file counts goals from this match's home side, whoever hosted back then
              const flip = h.home !== m.home.slug;
              const [host, guest] = flip ? [m.away, m.home] : [m.home, m.away];
              const [x, y] = flip ? [h.ga, h.gf] : [h.gf, h.ga];
              const w = tone(h.gf! - h.ga!);
              const inner = (
                <>
                  <span className="dx-games-d"><b>{day(h.date, lang)}</b></span>
                  <span className="dx-list-main"><span className="dx-meet"><Crest slug={host.slug && map[host.slug] ? host.slug : null} name={host.name} size={22} />{nm(host.slug, host.name)} <b className="dx-h2hs" style={w ? colors[w as Side] : undefined}>{x}–{y}</b> {nm(guest.slug, guest.name)}<Crest slug={guest.slug && map[guest.slug] ? guest.slug : null} name={guest.name} size={22} /></span>{h.competition && <small>{compName(h.competition, lang)}</small>}</span>
                </>
              );
              return <li key={h.date}>{h.matchId ? <MatchLink id={h.matchId} className="dx-list-a">{inner}</MatchLink> : <span className="dx-list-a">{inner}</span>}</li>;
            })}
          </ul>
        </>
      )}
    </section>
  );
}

/** The match each club played before and after this one. */
export function Around({ m }: MatchCtx) {
  const { t } = useT();
  const { map } = useSeason();
  const sides = SIDES.filter((s) => m[s].slug && map[m[s].slug!]);
  return (
    <section>
      <h2>{t('Before and after', 'นัดก่อนหน้าและถัดไป')}</h2>
      <div className="dx-two dx-gap-s">{sides.map((s) => <Near key={s} slug={m[s].slug!} m={m} />)}</div>
    </section>
  );
}
function Near({ slug, m }: { slug: string; m: MatchFile }) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const [f] = useFile(slug, loadGames);
  const all = f.state === 'ok' ? [...f.data].sort((a, b) => a.date.localeCompare(b.date)) : [];
  const i = all.findIndex((g) => g.id === m.id);
  const at = i >= 0 ? i : all.findIndex((g) => g.date === m.date);
  const row = (g: Game | undefined, label: string): ReactNode => {
    if (!g) return null;
    const inner = <><span className="dx-games-d"><b>{label}</b><small>{fmtDate(g.date, lang)}</small></span>{g.result ? <ResultMark r={g.result} /> : <span className="dx-res dx-res-none" />}<span className="dx-list-main"><Opponent m={g} /><small>{VENUE(g.venue, t)}, {compName(g.competition, lang)}</small></span><span className="dx-list-score">{g.gf != null ? `${g.gf}–${g.ga}` : '–'}</span></>;
    return <li>{g.id ? <MatchLink id={g.id} className="dx-list-a">{inner}</MatchLink> : <span className="dx-list-a">{inner}</span>}</li>;
  };
  return (
    <div>
      <h3><ClubLabel club={map[slug]} size={26} /></h3>
      {f.state === 'loading' ? <Missing>{t('Loading data', 'กำลังโหลดข้อมูล')}</Missing> : <ul className="dx-list">{at > 0 && row(all[at - 1], t('Before', 'ก่อนหน้า'))}{at >= 0 && row(all[at + 1], t('After', 'ถัดไป'))}</ul>}
    </div>
  );
}
