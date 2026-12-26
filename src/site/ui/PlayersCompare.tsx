'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import {
  CAT_META, PLAYER_METRICS, FEATURED_MATCHUPS, PIZZA_METRICS, POS_LABELS, buildPlayerPool, detectArchetypes, findSimilarPlayers,
  formatDelta, formatMetricVal, profileOverlapScore, rankInPool, rawMetricVal,
  type CatId, type PlayerMetric, type PoolPlayer, type PcSeason, type PeerScope, type PosCode, type ViewMode,
} from '@/components/players-compare/types';
import { load, useFile, useFiles, useMedia, useQuery, useSeen, useT, writeQuery } from '../lib/client';
import { playerKey } from '../lib/key';
import { seasonName, useSeason } from '../lib/season';
import { clubName, kitSet } from '../lib/theme';
import { Crest, Notice, PlayerLink, Tabs } from './bits';
import { LineChart, Radar, Scatter, type Dot } from './charts';
import { DASH, DataTable, Duel, Figure, HBars, Missing, Pills, SearchBox, Select, ShareButton, Skeleton, Split, int, n2, pc, tint, type Col, type DuelRow } from './kit';
import { Sheet } from './Sheet';

/** Players of one season. Figures the source left empty stay empty instead of counting as zero. */
const loadPool = async (season: string): Promise<PoolPlayer[]> => {
  const d = await load<PcSeason>(`/data/players-compare/${season}.json`);
  const at = (c: string) => d.cols.indexOf(c);
  // a column filled for only a player or two cannot be compared
  const gone = new Set(['sh', 'sot', 'pk'].filter((c) => d.rows.filter((r) => r[at(c)] == null).length > d.rows.length / 2));
  const row = new Map(d.rows.map((r) => [`${r[at('club')]}|${r[at('player')]}`, r]));
  const needs: Record<string, string[]> = { sh: ['sh90', 'sotPct', 'gSh', 'sh'], sot: ['sot90', 'sotPct', 'gSot', 'sot'], pk: ['npg90', 'npg'] };
  return buildPlayerPool(d).map((p) => {
    const r = row.get(p.key);
    const v = { ...p.v }, tot = { ...p.tot };
    for (const [c, ks] of Object.entries(needs)) if (gone.has(c) || r?.[at(c)] == null) for (const k of ks) { if (k in v) v[k] = null; if (k in tot) tot[k] = null; }
    return { ...p, v, tot };
  });
};

type Side = 'a' | 'b';
const START: Record<Side, [string, string]> = { a: ['2025-2026', 'man-city|Erling Haaland'], b: ['2025-2026', 'man-utd|Bruno Fernandes'] };
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const pick = (pool: PoolPlayer[], key: string): PoolPlayer | undefined => {
  const name = key.split('|')[1];
  return pool.find((p) => p.key === key) ?? pool.filter((p) => p.name === name).sort((a, b) => b.min - a.min)[0] ?? [...pool].filter((p) => p.eligible).sort((a, b) => (b.v.ga90 ?? 0) - (a.v.ga90 ?? 0))[0];
};
const metric = (id: string) => PLAYER_METRICS.find((m) => m.id === id)!;
const HEAD = ['gls90', 'ast90', 'ga90', 'sh90', 'sotPct', 'min'];

export function PlayersCompare() {
  const { t } = useT();
  const [sa] = useQuery('sa', START.a[0]), [a] = useQuery('a', START.a[1]), [sb] = useQuery('sb', START.b[0]), [b] = useQuery('b', START.b[1]);
  const [pa, ra] = useFile(sa, loadPool);
  const [pb, rb] = useFile(sb, loadPool);
  if (pa.state === 'error' || pb.state === 'error') return <Notice title={t('These players could not be loaded', 'โหลดข้อมูลนักเตะไม่ได้')} action={<button type="button" className="dx-btn dx-btn-solid" onClick={() => { ra(); rb(); }}>{t('Try again', 'ลองใหม่')}</button>} />;
  if (pa.state === 'loading' || pb.state === 'loading') return <div className="dx-wrap dx-stack"><h1 className="dx-sr">{t('Compare players', 'เทียบนักเตะ')}</h1><Skeleton h={600} /></div>;
  const x = pick(pa.data, a), y = pick(pb.data, b);
  if (!x || !y) return <Notice title={t('No players in this season', 'ไม่มีนักเตะในฤดูกาลนี้')} />;
  return <Body a={x} b={y} sa={sa} sb={sb} poolA={pa.data} poolB={pb.data} />;
}

interface Pair { a: PoolPlayer; b: PoolPlayer; sa: string; sb: string; poolA: PoolPlayer[]; poolB: PoolPlayer[] }
interface Look { names: [string, string]; colors: [string, string]; scope: PeerScope }

