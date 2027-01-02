'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { buildPlayerPool, type PcSeason } from '@/components/players-compare/types';
import type { LeagueMeeting } from '@/lib/types';
import { fmtDate, kickoff, load, loadLeague, loadMatch, loadWeeks, useFile, useSeen, useT } from '../lib/client';
import { playerKey } from '../lib/key';
import { goalsFrom, hasDetail, toHome, toRound } from '../lib/league';
import { seasonName, useSeason } from '../lib/season';
import { clubName, clubVars, matchColors } from '../lib/theme';
import type { HomeData, Leader, LeaderKey, RoundMatch } from '../lib/types';
import { ClubLabel, ClubLink, Crest, MatchLink, Notice, PlayerLink, ResultMark, Roll, Shirt, Tabs, clubOf } from './bits';
import { Skeleton } from './kit';
import { Scoreboard } from './Scoreboard';
import { Sheet } from './Sheet';
import { AllClubs } from './Shell';
import { Recap2026Banner, Recap2026Modal } from './Recap2026Modal';
import { Standings } from './Standings';

const matchKey = (m: RoundMatch) => m.id ?? `${m.home}-${m.away}`;

/** The round's highest-scoring game; ties go to the one with the best-placed club. */
function pickFeatured(d: HomeData, list: RoundMatch[]): number {
  const rank = (s: string) => d.views.all.findIndex((r) => r.s === s);
  let best = 0;
  list.forEach((m, i) => {
    const b = list[best];
    const diff = (m.hs ?? -1) + (m.as ?? -1) - ((b.hs ?? -1) + (b.as ?? -1));
    if (diff > 0 || (diff === 0 && Math.min(rank(m.home), rank(m.away)) < Math.min(rank(b.home), rank(b.away)))) best = i;
  });
  return best;
}

export function Home({ data }: { data: HomeData }) {
  const { t } = useT();
  const { season, latest } = useSeason();
  const old = season !== latest;
  const [file, retry] = useFile(old ? season : null, loadLeague);
  const d = useMemo(() => (old ? (file.state === 'ok' ? toHome(file.data) : null) : data), [old, file, data]);
  if (!d)
    return (
      <>
        <Recap2026Modal />
        {file.state === 'error'
          ? <Notice title={t('This season could not be loaded', 'โหลดข้อมูลฤดูกาลนี้ไม่ได้')} action={<button type="button" className="dx-btn dx-btn-solid" onClick={retry}>{t('Try again', 'ลองใหม่')}</button>} />
          : <div className="dx-skel" aria-busy="true"><span className="dx-sr">{t('Loading season', 'กำลังโหลดฤดูกาล')}</span></div>}
      </>
    );
  return (
    <>
      <Recap2026Modal />
      <Season key={d.season} data={d} />
    </>
  );
}

