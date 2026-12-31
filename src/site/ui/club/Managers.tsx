'use client';

import { useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  buildStints, clubPpg, csRate, daysInCharge, displayName, gaPer, gfPer, isCurrent, minSample, periodShort, played, ppg, rollingPpg, rollingWindow, surname, tenureDuration, winRate, xgPer, xgaPer, xgdPer,
  type SeasonStat, type StatBase, type StintStat,
} from '@/components/managers/shared';
import { compInGroup } from '@/lib/stats';
import { fmtDate, loadClub, loadGames, useFlip, useOldHash, useQuery, useSeen, useT } from '../../lib/client';
import { seasonName } from '../../lib/season';
import type { ClubFile, Game } from '../../lib/types';
import { ResultMark, Tabs } from '../bits';
import { BarChart, LineChart, type Series } from '../charts';
import { Check, CompTabs, DASH, DataTable, Duel, Figure, Figures, Missing, Pills, Select, duelScore, n2, pc, plus, useComp, type Col, type DuelRow } from '../kit';
import { Opponent, VENUE, With, compName, day, gameLink, rows } from './shared';
import { section, type ViewProps } from './Section';
import { PhotoCredit, PhotoCredits, Portrait } from './ManagerPhoto';

const x100 = (v: number | null) => (v == null ? null : v * 100);

const OLD = { leaderboard: { mgr: 'table' }, h2h: { mgr: 'duel' }, classic: { mgr: 'pick' } };
/** Loading box about as tall as the page, so the footer does not jump when the data arrives. */
const TALL = 1600;
function Managers({ slug }: ViewProps) {
  useOldHash(OLD);
  return <With k={slug} get={loadClub} h={TALL}>{(file) => <With k={slug} get={loadGames} h={TALL}>{(games) => <Body slug={slug} file={file} games={games} />}</With>}</With>;
}

function Body({ slug, file, games }: { slug: string; file: ClubFile; games: Game[] }) {
  const { t } = useT();
  const [group, setGroup] = useComp();
  const [raw, setTab] = useQuery('mgr', 'spells');
  const tab = ['spells', 'table', 'duel', 'pick'].includes(raw) ? raw : 'spells';
  const list = useMemo(() => played(rows(games).filter((m) => compInGroup(m.competition, group))), [games, group]);
  const data = useMemo(() => buildStints(file.stints, list).filter((s) => s.mp > 0), [file, list]);
  if (!file.stints.length) return <div className="dx-wrap dx-stack"><section><h2>{t('Managers', 'ผู้จัดการทีม')}</h2><Missing>{t('The site has no manager records for this club yet. Match results are in the other sections.', 'ยังไม่มีข้อมูลผู้จัดการทีมของสโมสรนี้ ดูผลการแข่งขันได้ในหัวข้ออื่น')}</Missing></section></div>;
  const base = clubPpg(list);
  return (
    <div className="dx-wrap dx-stack">
      <section className="dx-mgr-head">
        <div className="dx-sechead">
          <h2>{t('Managers', 'ผู้จัดการทีม')}</h2>
          <CompTabs value={group} onChange={setGroup} has={(g) => games.some((m) => compInGroup(m.competition, g))} />
        </div>
        <p className="dx-lede">{t(`${data.length} ${data.length === 1 ? 'spell' : 'spells'} in ${list.length} matches on this site. The club averages ${n2(base)} points a match.`, `${data.length} ช่วงการคุมทีม รวม ${list.length} นัดที่มีข้อมูล สโมสรเฉลี่ย ${n2(base)} แต้มต่อนัด`)}</p>
        <Pills label={t('View', 'มุมมอง')} value={tab} onChange={setTab} options={[{ v: 'spells', label: t('Spells', 'ช่วงการคุมทีม') }, { v: 'table', label: t('Ranking', 'จัดอันดับ') }, { v: 'duel', label: t('Head to head', 'เทียบสองคน') }, { v: 'pick', label: t('Compare several', 'เทียบหลายคน') }]} />
      </section>
      {!data.length ? <Missing>{t('No matches in this competition.', 'ไม่มีนัดในรายการนี้')}</Missing>
        : tab === 'spells' ? <Spells slug={slug} data={data} list={list} base={base} file={file} />
          : tab === 'table' ? <Ranking slug={slug} data={data} min={minSample(group)} />
            : tab === 'duel' ? <Versus slug={slug} data={data} /> : <Several slug={slug} data={data} />}
      {data.length > 0 && <PhotoCredits stints={data.map((s) => s.stint)} />}
    </div>
  );
}