function Body(p: Pair) {
  const { a, b, sa, sb, poolA, poolB } = p;
  const { lang, t } = useT();
  const { map } = useSeason();
  const [open, setOpen] = useState<Side | null>(null);
  const [sc, setSc] = useQuery('peers', '');
  const [tot, setTot] = useQuery('mode', '');
  const scope: PeerScope = sc === 'all' ? 'all' : 'pos';
  const mode: ViewMode = tot === 'totals' ? 'totals' : 'per90';
  const kits = kitSet([map[a.club], map[b.club]]) as [string, string];
  const same = a.name === b.name;
  // the same player in two seasons is told apart by the season
  const names: [string, string] = same ? [`${a.name} ${seasonName(sa)}`, `${b.name} ${seasonName(sb)}`] : [a.name, b.name];
  const look: Look = { names, colors: kits, scope };
  const put = (side: Side, season: string, key: string) => writeQuery({ [`s${side}`]: season, [side]: key });

  const ranks = PIZZA_METRICS.map((m) => ({ m, a: rankInPool(poolA, a, m, scope), b: rankInPool(poolB, b, m, scope) }));
  const wins = ranks.reduce((s, r) => (r.a.pct == null || r.b.pct == null ? s : { a: s.a + +(r.a.pct > r.b.pct), b: s.b + +(r.b.pct > r.a.pct), n: s.n + 1 }), { a: 0, b: 0, n: 0 });
  const like = profileOverlapScore(a, poolA, b, poolB, scope);
  const rows: DuelRow[] = HEAD.map((id) => {
    const m = metric(id), use = mode === 'totals' && m.totalId;
    return { k: id, l: use ? t(m.totalEn ?? m.en, m.totalTh ?? m.th) : t(m.en, m.th), a: rawMetricVal(m, a, mode), b: rawMetricVal(m, b, mode), show: (v) => (m.int || (use && m.totalInt) ? int(v) : m.unit ? pc(v) : n2(v)) };
  });
  const few = ([[a, names[0]], [b, names[1]]] as const).filter(([x]) => !x.eligible).map(([, n]) => n);
  const featured = FEATURED_MATCHUPS.map((f) => ({ v: f.id, label: t(f.en.replace(' vs ', ' v '), f.th.replace(' vs ', ' กับ ')) }));
  const active = FEATURED_MATCHUPS.find((f) => f.seasonA === sa && f.seasonB === sb && f.keyA === a.key && f.keyB === b.key)?.id ?? '';
  const sides = [{ s: 'a' as const, p: a, season: sa, pool: poolA }, { s: 'b' as const, p: b, season: sb, pool: poolB }];

  return (
    <>
      <section className="dx-lineup dx-versus">
        <h1>{t('Compare players', 'เทียบนักเตะ')}</h1>
        <div className="dx-lineup-row">
          {sides.map((x, i) => (
            <div key={x.s} style={{ ...tint(kits[i]), '--k': i } as CSSProperties}>
              <PlayerLink club={x.p.club} k={playerKey(x.p.name)} season={x.season}><Crest slug={x.p.club} size={60} /><b key={x.p.key}>{x.p.name}</b></PlayerLink>
              <span>{clubName(map[x.p.club], lang, true)}, {seasonName(x.season)}. {t(POS_LABELS[x.p.pos].en, POS_LABELS[x.p.pos].th)}{x.p.age != null && t(`, age ${x.p.age}`, ` อายุ ${x.p.age}`)}</span>
              <button type="button" onClick={() => setOpen(x.s)}>{t('Change player', 'เปลี่ยนนักเตะ')}</button>
            </div>
          ))}
        </div>
      </section>
      <Picker key={open ?? 'none'} side={open} season={open === 'b' ? sb : sa} other={open === 'b' ? sa : sb} now={open === 'b' ? b.key : a.key} onClose={() => setOpen(null)} onPick={(season, key) => { if (open) put(open, season, key); setOpen(null); }} />

      <div className="dx-wrap dx-stack">
        <section>
          <div className="dx-ctrls">
            <Pills label={t('Suggested pairs', 'คู่แนะนำ')} value={active} options={featured} onChange={(v) => { const f = FEATURED_MATCHUPS.find((x) => x.id === v)!; writeQuery({ sa: f.seasonA, a: f.keyA, sb: f.seasonB, b: f.keyB }); }} />
            <button type="button" className="dx-btn" onClick={() => writeQuery({ sa: sb, a: b.key, sb: sa, b: a.key })}><ArrowLeftRight size={17} aria-hidden />{t('Swap sides', 'สลับข้าง')}</button>
            {sa !== sb && <button type="button" className="dx-btn" onClick={() => writeQuery({ sb: sa })}>{t(`Put both in ${seasonName(sa)}`, `ใช้ฤดูกาล ${seasonName(sa)} ทั้งคู่`)}</button>}
            <ShareButton />
          </div>
        </section>

        <section className="dx-versus-top">
          <div>
            <div className="dx-sechead"><h2>{t('Head to head', 'ตัวต่อตัว')}</h2><Tabs label={t('Values', 'ค่าที่แสดง')} value={mode} onChange={(v) => setTot(v === 'totals' ? 'totals' : '')} options={[{ v: 'per90', label: t('Per 90 minutes', 'ต่อ 90 นาที') }, { v: 'totals', label: t('Season totals', 'ยอดรวม') }]} /></div>
            <Duel a={names[0]} b={names[1]} colors={kits} rows={rows} />
          </div>
          <div>
            <h2>{t('In short', 'สรุป')}</h2>
            <p className="dx-versus-say">
              {wins.a === wins.b ? t(`Level: each ranks higher in ${wins.a} of ${wins.n} measures.`, `สูสี เด่นกว่ากันคนละ ${wins.a} จาก ${wins.n} ด้าน`)
                : t(`${wins.a > wins.b ? names[0] : names[1]} ranks higher in ${Math.max(wins.a, wins.b)} of ${wins.n} measures.`, `${wins.a > wins.b ? names[0] : names[1]} เด่นกว่า ${Math.max(wins.a, wins.b)} จาก ${wins.n} ด้าน`)}{' '}
              {t(`Their profiles are ${like}% alike.`, `สไตล์คล้ายกัน ${like}%`)}
            </p>
            <dl className="dx-versus-type">
              {sides.map((x, i) => <div key={x.s} style={tint(kits[i])}><dt>{names[i]}</dt><dd>{detectArchetypes(x.p, x.pool).map((y) => (lang === 'th' ? y.th : `${y.en[0]}${y.en.slice(1).toLowerCase()}`)).join(', ')}</dd></div>)}
            </dl>
            {few.length > 0 && <p className="dx-note">{t(`${few.join(' and ')} played under 30% of the minutes of the club's most used player, so the rates can swing a lot.`, `${few.join(' และ ')} ลงเล่นไม่ถึง 30% ของคนที่เล่นมากสุดในทีม ค่าเฉลี่ยจึงแกว่งได้มาก`)}</p>}
          </div>
        </section>

        <Profile {...p} {...look} ranks={ranks} setScope={(v) => setSc(v === 'all' ? 'all' : '')} />
        <Output {...p} {...look} />
        <LeagueMap key={`${sa}|${sb}`} {...p} {...look} put={put} />
        <AllFigures {...p} {...look} mode={mode} />
        <Career {...p} {...look} />
        <Alike {...p} {...look} put={put} />
        <p className="dx-note">{t('League matches only. Goalkeepers are not included. Ranks count players with at least 30% of the minutes of their club\'s most used player.', 'นับเฉพาะพรีเมียร์ลีก ไม่รวมผู้รักษาประตู การจัดอันดับนับเฉพาะคนที่ลงเล่นอย่างน้อย 30% ของคนที่เล่นมากสุดในทีม')}</p>
      </div>
    </>
  );
}