function Season({ data }: { data: HomeData }) {
  const { t } = useT();
  const { map, latest } = useSeason();
  const [wk, setWk] = useState(data.week);
  const [want, setWant] = useState(false);
  const [file] = useFile(want ? data.season : null, loadWeeks);
  const weeks = file.state === 'ok' ? file.data.weeks : null;
  const total = Math.max(data.week, data.next?.wk ?? 0, weeks?.at(-1)?.wk ?? 0);
  const go = (w: number) => { setWant(true); setWk(w); };
  const list = useMemo(() => {
    if (wk === data.week) return data.last;
    const w = weeks?.find((x) => x.wk === wk);
    if (w?.matches.length) return w.matches.map((m) => toRound(m, hasDetail(data.season)));
    return wk === data.next?.wk ? data.next.matches : [];
  }, [wk, weeks, data]);
  const goals = list.reduce((a, m) => a + (m.hs ?? 0) + (m.as ?? 0), 0);
  const done = list.filter((m) => m.hs != null).length;

  return (
    <>
      <h1 className="dx-sr">{t(`Premier League ${seasonName(data.season)}`, `พรีเมียร์ลีก ${seasonName(data.season)}`)}</h1>
      <div id="results" className="dx-results">
        {list.length > 0 && <Round key={wk} data={data} list={list} wk={wk} />}
        <div className="dx-weekbar">
          <button type="button" className="dx-tool" disabled={wk <= 1} onClick={() => go(wk - 1)} aria-label={t('Previous matchweek', 'นัดก่อนหน้า')}><ChevronLeft size={19} aria-hidden /></button>
          <p aria-live="polite">
            <b>{t(`${seasonName(data.season)}, matchweek ${wk}`, `${seasonName(data.season)} นัดที่ ${wk}`)}</b>
            <span>{list.length ? (done ? t(`${goals} goals in ${done} matches`, `${goals} ประตูจาก ${done} นัด`) : t('Not played yet', 'ยังไม่แข่ง')) : want && !weeks && file.state !== 'error' ? t('Loading', 'กำลังโหลด') : t('No matches listed', 'ไม่มีรายการแข่ง')}</span>
          </p>
          <button type="button" className="dx-tool" disabled={wk >= total} onClick={() => go(wk + 1)} aria-label={t('Next matchweek', 'นัดถัดไป')}><ChevronRight size={19} aria-hidden /></button>
          {wk !== data.week && <button type="button" className="dx-tool" onClick={() => { setWant(false); setWk(data.week); }}>{t('Latest', 'ล่าสุด')}</button>}
        </div>
      </div>
      <Recap2026Banner />

      <div className="dx-wrap dx-main">
        {/* Untouched, the table is the live one, including a part-played matchweek; it needs no replay file. */}
        <Standings data={data} wk={want ? wk : total} setWk={go} weeks={weeks} />
        <Leaders data={data} />
      </div>
      <Summary data={data} />
      {data.season === latest && data.next && data.next.matches.length > 0 && <Fixtures data={data} />}
      <section className="dx-wrap dx-directory" id="clubs">
        <h2>{t('All clubs since 1992', 'ทุกสโมสรตั้งแต่ปี 1992')}</h2>
        <p className="dx-lede">{t(`${Object.keys(map).length} clubs have played in the Premier League.`, `มี ${Object.keys(map).length} สโมสรที่เคยเล่นพรีเมียร์ลีก`)}</p>
        <AllClubs />
      </section>
    </>
  );
}

function Round({ data, list, wk }: { data: HomeData; list: RoundMatch[]; wk: number }) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const [sel, setSel] = useState(() => pickFeatured(data, list));
  const [view, setView] = useState<RoundMatch | null>(null);
  const m = list[Math.min(sel, list.length - 1)];
  const [file] = useFile(!m.goals && m.hasPage ? m.id : null, loadMatch);
  const goals = m.goals ?? (file.state === 'ok' ? goalsFrom(file.data.events) : []);
  const played = m.hs != null;
  return (
    <>
      <Scoreboard
        id={matchKey(m)} clubs={map} date={m.date} time={m.time} goals={goals}
        home={{ slug: m.home, name: m.home, score: m.hs }}
        away={{ slug: m.away, name: m.away, score: m.as }}
        line={[t(`Matchweek ${wk}`, `นัดที่ ${wk}`), ...(m.venue ? [m.venue] : [])]}
        action={m.id && m.hasPage
          ? <MatchLink id={m.id} className="dx-btn dx-btn-solid">{t('Open match', 'ดูรายละเอียดนัดนี้')}</MatchLink>
          : played
            ? <small className="dx-board-n">{t('No match report for this season', 'ฤดูกาลนี้ไม่มีรายงานการแข่งขัน')}</small>
            : <button type="button" className="dx-btn dx-btn-solid" onClick={() => setView(m)}>{t('Preview', 'ดูก่อนแข่ง')}</button>}
      />
      <div className="dx-rail" role="group" aria-label={t(`Matchweek ${wk} matches`, `คู่แข่งขันนัดที่ ${wk}`)}>
        {list.map((x, i) => {
          const c = matchColors(x.home, x.away, map);
          return (
            <button
              key={matchKey(x)} type="button" aria-pressed={i === sel} className="dx-tile"
              onClick={(e) => {
                setSel(i);
                e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
              }}
              aria-label={`${clubName(map[x.home], lang)} ${x.hs != null ? `${x.hs}–${x.as}` : t('v', 'พบ')} ${clubName(map[x.away], lang)}`}
            >
              <span className="dx-tile-row">
                <Crest slug={x.home} size={28} />
                <b>{x.hs ?? '–'}</b><b>{x.as ?? '–'}</b>
                <Crest slug={x.away} size={28} />
              </span>
              <span className="dx-tile-kit" aria-hidden><i style={c.home} /><i style={c.away} /></span>
            </button>
          );
        })}
      </div>
      <Preview m={view} data={data} onClose={() => setView(null)} />
    </>
  );
}

/* ---------- leaders ---------- */

type Board = LeaderKey | 'shots';
const loadPc = (s: string) => load<PcSeason>(`/data/players-compare/${s}.json`);