const useWho = () => { const { lang } = useT(); return (s: StintStat) => displayName(s.stint, lang); };
function tags(s: StintStat, t: (a: string, b: string) => string) {
  return [isCurrent(s.stint) && t('now', 'ปัจจุบัน'), s.stint.interim && t('caretaker', 'รักษาการ')].filter(Boolean).join(', ');
}

/** One block per spell: width is matches, height is points a match. */
function Spells({ slug, data, list, base, file }: { slug: string; data: StintStat[]; list: ReturnType<typeof played>; base: number | null; file: ClubFile }) {
  const { lang, t } = useT();
  const who = useWho();
  const seen = useSeen<HTMLDivElement>();
  const [pick, setPick] = useState<string | null>(null);
  const cur = data.find((s) => s.id === pick) ?? data[data.length - 1];
  const roll = useMemo(() => rollingPpg(list, file.stints), [list, file]);
  const win = rollingWindow(list.length);
  const stage = useRef<HTMLElement>(null);
  /** From the history further down: show the choice where its figures are. */
  const open = (id: string) => {
    setPick(id);
    stage.current?.focus({ preventScroll: true });
    stage.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const total = data.reduce((a, s) => a + s.mp, 0);
  const at = data.indexOf(cur);
  // seasons as axis labels, one per first match of a season
  const label = roll.map((p) => p.season.slice(0, 4));
  const series: Series[] = [
    { k: 'all', name: t('Everyone else', 'คนอื่น'), color: 'var(--ink-2)', faint: true, v: roll.map((p) => p.ppg) },
    { k: 'me', name: surname(cur.stint, lang), color: 'var(--cl)', v: roll.map((p) => (p.sid === cur.id ? p.ppg : null)) },
  ];
  return (
    <>
      <section ref={stage} tabIndex={-1} className="dx-boss-sec" aria-label={who(cur)}>
        <Stage key={cur.id} s={cur} base={base} eager={!pick} />
        <div className="dx-ctrls dx-boss-nav">
          <button type="button" className="dx-btn" disabled={at <= 0} onClick={() => setPick(data[at - 1].id)}>{t('Earlier', 'ก่อนหน้า')}</button>
          <Select label={t('Manager', 'ผู้จัดการทีม')} hideLabel value={cur.id} onChange={setPick} options={[...data].reverse().map((s) => ({ v: s.id, label: `${who(s)} (${periodShort(s.stint, lang)})` }))} />
          <button type="button" className="dx-btn" disabled={at >= data.length - 1} onClick={() => setPick(data[at + 1].id)}>{t('Later', 'ถัดไป')}</button>
        </div>
        <div key={`${cur.id}-log`} className="dx-viewin dx-spell"><SeasonRows s={cur} /><Log s={cur} /></div>
      </section>
      <section>
        <h2>{t('Every spell', 'ทุกช่วงการคุมทีม')}</h2>
        <p className="dx-lede">{t('Wider means more matches, taller means more points a match. The dashed line is the club average. Striped spells were caretakers. Choose one to see it in full.', 'ยิ่งกว้างยิ่งคุมหลายนัด ยิ่งสูงยิ่งได้แต้มต่อนัดมาก เส้นประคือค่าเฉลี่ยสโมสร ลายทางคือรักษาการ กดเลือกเพื่อดูทั้งหมด')}</p>
        <div className="dx-reigns" ref={seen} role="group" aria-label={t('Managers in order', 'ผู้จัดการทีมตามลำดับ')}>
          {base != null && <span className="dx-reigns-avg" style={{ bottom: `${(base / 3) * 100}%` }}><b>{n2(base)}</b></span>}
          {data.map((s, i) => (
            <button key={s.id} type="button" aria-pressed={s === cur} data-interim={s.stint.interim || undefined} style={{ flexGrow: s.mp / total, '--v': (ppg(s) ?? 0) / 3, '--k': Math.min(i, 20) } as CSSProperties}
              title={`${who(s)}, ${n2(ppg(s))}`} aria-label={t(`${who(s)}, ${s.mp} matches, ${n2(ppg(s))} points a match`, `${who(s)} ${s.mp} นัด ${n2(ppg(s))} แต้มต่อนัด`)} onClick={() => open(s.id)}><i aria-hidden /></button>
          ))}
        </div>
        <ol className="dx-bosses" reversed>
          {[...data].reverse().map((s) => <li key={s.id}><BossCard s={s} on={s === cur} onOpen={() => open(s.id)} /></li>)}
        </ol>
      </section>
      <Figure level={2} title={t('Form through the years', 'ฟอร์มตลอดช่วงเวลา')} file={`${slug}-manager-form`} lede={t(`Points a match over the last ${win} matches, with ${who(cur)} picked out.`, `แต้มต่อนัดเฉลี่ย ${win} นัดหลัง เน้นช่วงของ ${who(cur)}`)}>
        <LineChart x={label} xFull={(i) => `${fmtDate(roll[i].date, lang, { day: 'numeric', month: 'short', year: 'numeric' })}, ${roll[i].opp ?? ''}`} series={series} min={0} max={3} dec={2} guides={base != null ? [{ v: base, label: t('Club average', 'ค่าเฉลี่ยสโมสร') }] : []} name={t('Rolling points a match', 'แต้มเฉลี่ยเคลื่อนที่')} />
      </Figure>
    </>
  );
}

const long = { day: 'numeric', month: 'short', year: 'numeric' } as const;
function useSpan() {
  const { lang, t } = useT();
  return (s: StintStat) => `${fmtDate(s.stint.from, lang, long)} ${t('to', 'ถึง')} ${s.stint.to ? fmtDate(s.stint.to, lang, long) : t('now', 'ปัจจุบัน')}`;
}

/** The chosen spell: portrait on the club colour, name and record beside it. */
function Stage({ s, base, eager }: { s: StintStat; base: number | null; eager: boolean }) {
  const { lang, t } = useT();
  const who = useWho();
  const span = useSpan();
  const p = ppg(s), d = p != null && base != null ? p - base : null;
  const name = who(s);
  return (
    <div className="dx-boss">
      <Portrait stint={s.stint} eager={eager} />
      <div className="dx-boss-txt">
        <div>
          <p className="dx-boss-role">{isCurrent(s.stint) ? s.stint.interim ? t('Current caretaker', 'รักษาการคนปัจจุบัน') : t('Current manager', 'ผู้จัดการทีมคนปัจจุบัน') : s.stint.interim ? t('Caretaker', 'รักษาการ') : t('Manager', 'ผู้จัดการทีม')}</p>
          <h3 className="dx-boss-name" data-long={name.length > 18 || undefined}>{name}</h3>
          <p className="dx-boss-span">{span(s)}, {tenureDuration(daysInCharge(s.stint), lang)}</p>
        </div>
        <PhotoCredit stint={s.stint} />
      </div>
        <Figures items={[
          { l: t('Points a match', 'แต้มต่อนัด'), v: n2(p), sub: d != null ? t(`${plus(d)} against the club average`, `${plus(d)} เทียบค่าเฉลี่ยสโมสร`) : undefined, tone: d == null ? undefined : d >= 0 ? 'up' : 'down' },
          { l: t('Won, drawn, lost', 'ชนะ เสมอ แพ้'), v: `${s.w}–${s.d}–${s.l}`, sub: t(`${s.mp} matches, ${pc(x100(winRate(s)))} won`, `${s.mp} นัด ชนะ ${pc(x100(winRate(s)))}`) },
          { l: t('Goals a match', 'ประตูต่อนัด'), v: n2(gfPer(s)), sub: t(`${s.gf} in all`, `รวม ${s.gf}`) }, { l: t('Conceded a match', 'เสียต่อนัด'), v: n2(gaPer(s)), sub: t(`${s.ga} in all`, `รวม ${s.ga}`) },
          { l: t('Clean sheets', 'คลีนชีต'), v: s.cs, sub: pc(x100(csRate(s))) },
          s.xgN ? { l: t('xG, xGA a match', 'xG, xGA ต่อนัด'), v: `${n2(xgPer(s))}:${n2(xgaPer(s))}`, sub: t(`${s.xgProvider ?? 'Understat'} xG, ${s.xgN} league matches`, `xG จาก ${s.xgProvider ?? 'Understat'} ในลีก ${s.xgN} นัด`) } : null,
        ]} />
    </div>
  );
}

/** One manager in the history, newest first. */
function BossCard({ s, on, onOpen }: { s: StintStat; on: boolean; onOpen: () => void }) {
  const { lang, t } = useT();
  const who = useWho();
  const span = useSpan();
  return (
    <button type="button" className="dx-bosscard" aria-pressed={on} onClick={onOpen}>
      <Portrait stint={s.stint} quiet />
      <span className="dx-bosscard-txt">
        <b className="dx-bosscard-n">{who(s)}</b>
        <span className="dx-bosscard-d">{span(s)}</span>
        <span className="dx-bosscard-d">{tenureDuration(daysInCharge(s.stint), lang)}{s.stint.interim && `, ${t('caretaker', 'รักษาการ')}`}</span>
        <span className="dx-bosscard-f">
          <span><b>{n2(ppg(s))}</b> <small>{t('points a match', 'แต้มต่อนัด')}</small></span>
          <span className="dx-bosscard-r">{s.w}–{s.d}–{s.l} <small>{t(`in ${s.mp}`, `จาก ${s.mp} นัด`)}</small></span>
        </span>
      </span>
    </button>
  );
}
function statCols<R extends StatBase>(t: (a: string, b: string) => string, xg: boolean, best = false): Col<R>[] {
  return [
    { k: 'mp', h: t('Matches', 'นัด'), v: (s) => s.mp }, { k: 'wdl', h: t('W–D–L', 'ช–ส–พ'), v: (s) => s.w, f: (s) => `${s.w}–${s.d}–${s.l}` }, { k: 'ppg', h: t('Points a match', 'แต้มต่อนัด'), v: ppg, dec: 2, best },
    { k: 'win', h: t('Won %', 'ชนะ %'), v: (s) => x100(winRate(s)), dec: 2, suf: '%', best }, { k: 'gf', h: t('Goals a match', 'ประตูต่อนัด'), v: gfPer, dec: 2, best }, { k: 'ga', h: t('Conceded a match', 'เสียต่อนัด'), v: gaPer, dec: 2, low: true, best }, { k: 'cs', h: t('Clean sheet %', 'คลีนชีต %'), v: (s) => x100(csRate(s)), dec: 2, suf: '%', best },
    ...(xg ? [{ k: 'xg', h: t('xG a match', 'xG ต่อนัด'), v: xgPer, dec: 2, best }, { k: 'xga', h: t('xGA a match', 'xGA ต่อนัด'), v: xgaPer, dec: 2, low: true, best }, { k: 'xgd', h: t('xG difference', 'ผลต่าง xG'), v: xgdPer, dec: 2, sign: true, best }] as Col<R>[] : []),
  ];
}
function SeasonRows({ s }: { s: StintStat }) {
  const { t } = useT();
  return <DataTable<SeasonStat> rows={s.seasons} cols={statCols(t, s.xgN > 0)} id={(r) => r.season} head={t('Season', 'ฤดูกาล')} name={(r) => seasonName(r.season)} />;
}
function Log({ s }: { s: StintStat }) {
  const { lang, t } = useT();
  const [open, setOpen] = useState(false);
  const [res, setRes] = useState<'all' | 'W' | 'D' | 'L'>('all');
  const [n, setN] = useState(20);
  const list = [...s.games].reverse().filter((m) => res === 'all' || m.result === res) as unknown as Game[];
  return (
    <div className="dx-gap-s">
      <button type="button" className="dx-btn" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t('Hide the matches', 'ซ่อนการแข่งขัน') : t(`Show all ${s.mp} matches`, `ดูทั้ง ${s.mp} นัด`)}</button>
      {open && (
        <div className="dx-viewin">
          <div className="dx-ctrls"><Tabs label={t('Result', 'ผล')} value={res} onChange={(v) => { setRes(v); setN(20); }} options={[{ v: 'all', label: t(`All ${s.mp}`, `ทั้งหมด ${s.mp}`) }, { v: 'W', label: t(`Won ${s.w}`, `ชนะ ${s.w}`) }, { v: 'D', label: t(`Drew ${s.d}`, `เสมอ ${s.d}`) }, { v: 'L', label: t(`Lost ${s.l}`, `แพ้ ${s.l}`) }]} /></div>
          <ul className="dx-list">
            {list.slice(0, n).map((m) => (
              <li key={`${m.date}${m.opponent}`}>{gameLink(m, <><ResultMark r={m.result!} /><span className="dx-list-main"><Opponent m={m} /><small>{compName(m.competition, lang)}, {VENUE(m.venue, t)}</small></span><time dateTime={m.date}>{day(m.date, lang)}</time><span className="dx-list-score">{m.gf}–{m.ga}</span></>, 'dx-list-a')}</li>
            ))}
          </ul>
          {list.length > n && <button type="button" className="dx-btn" onClick={() => setN(n + 40)}>{t('Show 40 more', 'แสดงเพิ่ม 40 นัด')}</button>}
        </div>
      )}
    </div>
  );
}