/* ---------- choosing a player ---------- */

function Picker({ side, season, other, now, onClose, onPick }: { side: Side | null; season: string; other: string; now: string; onClose: () => void; onPick: (season: string, key: string) => void }) {
  const { lang, t } = useT();
  const { map, seasons } = useSeason();
  const [s, setS] = useState(season);
  const [q, setQ] = useState('');
  const [pos, setPos] = useState<'all' | PosCode>('all');
  const [f, retry] = useFile(side ? s : null, loadPool);
  const list = f.state === 'ok' ? f.data
    .filter((p) => (pos === 'all' || p.pos === pos) && (!q.trim() || [p.name, map[p.club]?.name, map[p.club]?.short, map[p.club]?.th].some((x) => x && fold(x).includes(fold(q.trim())))))
    .sort((a, b) => +b.eligible - +a.eligible || (b.tot.ga ?? 0) - (a.tot.ga ?? 0) || b.min - a.min) : [];
  return (
    <Sheet open={!!side} onClose={onClose} side title={t('Choose a player', 'เลือกนักเตะ')}>
      <div className="dx-pick">
        <Select label={t('Season', 'ฤดูกาล')} value={s} onChange={setS} options={[...seasons].filter((x) => x >= '2014').sort().reverse().map((x) => ({ v: x, label: seasonName(x) }))} />
        {s !== other && <button type="button" className="dx-btn" onClick={() => setS(other)}>{t(`Use ${seasonName(other)}`, `ใช้ ${seasonName(other)}`)}</button>}
        <SearchBox value={q} onChange={setQ} label={t('Player or club', 'ชื่อนักเตะหรือสโมสร')} />
        <Tabs label={t('Position', 'ตำแหน่ง')} value={pos} onChange={setPos} options={[{ v: 'all', label: t('All', 'ทั้งหมด') }, { v: 'FW', label: t('Forwards', 'กองหน้า') }, { v: 'MF', label: t('Midfield', 'กองกลาง') }, { v: 'DF', label: t('Defence', 'กองหลัง') }]} />
        {f.state === 'loading' && <Skeleton h={300} />}
        {f.state === 'error' && <button type="button" className="dx-btn" onClick={retry}>{t('Could not load. Try again', 'โหลดไม่ได้ ลองใหม่')}</button>}
        {f.state === 'ok' && !list.length && <Missing>{t('No player matches. Try another spelling or season.', 'ไม่พบนักเตะ ลองสะกดแบบอื่นหรือเปลี่ยนฤดูกาล')}</Missing>}
        <ul>
          {list.slice(0, 70).map((p) => (
            <li key={p.key}>
              <button type="button" aria-pressed={p.key === now && s === season} onClick={() => onPick(s, p.key)}>
                <Crest slug={p.club} size={28} />
                <span><b>{p.name}</b><small>{clubName(map[p.club], lang, true)}, {t(`${int(p.min)} minutes`, `${int(p.min)} นาที`)}</small></span>
                <small>{t(`${p.gls} goals, ${p.ast} assists`, `${p.gls} ประตู ${p.ast} แอสซิสต์`)}</small>
              </button>
            </li>
          ))}
        </ul>
        {list.length > 70 && <p className="dx-note">{t(`First 70 of ${list.length}. Search to narrow the list.`, `แสดง 70 จาก ${list.length} คน พิมพ์ค้นหาเพื่อกรอง`)}</p>}
      </div>
    </Sheet>
  );
}

/* ---------- profile against peers ---------- */