function Leaders({ data }: { data: HomeData }) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const [tab, setTab] = useState<Board>('goals');
  const ref = useSeen<HTMLDivElement>();
  const past = !data.leaders;
  const [file] = useFile(past && data.season >= '2014' ? data.season : null, loadPc);
  const boards = useMemo((): Partial<Record<Board, Leader[]>> => {
    if (data.leaders) return data.leaders;
    if (file.state !== 'ok') return {};
    const pool = buildPlayerPool(file.data);
    const top = (f: (p: (typeof pool)[number]) => number) => [...pool].sort((a, b) => f(b) - f(a) || a.min - b.min).slice(0, 8).filter((p) => f(p) > 0)
      .map((p) => ({ name: p.name, key: playerKey(p.name), club: p.club, num: null, v: f(p), apps: p.mp }));
    return { goals: top((p) => p.gls), assists: top((p) => p.ast), shots: top((p) => p.sh) };
  }, [data.leaders, file]);
  const label: Record<Board, string> = {
    goals: t('Goals', 'ประตู'), assists: t('Assists', 'แอสซิสต์'), xg: 'xG', chances: t('Chances', 'สร้างโอกาส'), shots: t('Shots', 'ยิง'),
  };
  const keys = Object.keys(boards) as Board[];
  const at = keys.includes(tab) ? tab : keys[0];
  const list = boards[at] ?? [];
  const top = list[0];
  const season = past ? data.season : undefined;
  const f = (v: number) => (at === 'xg' ? v.toFixed(2) : String(v));
  const one = data.summary.topScorer;

  return (
    <section id="leaders" className="dx-leaders">
      <h2>{t('League leaders', 'ดาวเด่นของลีก')}</h2>
      {top ? (
        <>
          <Tabs label={t('Leaderboard', 'หมวดผู้นำ')} value={at} onChange={setTab} options={keys.map((v) => ({ v, label: label[v], off: !boards[v]?.length }))} />
          <PlayerLink club={top.club} k={top.key} season={season} className="dx-topman" style={clubVars(map[top.club].color)}>
            <Shirt key={top.key} color={map[top.club].color} name={top.name} num={top.num} />
            <span className="dx-topman-txt">
              <Roll className="dx-topman-v" value={f(top.v)} />
              <span className="dx-topman-n">{top.name}</span>
              <span>{clubName(map[top.club], lang, true)}</span>
            </span>
          </PlayerLink>
          <div ref={ref} className="dx-rank">
            <ol key={at} start={2}>
              {list.slice(1).map((p, i) => (
                <li key={`${p.club}-${p.key}`} style={{ ...clubVars(map[p.club].color), '--k': i, '--v': p.v / top.v } as CSSProperties}>
                  <PlayerLink club={p.club} k={p.key} season={season} className="dx-rank-a">
                    <Crest slug={p.club} size={22} />
                    <span className="dx-trunc">{p.name}</span>
                    <b>{f(p.v)}</b>
                    <i className="dx-rank-bar" aria-hidden />
                  </PlayerLink>
                </li>
              ))}
            </ol>
          </div>
          <p className="dx-note">
            {data.leadersUpdated
              ? `${t('Premier League only. Opta, updated', 'เฉพาะพรีเมียร์ลีก ข้อมูล Opta อัปเดต')} ${fmtDate(data.leadersUpdated, lang)}`
              : t('Premier League only. Outfield players, fbref.', 'เฉพาะพรีเมียร์ลีก ไม่รวมผู้รักษาประตู ข้อมูล fbref')}
          </p>
        </>
      ) : file.state === 'loading' && data.season >= '2014' ? <Skeleton /> : one ? (
        <>
          <PlayerLink club={one.slug} k={playerKey(one.player)} season={season} className="dx-topman" style={clubVars(map[one.slug]?.color ?? '#777777')}>
            <Shirt color={map[one.slug]?.color ?? '#777777'} name={one.player} num={null} />
            <span className="dx-topman-txt">
              <Roll className="dx-topman-v" value={one.goals} />
              <span className="dx-topman-n">{one.player}</span>
              <span>{clubName(map[one.slug], lang, true)}</span>
            </span>
          </PlayerLink>
          <p className="dx-note">{t('Top scorer of the season. Full league leaderboards start in 2014/15; open a club to see its players.', 'ดาวซัลโวของฤดูกาล ตารางผู้นำทั้งลีกเริ่มปี 2014/15 เปิดหน้าสโมสรเพื่อดูนักเตะรายทีม')}</p>
        </>
      ) : <p className="dx-none">{t('No player totals for this season.', 'ไม่มีข้อมูลนักเตะของฤดูกาลนี้')}</p>}
    </section>
  );
}