function Ranking({ slug, data, min }: { slug: string; data: StintStat[]; min: number }) {
  const { lang, t } = useT();
  const who = useWho();
  const [skip, setSkip] = useState(false);
  const xg = data.some((s) => s.xgN > 0);
  const vis = data.filter((s) => !(skip && s.stint.interim));
  const big = vis.filter((s) => s.mp >= min), small = vis.filter((s) => s.mp < min);
  const period: Col<StintStat> = { k: 'from', h: t('Period', 'ช่วงเวลา'), left: true, v: (s) => s.stint.from, f: (s) => periodShort(s.stint, lang) };
  const cols = [period, ...statCols<StintStat>(t, xg, true)];
  const name = (s: StintStat) => { const n = tags(s, t); return <>{who(s)}{n && <small className="dx-sub"> {n}</small>}</>; };
  const more = (s: StintStat) => <><div className="dx-mgr-more"><Portrait stint={s.stint} /><PhotoCredit stint={s.stint} /></div><SeasonRows s={s} /><Log s={s} /></>;
  return (
    <Figure level={2} title={t('Ranked by points a match', 'จัดอันดับตามแต้มต่อนัด')} file={`${slug}-managers`} lede={t(`At least ${min} matches. Open a row for its seasons and matches.`, `อย่างน้อย ${min} นัด กดที่แถวเพื่อดูรายฤดูกาลและการแข่งขัน`)} side={data.some((s) => s.stint.interim) ? <Check checked={skip} onChange={setSkip}>{t('Hide caretakers', 'ซ่อนผู้จัดการทีมรักษาการ')}</Check> : undefined}>
      <DataTable rows={big} cols={cols} id={(s) => s.id} head={t('Manager', 'ผู้จัดการทีม')} name={name} initial={{ k: 'ppg', dir: 1 }} expand={more} />
      {small.length > 0 && <><h3 style={{ marginTop: 30 }}>{t(`Fewer than ${min} matches`, `น้อยกว่า ${min} นัด`)}</h3><DataTable rows={small} cols={[period, ...statCols<StintStat>(t, xg)]} id={(s) => s.id} head={t('Manager', 'ผู้จัดการทีม')} name={name} initial={{ k: 'mp', dir: 1 }} expand={more} /></>}
    </Figure>
  );
}