type Ranked = { m: PlayerMetric; a: ReturnType<typeof rankInPool>; b: ReturnType<typeof rankInPool> };

function Profile({ a, b, sa, sb, names, colors, scope, ranks, setScope }: Pair & Look & { ranks: Ranked[]; setScope: (v: PeerScope) => void }) {
  const { t } = useT();
  const [form, setForm] = useQuery('shape', '');
  const seen = useSeen<HTMLUListElement>();
  const axes = ranks.map((r) => t(r.m.shortEn, r.m.shortTh));
  const both = ranks.filter((r) => r.a.pct != null && r.b.pct != null).map((r) => ({ ...r, gap: r.a.pct! - r.b.pct! })).sort((x, y) => Math.abs(y.gap) - Math.abs(x.gap));
  const lead = both[0];
  const near = [...both].reverse().slice(0, 2);
  const peers = (p: PoolPlayer, s: string) => (scope === 'all' ? t(`outfield players in ${seasonName(s)}`, `ผู้เล่นทุกตำแหน่งใน ${seasonName(s)}`) : t(`${POS_LABELS[p.pos].en.toLowerCase()}s in ${seasonName(s)}`, `${POS_LABELS[p.pos].th}ใน ${seasonName(s)}`));
  return (
    <section>
      <div className="dx-sechead">
        <h2>{t('How they rank among their peers', 'เทียบกับเพื่อนร่วมลีก')}</h2>
        <Tabs label={t('Compared with', 'เทียบกับ')} value={scope} onChange={setScope} options={[{ v: 'pos', label: t('Same position', 'ตำแหน่งเดียวกัน') }, { v: 'all', label: t('All positions', 'ทุกตำแหน่ง') }]} />
      </div>
      <p className="dx-lede">{t(`99 is the best. ${names[0]} is measured against ${peers(a, sa)}, ${names[1]} against ${peers(b, sb)}.`, `99 คือดีที่สุด ${names[0]} เทียบกับ${peers(a, sa)} ส่วน ${names[1]} เทียบกับ${peers(b, sb)}`)}</p>
      <div className="dx-versus-pro">
        <Figure title={t('Shape', 'รูปทรง')} file="players-shape" legend={names.map((label, i) => ({ label, color: colors[i] }))}
          side={<Pills label={t('Chart', 'กราฟ')} value={form === 'split' ? 'split' : 'one'} onChange={(v) => setForm(v === 'split' ? 'split' : '')} options={[{ v: 'one', label: t('Together', 'ซ้อนกัน') }, { v: 'split', label: t('Apart', 'แยกกัน') }]} />}>
          {form === 'split'
            ? <div className="dx-pies">{(['a', 'b'] as const).map((k, i) => <Pie key={k} axes={axes} v={ranks.map((r) => r[k].pct)} color={colors[i]} name={names[i]} />)}</div>
            : <><Radar axes={axes} size={520} name={t('Percentile ranks', 'อันดับเปอร์เซ็นไทล์')} shapes={[{ k: 'a', name: names[0], color: colors[0], v: ranks.map((r) => r.a.pct) }, { k: 'b', name: names[1], color: colors[1], v: ranks.map((r) => r.b.pct) }]} />
              <ul className="dx-keys">{names.map((n, i) => <li key={n} style={tint(colors[i])}><i aria-hidden />{n}</li>)}</ul></>}
        </Figure>
        <Figure title={t('Where they differ', 'จุดที่ต่างกัน')} file="players-gaps" legend={names.map((label, i) => ({ label, color: colors[i] }))}
          lede={lead && t(`Widest gap: ${lead.m.en.toLowerCase()}, ${Math.abs(lead.gap)} points. Closest: ${near.map((r) => r.m.en.toLowerCase()).join(' and ')}.`, `ต่างสุด ${lead.m.th} ${Math.abs(lead.gap)} คะแนน ใกล้กันสุด ${near.map((r) => r.m.th).join(' และ ')}`)}>
          {both.length ? (
            <ul className="dx-gaps" ref={seen}>
              {both.map((r, i) => (
                <li key={r.m.id} style={{ '--k': i, '--a': r.a.pct! / 100, '--b': r.b.pct! / 100 } as CSSProperties}>
                  <span>{t(r.m.en, r.m.th)}</span>
                  <b data-lead={r.gap > 0 || undefined}>{r.a.pct}</b>
                  <span className="dx-gaps-t" aria-hidden><i style={tint(r.gap >= 0 ? colors[0] : colors[1])} /><em style={tint(colors[0])} data-s="a" /><em style={tint(colors[1])} data-s="b" /></span>
                  <b data-lead={r.gap < 0 || undefined}>{r.b.pct}</b>
                </li>
              ))}
            </ul>
          ) : <Missing>{t('Not enough recorded figures to rank these two.', 'ข้อมูลไม่พอจัดอันดับทั้งคู่')}</Missing>}
        </Figure>
      </div>
      {ranks.some((r) => r.a.pct == null || r.b.pct == null) && <p className="dx-note">{t('Some measures are missing because the source did not record them that season.', 'บางด้านว่างเพราะแหล่งข้อมูลไม่ได้บันทึกในฤดูกาลนั้น')}</p>}
    </section>
  );
}