/* ---------- season in numbers ---------- */

function Summary({ data }: { data: HomeData }) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const s = data.summary;
  const x = (label: string, m: { slug: string; value: number } | null | undefined, dec = false, sign = false) =>
    m && map[m.slug] ? { label, slug: m.slug, who: clubName(map[m.slug], lang, true), v: `${sign && m.value > 0 ? '+' : ''}${dec ? m.value.toFixed(2) : m.value}` } : null;
  const items = [
    x(data.projected || data.next ? t('Leaders, points', 'จ่าฝูง คะแนน') : t('Champions, points', 'แชมป์ คะแนน'), s.leader),
    x(t('Most goals', 'ยิงมากสุด'), s.bestAttack),
    x(t('Fewest conceded', 'เสียน้อยสุด'), s.bestDefence),
    x(t('Most clean sheets', 'คลีนชีตมากสุด'), s.cleanSheets),
    x(t('Most xG', 'xG มากสุด'), s.mostXg, true),
    x(t('Most points above xPts', 'ได้แต้มเกิน xPts มากสุด'), s.overPerformer, true, true),
    x(t('Most points below xPts', 'ได้แต้มต่ำกว่า xPts มากสุด'), s.underPerformer, true, true),
    s.topScorer && map[s.topScorer.slug] ? { label: t('Top scorer', 'ดาวซัลโว'), slug: s.topScorer.slug, who: s.topScorer.player, v: String(s.topScorer.goals) } : null,
  ].filter((i) => i != null);
  if (!items.length) return null;
  const sum = (v: 'all' | 'xg') => data.views[v].reduce((a, r) => a + r.mp, 0);
  const covered = sum('xg'), needed = sum('all');
  return (
    <section className="dx-next">
      <div className="dx-wrap">
        <h2>{t('The season in numbers', 'ฤดูกาลนี้ในตัวเลข')}</h2>
        <ul className="dx-marks8">
          {items.map((i) => (
            <li key={i.label} style={clubVars(map[i.slug].color)}>
              <ClubLink slug={i.slug}>
                <Crest slug={i.slug} size={44} />
                <span><small>{i.label}</small><b>{i.who}</b></span>
                <em>{i.v}</em>
              </ClubLink>
            </li>
          ))}
        </ul>
        {s.mostXg && covered < needed && <p className="dx-note">{t(`xG and xPts cover ${covered / 2} of ${needed / 2} league matches so far, so the xPts gaps are too large for now.`, `xG และ xPts มีข้อมูล ${covered / 2} จาก ${needed / 2} นัด ส่วนต่างจึงยังสูงเกินจริง`)}</p>}
        {!s.mostXg && <p className="dx-note">{t('xG figures start in 2014/15.', 'ข้อมูล xG เริ่มปี 2014/15')}</p>}
      </div>
    </section>
  );
}

/* ---------- fixtures and the pre-match sheet ---------- */