const PAIR: [string, string] = ['var(--cl)', 'var(--el-zone)'];
function Versus({ slug, data }: { slug: string; data: StintStat[] }) {
  const { lang, t } = useT();
  const who = useWho();
  const full = data.filter((s) => !s.stint.interim);
  const [a, setA] = useState(full.at(-1)?.id ?? data[data.length - 1].id);
  const [b, setB] = useState((full.at(-2) ?? data.find((s) => s.id !== (full.at(-1)?.id ?? data[data.length - 1].id)))?.id ?? '');
  const L = data.find((s) => s.id === a) ?? data[data.length - 1], R = data.find((s) => s.id === b) ?? data.find((s) => s !== L);
  if (data.length < 2 || !R) return <Missing>{t('Only one manager in this selection, so there is nobody to compare with.', 'มีผู้จัดการทีมคนเดียวในช่วงนี้ จึงเทียบไม่ได้')}</Missing>;
  const p = (v: number) => pc(v);
  const list: DuelRow[] = ([
    { k: 'ppg', l: t('Points a match', 'แต้มต่อนัด'), f: ppg, show: (v: number) => n2(v) }, { k: 'win', l: t('Matches won', 'อัตราชนะ'), f: (s: StatBase) => x100(winRate(s)), show: p },
    { k: 'gf', l: t('Goals a match', 'ประตูต่อนัด'), f: gfPer, show: (v: number) => n2(v) }, { k: 'ga', l: t('Conceded a match', 'เสียต่อนัด'), f: gaPer, show: (v: number) => n2(v), low: true }, { k: 'cs', l: t('Clean sheets', 'คลีนชีต'), f: (s: StatBase) => x100(csRate(s)), show: p },
    { k: 'xg', l: t('xG a match', 'xG ต่อนัด'), f: xgPer, show: (v: number) => n2(v) }, { k: 'xga', l: t('xGA a match', 'xGA ต่อนัด'), f: xgaPer, show: (v: number) => n2(v), low: true }, { k: 'xgd', l: t('xG difference a match', 'ผลต่าง xG ต่อนัด'), f: xgdPer, show: (v: number) => plus(v) },
  ] as { k: string; l: string; f: (s: StatBase) => number | null; show: (v: number) => string; low?: boolean }[]).map(({ f, ...r }) => ({ ...r, a: f(L), b: f(R) })).filter((r) => r.a != null || r.b != null);
  const sc = duelScore(list);
  const cum = (s: StintStat) => { let n = 0; return s.games.map((g) => (n += g.result === 'W' ? 3 : g.result === 'D' ? 1 : 0)); };
  const ca = cum(L), cb = cum(R), n = Math.max(ca.length, cb.length);
  const opt = [...data].reverse().map((s) => ({ v: s.id, label: `${who(s)} (${periodShort(s.stint, lang)})` }));
  const head = (s: StintStat) => <><Portrait stint={s.stint} /><span className="dx-duel-n">{who(s)}</span><small>{t(`${s.mp} matches`, `${s.mp} นัด`)}, {tenureDuration(daysInCharge(s.stint), lang)}, <span className="dx-nw">{s.w}–{s.d}–{s.l}</span></small><PhotoCredit stint={s.stint} /></>;
  return (
    <>
      <section>
        <div className="dx-ctrls dx-mgr-pair" style={{ marginTop: 0 }}>
          <Select label={t('First manager', 'คนแรก')} value={L.id} onChange={setA} options={opt} /><button type="button" className="dx-btn" onClick={() => { setA(R.id); setB(L.id); }}>{t('Swap', 'สลับ')}</button><Select label={t('Second manager', 'คนที่สอง')} value={R.id} onChange={setB} options={opt} />
        </div>
        <Duel rows={list} a={head(L)} b={head(R)} colors={PAIR} />
        <p className="dx-note">{sc.a === sc.b ? t(`Level: each leads ${sc.a} of ${sc.n} measures.`, `เท่ากัน นำคนละ ${sc.a} จาก ${sc.n} ตัวชี้วัด`) : t(`${who(sc.a > sc.b ? L : R)} leads ${Math.max(sc.a, sc.b)} of ${sc.n} measures.`, `${who(sc.a > sc.b ? L : R)} นำ ${Math.max(sc.a, sc.b)} จาก ${sc.n} ตัวชี้วัด`)}</p>
      </section>
      <Figure level={2} title={t('Points from the first match in charge', 'แต้มสะสมนับจากนัดแรกที่คุมทีม')} file={`${slug}-manager-race`} lede={t('The dotted line is two points a match, a title pace in most seasons.', 'เส้นประคือ 2 แต้มต่อนัด ซึ่งมักพอลุ้นแชมป์')}>
        <LineChart x={Array.from({ length: n }, (_, i) => String(i + 1))} xFull={(i) => t(`After ${i + 1} matches`, `หลังคุม ${i + 1} นัด`)} zero name={t('Cumulative points', 'แต้มสะสม')} series={[
          { k: 'p', name: t('2.00 a match', '2.00 ต่อนัด'), color: 'var(--ink-2)', faint: true, dash: true, v: Array.from({ length: n }, (_, i) => (i + 1) * 2) },
          { k: 'a', name: who(L), color: PAIR[0], v: Array.from({ length: n }, (_, i) => ca[i] ?? null) }, { k: 'b', name: who(R), color: PAIR[1], v: Array.from({ length: n }, (_, i) => cb[i] ?? null) },
        ]} />
      </Figure>
    </>
  );
}