/** One slice per measure; the longer the slice, the higher the rank. */
function Pie({ axes, v, color, name }: { axes: string[]; v: (number | null)[]; color: string; name: string }) {
  const seen = useSeen<SVGSVGElement>();
  const n = axes.length, C = 210, R0 = 26, R = 134;
  const at = (a: number, r: number) => `${(C + Math.cos(a) * r).toFixed(1)} ${(C + Math.sin(a) * r).toFixed(1)}`;
  return (
    <figure style={tint(color)}>
      <svg ref={seen} className="dx-pie" viewBox="0 0 420 420" role="img" aria-label={`${name}: ${axes.map((x, i) => `${x} ${v[i] ?? DASH}`).join(', ')}`}>
        {axes.map((x, i) => {
          const a0 = (i / n) * Math.PI * 2 - Math.PI / 2 - Math.PI / n + 0.02, a1 = a0 + (Math.PI * 2) / n - 0.04, m = (a0 + a1) / 2;
          const wedge = (r: number) => `M${at(a0, R0)}L${at(a0, r)}A${r} ${r} 0 0 1 ${at(a1, r)}L${at(a1, R0)}A${R0} ${R0} 0 0 0 ${at(a0, R0)}Z`;
          const r = R0 + ((v[i] ?? 0) / 99) * (R - R0);
          const lx = C + Math.cos(m) * 150, ly = C + Math.sin(m) * 150;
          return (
            <g key={x}>
              <path d={wedge(R)} className="dx-pie-0" />
              {v[i] != null && <path d={wedge(r)} className="dx-pie-1" style={{ '--k': i } as CSSProperties} />}
              <text x={lx} y={ly - 2} textAnchor={Math.abs(lx - C) < 14 ? 'middle' : lx > C ? 'start' : 'end'} className="dx-axn"><tspan x={lx}>{x}</tspan><tspan x={lx} dy="17" className="dx-pie-v">{v[i] ?? DASH}</tspan></text>
            </g>
          );
        })}
      </svg>
      <figcaption>{name}</figcaption>
    </figure>
  );
}

/* ---------- goals, assists and shots ---------- */

function Output({ a, b, names, colors }: Pair & Look) {
  const { t } = useT();
  const two = [a, b];
  return (
    <section>
      <h2>{t('Goals and how they came', 'ประตูและที่มา')}</h2>
      <div className="dx-grid2 dx-gap-s">
        {two.map((p, i) => {
          const pens = p.v.npg90 != null;
          const hasSh = p.tot.sh != null && p.tot.sot != null;
          return (
            <Figure key={i} title={names[i]} file={`output-${playerKey(p.name)}`} lede={t(`${p.gls} goals and ${p.ast} assists in ${p.mp} matches${pens && p.pkatt ? `, ${p.pk} of ${p.pkatt} penalties scored` : ''}.`, `${p.gls} ประตู ${p.ast} แอสซิสต์ จาก ${p.mp} นัด${pens && p.pkatt ? ` ยิงจุดโทษเข้า ${p.pk} จาก ${p.pkatt}` : ''}`)}>
              {p.gls + p.ast > 0
                ? <Split parts={[{ k: 'o', name: pens ? t('Open play and set pieces', 'ประตูไม่รวมจุดโทษ') : t('Goals', 'ประตู'), v: pens ? p.gls - p.pk : p.gls, color: colors[i] }, ...(pens && p.pk ? [{ k: 'p', name: t('Penalties', 'จุดโทษ'), v: p.pk, color: 'var(--ink-2)' }] : []), { k: 'a', name: t('Assists', 'แอสซิสต์'), v: p.ast, color: 'var(--drew)' }]} />
                : <Missing>{t('No goals or assists.', 'ยังไม่มีประตูหรือแอสซิสต์')}</Missing>}
              {hasSh ? (
                <HBars items={[
                  { k: 'sh', name: t('Shots', 'ยิง'), v: p.sh, color: colors[i] },
                  { k: 'sot', name: t('On target', 'ตรงกรอบ'), v: p.sot, color: colors[i], sub: p.sh ? t(`${pc((p.sot / p.sh) * 100)} of shots`, `${pc((p.sot / p.sh) * 100)} ของการยิง`) : undefined },
                  { k: 'g', name: t('Goals', 'ประตู'), v: p.gls, color: colors[i], sub: p.sh ? t(`${pc((p.gls / p.sh) * 100)} of shots`, `${pc((p.gls / p.sh) * 100)} ของการยิง`) : undefined },
                ]} max={Math.max(a.sh, b.sh, 1)} />
              ) : <Missing>{t('Shots were not recorded for players this season.', 'ฤดูกาลนี้ไม่มีข้อมูลการยิงรายคน')}</Missing>}
            </Figure>
          );
        })}
      </div>
    </section>
  );
}

/* ---------- the whole league ---------- */