function Fixtures({ data }: { data: HomeData }) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const [view, setView] = useState<RoundMatch | null>(null);
  const next = data.next!;
  const days = useMemo(() => {
    const out = new Map<string, { m: RoundMatch; time: string | null }[]>();
    for (const m of next.matches) {
      const k = kickoff(m.date, m.time);
      out.set(k.date, [...(out.get(k.date) ?? []), { m, time: k.time }]);
    }
    return [...out.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [next]);
  return (
    <section className="dx-wrap dx-fixtures" id="fixtures">
      <h2>{t(`Up next, matchweek ${next.wk}`, `โปรแกรมนัดที่ ${next.wk}`)}</h2>
      <p className="dx-lede">{t('Choose a match to compare the two clubs before kick-off.', 'กดที่คู่แข่งขันเพื่อเทียบสองทีมก่อนแข่ง')}</p>
      <div className="dx-days">
        {days.map(([d, ms]) => (
          <div key={d}>
            <h3>{fmtDate(d, lang, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
            <ul>
              {ms.map(({ m, time }) => (
                <li key={`${m.home}-${m.away}`}>
                  <button type="button" className="dx-fix" onClick={() => setView(m)}>
                    <span><ClubLabel club={clubOf(map, m.home)} /></span>
                    <b>{m.hs != null ? `${m.hs}–${m.as}` : time ?? t('TBC', 'รอยืนยัน')}</b>
                    <span><ClubLabel club={clubOf(map, m.away)} /></span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <Preview m={view} data={data} onClose={() => setView(null)} />
    </section>
  );
}

const loadMeetings = () => load<Record<string, LeagueMeeting[]>>('/data/league-head-to-head.json');

function Preview({ m, data, onClose }: { m: RoundMatch | null; data: HomeData; onClose: () => void }) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const [file] = useFile(m ? 'h2h' : null, loadMeetings);
  if (!m) return null;
  const k = kickoff(m.date, m.time);
  const c = matchColors(m.home, m.away, map);
  const row = (v: 'all' | 'home' | 'away', s: string) => { const i = data.views[v].findIndex((r) => r.s === s); return { rank: i + 1, r: data.views[v][i] }; };
  const h = row('all', m.home), a = row('all', m.away), hh = row('home', m.home), aa = row('away', m.away);
  const met = file.state === 'ok' ? (file.data[[m.home, m.away].sort().join('/')] ?? []).slice(0, 5) : null;
  const duel: [string, string | number, string | number][] = h.r && a.r ? [
    [t('Position', 'อันดับ'), h.rank, a.rank], [t('Points', 'คะแนน'), h.r.pts, a.r.pts],
    [t('Goals', 'ประตูได้เสีย'), `${h.r.gf}:${h.r.ga}`, `${a.r.gf}:${a.r.ga}`],
    ...(hh.r && aa.r ? [[t('At home, away', 'ในบ้าน นอกบ้าน'), `${hh.r.w}–${hh.r.d}–${hh.r.l}`, `${aa.r.w}–${aa.r.d}–${aa.r.l}`] as [string, string, string]] : []),
  ] : [];
  const form = (s: string) => <span className="dx-form">{(data.form[s] ?? []).map((f, i) => <span key={i} title={`${f.gf}–${f.ga} ${clubName(map[f.opp], lang, true)}`}><ResultMark r={f.r} /></span>)}</span>;
  return (
    <Sheet open onClose={onClose} title={`${clubName(map[m.home], lang, true)} ${t('v', 'พบ')} ${clubName(map[m.away], lang, true)}`}>
      <div className="dx-pre">
        <div className="dx-pre-kit" aria-hidden><i style={c.home}><Crest slug={m.home} size={64} /></i><i style={c.away}><Crest slug={m.away} size={64} /></i></div>
        <p><b>{fmtDate(k.date, lang, { weekday: 'long', day: 'numeric', month: 'long' })}{k.time ? ` ${k.time}` : ''}</b>{m.venue && <span>{m.venue}</span>}{m.referee && <span>{t('Referee', 'ผู้ตัดสิน')} {m.referee}</span>}</p>
        <table className="dx-duel">
          <tbody>
            {duel.map(([l, x, y]) => <tr key={l}><td>{x}</td><th scope="row">{l}</th><td>{y}</td></tr>)}
            <tr><td>{form(m.home)}</td><th scope="row">{t('Last five', '5 นัดหลัง')}</th><td>{form(m.away)}</td></tr>
          </tbody>
        </table>
        <h3>{t('Last league meetings', 'การพบกันในลีกล่าสุด')}</h3>
        {met?.length ? (
          <ul className="dx-met">
            {met.map((x) => <li key={x.date}><time dateTime={x.date}>{fmtDate(x.date, lang, { day: 'numeric', month: 'short', year: 'numeric' })}</time><span>{clubName(map[x.home], lang, true)}</span><b>{x.score}</b><span>{clubName(map[x.away], lang, true)}</span></li>)}
          </ul>
        ) : <p>{file.state === 'loading' ? t('Loading', 'กำลังโหลด') : file.state === 'error' ? t('Past meetings could not be loaded.', 'โหลดสถิติการพบกันไม่ได้') : t('No league meetings since 1992.', 'ยังไม่เคยพบกันในลีกตั้งแต่ปี 1992')}</p>}
        <div className="dx-ctrls">
          <ClubLink slug={m.home} className="dx-btn">{clubName(map[m.home], lang, true)}</ClubLink>
          <ClubLink slug={m.away} className="dx-btn">{clubName(map[m.away], lang, true)}</ClubLink>
          {m.h2h && <a href={m.h2h} target="_blank" rel="noreferrer" className="dx-btn">{t('Full record on fbref', 'สถิติทั้งหมดใน fbref')} <ExternalLink size={15} aria-hidden /></a>}
        </div>
      </div>
    </Sheet>
  );
}