function Several({ slug, data }: { slug: string; data: StintStat[] }) {
  const { lang, t } = useT();
  const who = useWho();
  const [on, setOn] = useState<string[]>(() => data.filter((s) => !s.stint.interim).slice(-3).map((s) => s.id));
  const list = data.filter((s) => on.includes(s.id));
  const [m, setM] = useState<'ppg' | 'win'>('ppg');
  const flip = useFlip<HTMLDivElement>(on.join());
  return (
    <section ref={flip as React.RefObject<HTMLElement | null>}>
      <h2>{t('Compare several', 'เทียบหลายคน')}</h2>
      <div className="dx-chips" role="group" aria-label={t('Managers to compare', 'เลือกผู้จัดการทีม')}>
        {[...data].reverse().map((s) => <button key={s.id} type="button" aria-pressed={on.includes(s.id)} onClick={() => setOn((o) => (o.includes(s.id) ? o.filter((z) => z !== s.id) : [...o, s.id]))}>{who(s)} <small>{periodShort(s.stint, lang)}</small></button>)}
      </div>
      {!list.length ? <Missing>{t('Choose at least one manager.', 'เลือกอย่างน้อยหนึ่งคน')}</Missing> : (
        <div className="dx-gap">
          <Figure labels title={m === 'ppg' ? t('Points a match', 'แต้มต่อนัด') : t('Matches won', 'อัตราชนะ')} file={`${slug}-managers-picked`} side={<Tabs label={t('Measure', 'ตัวชี้วัด')} value={m} onChange={setM} options={[{ v: 'ppg', label: t('Points', 'แต้ม') }, { v: 'win', label: t('Won %', 'ชนะ %') }]} />}>
            {(l) => <BarChart labels={l} x={list.map((s) => surname(s.stint, lang))} xFull={(i) => who(list[i])} name={t('Managers compared', 'เทียบผู้จัดการทีม')} show={(v) => (m === 'ppg' ? n2(v) : pc(v))} series={[{ k: 'v', name: m === 'ppg' ? t('Points a match', 'แต้มต่อนัด') : t('Won', 'ชนะ'), color: 'var(--cl)', v: list.map((s) => (m === 'ppg' ? ppg(s) : x100(winRate(s)))) }]} />}
          </Figure>
          <DataTable rows={list} cols={statCols<StintStat>(t, list.some((s) => s.xgN > 0), true)} id={(s) => s.id} head={t('Manager', 'ผู้จัดการทีม')} name={who} expand={(s) => <><div className="dx-mgr-more"><Portrait stint={s.stint} /><PhotoCredit stint={s.stint} /></div><SeasonRows s={s} /><Log s={s} /></>} />
        </div>
      )}
      <p className="dx-note">{DASH} {t('means xG was not recorded; it covers the league from 2014/15.', 'หมายถึงไม่มีข้อมูล xG ซึ่งมีเฉพาะในลีกตั้งแต่ 2014/15')}</p>
    </section>
  );
}

export const ManagersPage = section('managers', Managers);