const MAPS = [
  { v: 'output', x: 'gls90', y: 'ast90', en: 'Goals and assists', th: 'ยิงและจ่าย', c: [['Mostly creates', 'เน้นจ่าย'], ['Scores and creates', 'ทั้งยิงทั้งจ่าย'], ['Little of either', 'ไม่เด่นทั้งคู่'], ['Mostly scores', 'เน้นยิง']] },
  { v: 'clinical', x: 'sh90', y: 'gSh', en: 'Finishing', th: 'ความคม', c: [['Few shots, scores often', 'ยิงน้อยแต่คม'], ['Many shots, scores often', 'ยิงเยอะและคม'], ['Few shots, scores rarely', 'ยิงน้อยไม่คม'], ['Many shots, scores rarely', 'ยิงเยอะแต่ไม่คม']] },
  { v: 'accuracy', x: 'sh90', y: 'sotPct', en: 'Accuracy', th: 'ความแม่น', c: [['Few shots, on target', 'ยิงน้อยแต่แม่น'], ['Many shots, on target', 'ยิงเยอะและแม่น'], ['Few shots, off target', 'ยิงน้อยไม่แม่น'], ['Many shots, off target', 'ยิงเยอะไม่แม่น']] },
  { v: 'reliance', x: 'share', y: 'ga90', en: 'Minutes and output', th: 'เวลาเล่นกับผลงาน', c: [['Productive in few minutes', 'เล่นน้อยแต่ได้ผล'], ['Productive every week', 'ตัวหลักที่ได้ผล'], ['Little of either', 'ไม่เด่นทั้งคู่'], ['Plays a lot, scores little', 'เล่นเยอะผลงานน้อย']] },
] as const;

function LeagueMap({ a, b, sa, sb, poolA, poolB, names, colors, scope, put }: Pair & Look & { put: (s: Side, season: string, key: string) => void }) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const [m, setM] = useQuery('map', '');
  const [side, setSide] = useState<Side>('a');
  const [name, setName] = useState('');
  const cur = MAPS.find((x) => x.v === m) ?? MAPS[0];
  const mx = metric(cur.x), my = metric(cur.y);
  const me = side === 'a' ? a : b, season = side === 'a' ? sa : sb, pool = side === 'a' ? poolA : poolB;
  const other = side === 'a' ? b : a;
  const near = pool.filter((p) => (p.eligible || p.key === me.key) && (scope === 'all' || p.pos === me.pos || p.key === other.key) && p.v[cur.x] != null && p.v[cur.y] != null);
  const avg = (k: string) => near.reduce((s, p) => s + p.v[k]!, 0) / (near.length || 1);
  const fx = (d: PlayerMetric) => (v: number) => (d.unit ? pc(v) : n2(v));
  const shownB = sa === sb;
  const dots: Dot[] = near.map((p) => {
    const mine = side === 'a' ? 0 : 1;
    const i = p.key === me.key ? mine : shownB && p.key === other.key ? 1 - mine : null;
    return { k: p.key, x: p.v[cur.x]!, y: p.v[cur.y]!, name: `${p.name}, ${clubName(map[p.club], lang, true)}`, color: i == null ? 'var(--drew)' : colors[i as 0 | 1], big: i != null, dim: i == null };
  });
  const hit = near.find((p) => fold(p.name) === fold(name));
  return (
    <section>
      <div className="dx-sechead"><h2>{t('Against the whole league', 'เทียบกับทั้งลีก')}</h2><Pills label={t('Map', 'แผนที่')} value={cur.v} onChange={(v) => setM(v === 'output' ? '' : v)} options={MAPS.map((x) => ({ v: x.v, label: t(x.en, x.th) }))} /></div>
      <div className="dx-ctrls">
        <Tabs label={t('Season and side to change', 'ฤดูกาลและฝั่งที่จะเปลี่ยน')} value={side} onChange={setSide} options={[{ v: 'a', label: t(`Replace ${names[0].split(' ').at(-1)}`, `แทนที่ ${names[0].split(' ').at(-1)}`) }, { v: 'b', label: t(`Replace ${names[1].split(' ').at(-1)}`, `แทนที่ ${names[1].split(' ').at(-1)}`) }]} />
        <label className="dx-field-l"><span>{t('Find a player on the map', 'หานักเตะในแผนที่')}</span>
          <input className="dx-input" list="dx-map-names" value={name} onChange={(e) => setName(e.target.value)} />
          <datalist id="dx-map-names">{near.map((p) => <option key={p.key} value={p.name} />)}</datalist>
        </label>
        {hit && <button type="button" className="dx-btn dx-btn-solid" onClick={() => put(side, season, hit.key)}>{t(`Compare ${hit.name}`, `เทียบ ${hit.name}`)}</button>}
      </div>
      <Figure title={t(`${mx.en} and ${my.en.toLowerCase()}, ${seasonName(season)}`, `${mx.th} กับ ${my.th} ${seasonName(season)}`)} file={`players-map-${cur.v}`} lede={t(`${near.length} players. Press a dot to put that player in the comparison.`, `${near.length} คน กดจุดเพื่อเอานักเตะคนนั้นมาเทียบ`)}>
        {dots.length > 5
          ? <Scatter dots={dots} h={520} xName={t(mx.en, mx.th)} yName={t(my.en, my.th)} name={t(cur.en, cur.th)} fx={fx(mx)} fy={fx(my)} mid={{ x: avg(cur.x), y: avg(cur.y) }} corners={cur.c.map((x) => t(x[0], x[1])) as [string, string, string, string]} picked={[me.key, ...(shownB ? [other.key] : []), ...(hit ? [hit.key] : [])]} onPick={(k) => k !== me.key && put(side, season, k)} />
          : <Missing>{t('Shots were not recorded for players this season. Choose the goals map or a season from 2016/17.', 'ฤดูกาลนี้ไม่มีข้อมูลการยิงรายคน ดูแผนที่ยิงและจ่าย หรือเลือกตั้งแต่ 2016/17')}</Missing>}
      </Figure>
      {near.length > 5 && <p className="dx-note">{t(`The lines mark the average: ${fx(mx)(avg(cur.x))} and ${fx(my)(avg(cur.y))}. ${me.name}: ${formatMetricVal(mx, me, 'per90')} and ${formatMetricVal(my, me, 'per90')}.`, `เส้นคือค่าเฉลี่ย ${fx(mx)(avg(cur.x))} และ ${fx(my)(avg(cur.y))} ส่วน ${me.name} ${formatMetricVal(mx, me, 'per90')} และ ${formatMetricVal(my, me, 'per90')}`)}</p>}
    </section>
  );
}

/* ---------- every figure ---------- */

function AllFigures({ a, b, poolA, poolB, names, scope, mode }: Pair & Look & { mode: ViewMode }) {
  const { t } = useT();
  const [cat, setCat] = useState<'all' | CatId>('all');
  const rows = PLAYER_METRICS.filter((m) => cat === 'all' || m.cat === cat).map((m) => {
    const x = rawMetricVal(m, a, mode), y = rawMetricVal(m, b, mode);
    return { m, x, y, ra: rankInPool(poolA, a, m, scope), rb: rankInPool(poolB, b, m, scope), d: x == null || y == null ? null : x - y };
  });
  type R = (typeof rows)[number];
  const label = (m: PlayerMetric) => (mode === 'totals' && m.totalId ? t(m.totalEn ?? m.en, m.totalTh ?? m.th) : t(m.en, m.th));
  const val = (r: R, p: PoolPlayer, win: boolean) => { const s = formatMetricVal(r.m, p, mode); return win ? <b className="dx-win">{s}</b> : s; };
  const up = (r: R) => (r.d == null || Math.abs(r.d) < 0.005 ? 0 : (r.m.lowerBetter ? r.d < 0 : r.d > 0) ? 1 : 2);
  const last = names.map((n) => n.split(' ').slice(-1 - +/\d{4}\//.test(n)).join(' '));
  const cols: Col<R>[] = [
    { k: 'a', h: last[0], full: names[0], v: (r) => r.x, f: (r) => val(r, a, up(r) === 1) }, { k: 'pa', h: t('Rank', 'อันดับ'), full: t(`Rank of ${names[0]}`, `อันดับของ ${names[0]}`), low: true, v: (r) => r.ra.rank, f: (r) => (r.ra.rank == null ? DASH : t(`${r.ra.rank} of ${r.ra.total}`, `${r.ra.rank} จาก ${r.ra.total}`)) }, { k: 'qa', h: t('Percentile', 'เปอร์เซ็นไทล์'), full: t(`Percentile of ${names[0]}`, `เปอร์เซ็นไทล์ของ ${names[0]}`), v: (r) => r.ra.pct },
    { k: 'b', h: last[1], full: names[1], v: (r) => r.y, f: (r) => val(r, b, up(r) === 2) }, { k: 'pb', h: t('Rank', 'อันดับ'), full: t(`Rank of ${names[1]}`, `อันดับของ ${names[1]}`), low: true, v: (r) => r.rb.rank, f: (r) => (r.rb.rank == null ? DASH : t(`${r.rb.rank} of ${r.rb.total}`, `${r.rb.rank} จาก ${r.rb.total}`)) }, { k: 'qb', h: t('Percentile', 'เปอร์เซ็นไทล์'), full: t(`Percentile of ${names[1]}`, `เปอร์เซ็นไทล์ของ ${names[1]}`), v: (r) => r.rb.pct },
    { k: 'd', h: t('Difference', 'ส่วนต่าง'), v: (r) => r.d, f: (r) => (r.d == null ? DASH : formatDelta(r.m, r.d, mode)) },
  ];
  return (
    <Figure level={2} title={t('Every figure', 'ตัวเลขทั้งหมด')} file="players-all" lede={mode === 'totals' ? t('Season totals. Ranks still use rates, so minutes do not decide them.', 'ยอดรวมทั้งฤดูกาล ส่วนอันดับคิดจากค่าเฉลี่ย') : t('Per 90 minutes. The better figure is in heavier type.', 'ต่อ 90 นาที ตัวหนาคือค่าที่ดีกว่า')}>
      <Pills label={t('Category', 'หมวด')} value={cat} onChange={setCat} options={[{ v: 'all' as const, label: t('Everything', 'ทั้งหมด') }, ...CAT_META.map((c) => ({ v: c.id, label: t(c.en.replace(' & ', ' and ').replace(/ [A-Z]/g, (x) => x.toLowerCase()), c.th) }))]} />
      <DataTable rows={rows} cols={cols} id={(r) => r.m.id} head={t('Measure', 'ตัวชี้วัด')} name={(r) => <>{label(r.m)}{r.m.lowerBetter && <small className="dx-sub"> {t('lower is better', 'น้อยกว่าดีกว่า')}</small>}</>} />
    </Figure>
  );
}

/* ---------- across seasons ---------- */

const PATH = ['ga90', 'gls90', 'ast90', 'ga', 'min'] as const;

function Career({ a, b, sa, sb, names, colors }: Pair & Look) {
  const { t } = useT();
  const { seasons } = useSeason();
  const [k, setK] = useState<(typeof PATH)[number]>('ga90');
  const box = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  // thirteen season files: fetched only once the reader gets here
  useEffect(() => {
    if (!box.current) return;
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: '300px' });
    io.observe(box.current);
    return () => io.disconnect();
  }, []);
  const all = useMemo(() => seasons.filter((s) => s >= '2014').sort(), [seasons]);
  const files = useFiles(near ? all : [], loadPool);
  const ready = near && files.every((f) => f !== undefined);
  const solo = a.name === b.name;
  const people = solo ? [a] : [a, b];
  const find = (p: PoolPlayer) => files.map((f) => f?.filter((x) => x.name === p.name).sort((x, y) => y.min - x.min)[0]);
  const path = ready ? people.map(find) : [];
  const from = Math.min(...path.map((l) => { const i = l.findIndex(Boolean); return i < 0 ? 99 : i; }));
  const to = Math.max(...path.map((l) => l.findLastIndex(Boolean)));
  const span = ready && to >= from ? all.slice(from, to + 1) : [];
  const get = (p: PoolPlayer | undefined) => (!p ? null : k === 'ga' ? p.gls + p.ast : k === 'min' ? p.min : p.v[k] ?? null);
  const labels: Record<(typeof PATH)[number], string> = { ga90: t('Goals and assists per 90', 'ประตูและแอสซิสต์ต่อ 90'), gls90: t('Goals per 90', 'ประตูต่อ 90'), ast90: t('Assists per 90', 'แอสซิสต์ต่อ 90'), ga: t('Goals and assists', 'ประตูและแอสซิสต์'), min: t('Minutes', 'นาที') };
  const jump = (i: number) => {
    const at = path.map((l) => l[from + i]);
    if (solo) { if (at[0]) writeQuery({ sb: span[i], b: at[0].key }); return; }
    writeQuery({ ...(at[0] ? { sa: span[i], a: at[0].key } : {}), ...(at[1] ? { sb: span[i], b: at[1].key } : {}) });
  };
  return (
    <section ref={box}>
      <Figure level={2} labels title={t('Season by season', 'ผลงานแต่ละฤดูกาล')} file="players-career" lede={solo ? t('Press a season to compare it with the first one chosen.', 'กดฤดูกาลเพื่อเทียบกับฤดูกาลแรกที่เลือก') : t('Press a season to compare both players in it.', 'กดฤดูกาลเพื่อเทียบทั้งคู่ในปีนั้น')} legend={people.map((p, i) => ({ label: p.name, color: colors[i] }))}
        side={<Pills label={t('Measure', 'ตัวชี้วัด')} value={k} onChange={setK} options={PATH.map((v) => ({ v, label: labels[v] }))} />}>
        {(l) => (!ready ? <Skeleton h={320} /> : span.length ? <LineChart x={span.map(seasonName)} h={320} labels={l} name={labels[k]} zero dec={k === 'ga' || k === 'min' ? 0 : 2} onPick={jump} series={people.map((p, i) => ({ k: `${i}`, name: p.name, color: colors[i], v: path[i].slice(from, to + 1).map(get) }))} /> : <Missing>{t('No other seasons found.', 'ไม่พบฤดูกาลอื่น')}</Missing>)}
      </Figure>
      <p className="dx-note">{t(`Premier League seasons since 2014/15, matched by name. Now showing ${names[0]} (${seasonName(sa)}) and ${names[1]} (${seasonName(sb)}).`, `เฉพาะพรีเมียร์ลีกตั้งแต่ 2014/15 จับคู่จากชื่อ ตอนนี้แสดง ${names[0]} (${seasonName(sa)}) และ ${names[1]} (${seasonName(sb)})`)}</p>
    </section>
  );
}

/* ---------- similar players ---------- */

function Alike({ a, b, sa, sb, poolA, poolB, names, colors, put }: Pair & Look & { put: (s: Side, season: string, key: string) => void }) {
  const { t } = useT();
  const { map } = useSeason();
  const small = useMedia('(max-width: 760px)');
  const la = useMemo(() => findSimilarPlayers(a, poolA, [a.key, b.key], 5), [a, b, poolA]);
  const lb = useMemo(() => findSimilarPlayers(b, poolB, [a.key, b.key], 5), [a, b, poolB]);
  return (
    <section>
      <h2>{t('Players with a similar profile', 'นักเตะสไตล์ใกล้กัน')}</h2>
      <p className="dx-lede">{t('Same position, same season, closest across the ten measures.', 'ตำแหน่งและฤดูกาลเดียวกัน ใกล้เคียงที่สุดจาก 10 ด้าน')}</p>
      <div className="dx-grid2 dx-gap-s">
        {([[la, sa, 'b'], [lb, sb, 'a']] as const).map(([list, season, side], i) => (
          <div key={i}>
            <h3>{t(`Like ${names[i]}`, `คล้าย ${names[i]}`)}</h3>
            <ul className="dx-alike" style={tint(colors[i])}>
              {list.map(({ player: p, similarity }) => (
                <li key={p.key}>
                  <Crest slug={p.club} size={small ? 26 : 32} />
                  <span><b>{p.name}</b><small>{map[p.club]?.short}, {t(`${p.gls} goals, ${p.ast} assists`, `${p.gls} ประตู ${p.ast} แอสซิสต์`)}</small></span>
                  <b className="dx-alike-n">{pc(similarity)}</b>
                  <button type="button" className="dx-btn" aria-label={t(`Compare ${names[i]} with ${p.name}`, `เทียบ ${names[i]} กับ ${p.name}`)} onClick={() => { put(side, season, p.key); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>{t('Compare', 'เทียบ')}</button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
