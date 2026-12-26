'use client';

import { useMemo, type CSSProperties } from 'react';
import { ChevronDown, Trophy } from 'lucide-react';
import type { EuroCampaign, EuroComp, EuroFinalRow, EuropeData } from '@/lib/europe';
import { fmtDate, kickoff, loadSite, useFile, useOldHash, useQuery, useSeen, useT, writeQuery } from '../lib/client';
import { seasonName, useSeason } from '../lib/season';
import { clubName } from '../lib/theme';
import { ClubLabel, ClubLink, Crest, MatchLink, Notice, ResultMark, Tabs } from './bits';
import { DASH, DataTable, Figure, Missing, Pills, Skeleton, SubNav, pc, type Col } from './kit';

const loadEurope = () => loadSite<EuropeData>('europe');

const CUPS: { k: EuroComp; id: string; en: string; th: string }[] = [
  { k: 'Champions League', id: 'ucl', en: 'Champions League', th: 'แชมเปียนส์ลีก' },
  { k: 'Europa League', id: 'uel', en: 'Europa League', th: 'ยูโรปาลีก' },
  { k: 'Conference League', id: 'uecl', en: 'Conference League', th: 'คอนเฟอเรนซ์ลีก' },
  { k: 'UEFA Super Cup', id: 'usc', en: 'Super Cup', th: 'ซูเปอร์คัพ' },
];
const cup = (c: EuroComp) => CUPS.find((x) => x.k === c)!;
/** Steps of a campaign, in playing order. */
const STEPS: { en: string; th: string }[] = [
  { en: 'Group', th: 'แบ่งกลุ่ม' }, { en: 'Last 32', th: '32 ทีม' }, { en: 'Last 16', th: '16 ทีม' }, { en: 'Quarter', th: '8 ทีม' }, { en: 'Semi', th: 'รองฯ' }, { en: 'Final', th: 'ชิง' }, { en: 'Won', th: 'แชมป์' },
];
const REACHED: Record<EuroCampaign['stageCode'], number> = { qual: 0, ongoing: 1, group: 1, kpo: 2, r32: 2, r16: 3, qf: 4, sf: 5, final: 6, winner: 7 };
const VIEWS = [{ v: 'season', en: 'Season', th: 'รายฤดูกาล' }, { v: 'history', en: 'All seasons', th: 'ทุกฤดูกาล' }, { v: 'finals', en: 'Finals and trophies', th: 'นัดชิงและแชมป์' }, { v: 'record', en: 'Club records', th: 'สถิติสโมสร' }] as const;
type View = (typeof VIEWS)[number]['v'];

const OLD = { matrix: { view: 'history' }, finals: { view: 'finals' }, leaderboard: { view: 'record' } };
export function Europe() {
  useOldHash(OLD);
  const { t } = useT();
  const [f, retry] = useFile('europe', loadEurope);
  const [raw, setView] = useQuery('view', 'season');
  const view: View = VIEWS.find((v) => v.v === raw)?.v ?? 'season';
  const d = f.state === 'ok' ? f.data : null;
  return (
    <>
      <header className="dx-pagehead">
        <div className="dx-wrap dx-pagehead-in">
          <h1>{t('Premier League in Europe', 'พรีเมียร์ลีกในยุโรป')}</h1>
          <p>{d ? t(`${d.totals.trophies} trophies since 1992. ${d.totals.uniqueClubs} clubs have played ${d.totals.totalMatches.toLocaleString('en-GB')} matches and won ${pc(d.totals.overallWinPct)} of them.`, `${d.totals.trophies} แชมป์ตั้งแต่ปี 1992 มี ${d.totals.uniqueClubs} สโมสรลงเล่นรวม ${d.totals.totalMatches.toLocaleString('en-GB')} นัด ชนะ ${pc(d.totals.overallWinPct)}`) : ' '}</p>
        </div>
      </header>
      <SubNav label={t('Europe sections', 'หัวข้อยุโรป')} value={view} onChange={(v) => setView(v, true)} items={VIEWS.map((v) => ({ v: v.v, label: t(v.en, v.th) }))} />
      {f.state === 'loading' && <div className="dx-wrap dx-stack"><Skeleton h={560} /></div>}
      {f.state === 'error' && <Notice title={t('European results could not be loaded', 'โหลดผลบอลยุโรปไม่ได้')} action={<button type="button" className="dx-btn dx-btn-solid" onClick={retry}>{t('Try again', 'ลองใหม่')}</button>} />}
      {d && <div className="dx-viewin dx-wrap dx-stack" key={view}>{view === 'history' ? <History d={d} /> : view === 'finals' ? <Finals d={d} /> : view === 'record' ? <Records d={d} /> : <Season d={d} />}</div>}
    </>
  );
}

function useNames() {
  const { lang } = useT();
  const { map } = useSeason();
  return { map, nm: (s: string) => clubName(map[s], lang, true) || s };
}
const score = (m: { gf: number | null; ga: number | null; gfPens: number | null; gaPens: number | null }) => (m.gf == null || m.ga == null ? null : `${m.gf}–${m.ga}${m.gfPens != null && m.gaPens != null ? ` (${m.gfPens}–${m.gaPens})` : ''}`);
const wdl = (c: { w: number; d: number; l: number }, t: (a: string, b: string) => string) => t(`${c.w} won, ${c.d} drawn, ${c.l} lost`, `ชนะ ${c.w} เสมอ ${c.d} แพ้ ${c.l}`);

/* ---------- one season ---------- */

function Season({ d }: { d: EuropeData }) {
  const { t } = useT();
  const { season, latest } = useSeason();
  const s = d.bySeason.find((x) => x.season === season);
  if (!s?.campaigns.length) return <section><Missing>{t(`No Premier League club has a European match on record in ${seasonName(season)}. Pick another season at the top.`, `ไม่มีบันทึกเกมยุโรปของทีมพรีเมียร์ลีกในฤดูกาล ${seasonName(season)} เลือกฤดูกาลอื่นได้ด้านบน`)}</Missing></section>;
  const next = season === latest ? d.upcoming : [];
  const counts = CUPS.flatMap((c) => { const n = s.campaigns.filter((x) => x.competition === c.k).length; return n ? [`${t(c.en, c.th)} ${n}`] : []; }).join(', ');
  return (
    <>
      <section>
        <h2>{t(`How far they went in ${seasonName(season)}`, `${seasonName(season)} ไปได้ไกลแค่ไหน`)}</h2>
        <p className="dx-lede">
          {t(`${s.uniqueClubs} clubs in Europe: ${counts}.`, `${s.uniqueClubs} สโมสรในยุโรป: ${counts}`)}
          {s.trophiesWon > 0 && ` ${t(`${s.trophiesWon} ${s.trophiesWon > 1 ? 'trophies' : 'trophy'} won.`, `ได้ ${s.trophiesWon} แชมป์`)}`}
          {' '}{t('Press a club to see its matches.', 'กดที่สโมสรเพื่อดูทุกนัด')}
        </p>
        {CUPS.map((c) => {
          const list = s.campaigns.filter((x) => x.competition === c.k);
          return list.length ? <Cup key={c.k} c={c} list={list} /> : null;
        })}
      </section>
      {next.length > 0 && <Next list={next} />}
    </>
  );
}

function Cup({ c, list }: { c: (typeof CUPS)[number]; list: EuroCampaign[] }) {
  const { t } = useT();
  const seen = useSeen<HTMLDivElement>();
  const single = c.id === 'usc';
  return (
    <div className="dx-euro" data-cup={c.id} ref={seen}>
      <div className="dx-euro-h"><h3>{t(c.en, c.th)}</h3>{!single && <ol aria-hidden>{STEPS.map((x) => <li key={x.en}>{t(x.en, x.th)}</li>)}</ol>}</div>
      <ul>{list.map((x, i) => <Run key={x.slug} c={x} id={c.id} i={i} single={single} />)}</ul>
    </div>
  );
}

function Run({ c, id, i, single }: { c: EuroCampaign; id: string; i: number; single: boolean }) {
  const { lang, t } = useT();
  const { map } = useNames();
  const [open, setOpen] = useQuery('open', '');
  const key = `${id}-${c.slug}`;
  const on = open === key;
  const n = REACHED[c.stageCode];
  const stage = lang === 'th' ? c.stageTh : c.stageEn;
  return (
    <li id={key}>
      <button type="button" className="dx-euro-r" aria-expanded={on} onClick={() => setOpen(on ? '' : key)}>
        <ChevronDown size={16} aria-hidden />
        <span className="dx-euro-c"><ClubLabel club={map[c.slug]} size={28} />{c.droppedFromUcl && <small>{t('moved from the Champions League', 'ตกมาจากแชมเปียนส์ลีก')}</small>}</span>
        {!single && <span className="dx-euro-t" aria-hidden style={{ '--n': n, '--k': i } as CSSProperties} data-live={c.stageCode === 'ongoing' || undefined}>{STEPS.map((x, k) => <i key={x.en} data-on={k < n || undefined} />)}</span>}
        <span className="dx-euro-s">{c.stageCode === 'winner' && <Trophy size={16} aria-hidden />}{stage}</span>
        <span className="dx-euro-n">{wdl(c, t)}<small>{t(`${c.gf} scored, ${c.ga} conceded, ${pc(c.winPct)} won`, `ยิง ${c.gf} เสีย ${c.ga} ชนะ ${pc(c.winPct)}`)}</small></span>
      </button>
      {on && (
        <div className="dx-euro-log">
          <ul>
            {c.matches.map((m, k) => {
              const ko = m.result == null ? kickoff(m.date, m.time) : null;
              const line = (
                <>
                  <time dateTime={m.date}>{fmtDate(ko?.date ?? m.date, lang, { day: 'numeric', month: 'short', year: '2-digit' })}</time>
                  <span className="dx-euro-opp"><Crest slug={null} name={m.opponent} size={22} /><span>{m.opponent ?? DASH}<small>{m.venue === 'Home' ? t('Home', 'เหย้า') : m.venue === 'Away' ? t('Away', 'เยือน') : t('Neutral', 'สนามกลาง')}{m.round ? `, ${m.round}` : ''}</small></span>
                  </span><b>{score(m) ?? ko?.time ?? DASH}</b>
                  {m.result ? <ResultMark r={m.result} /> : <i />}
                </>
              );
              return <li key={k}>{m.matchId && m.result ? <MatchLink id={m.matchId}>{line}</MatchLink> : <div>{line}</div>}</li>;
            })}
          </ul>
          <ClubLink slug={c.slug} view="matches" className="dx-btn">{t(`All matches of ${clubName(map[c.slug], lang, true)}`, `ทุกนัดของ ${clubName(map[c.slug], lang, true)}`)}</ClubLink>
        </div>
      )}
    </li>
  );
}

function Next({ list }: { list: EuropeData['upcoming'] }) {
  const { lang, t } = useT();
  const { map } = useNames();
  const [all, setAll] = useQuery('next', '');
  const days = [...new Set((all ? list : list.slice(0, 9)).map((u) => kickoff(u.date, u.time).date))].map((day) => ({ day, l: (all ? list : list.slice(0, 9)).filter((u) => kickoff(u.date, u.time).date === day) }));
  return (
    <section>
      <h2>{t('Next European fixtures', 'โปรแกรมยุโรปนัดถัดไป')}</h2>
      <p className="dx-lede">{t(`${list.length} matches scheduled. Kick-off in Bangkok time.`, `รอแข่ง ${list.length} นัด เวลาไทย`)}</p>
      <div className="dx-euro-next">
        {days.map(({ day, l }) => (
          <div key={day}>
            <h3>{fmtDate(day, lang, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
            <ul>{l.map((u) => (
              <li key={`${u.slug}${u.competition}`}>
                <time>{kickoff(u.date, u.time).time ?? DASH}</time>
                <ClubLink slug={u.slug} view="matches"><ClubLabel club={map[u.slug]} size={24} /></ClubLink>
                <span>{u.venue === 'Home' ? t(`home to ${u.opponent ?? DASH}`, `เหย้า พบ ${u.opponent ?? DASH}`) : u.venue === 'Away' ? t(`away to ${u.opponent ?? DASH}`, `เยือน ${u.opponent ?? DASH}`) : t(`against ${u.opponent ?? DASH}`, `พบ ${u.opponent ?? DASH}`)}<small>{t(cup(u.competition).en, cup(u.competition).th)}</small></span>
              </li>
            ))}</ul>
          </div>
        ))}
      </div>
      {list.length > 9 && <button type="button" className="dx-btn dx-gap-s" aria-expanded={!!all} onClick={() => setAll(all ? '' : '1')}>{all ? t('Show fewer', 'แสดงน้อยลง') : t(`Show all ${list.length}`, `แสดงทั้งหมด ${list.length} นัด`)}</button>}
    </section>
  );
}

/* ---------- every season ---------- */

/** Opens a campaign on the season view. */
function useOpen() {
  const { setSeason } = useSeason();
  return (c: { season: string; slug: string; competition: EuroComp }) => {
    const key = `${cup(c.competition).id}-${c.slug}`;
    setSeason(c.season);
    writeQuery({ view: null, open: key }, true);
    setTimeout(() => document.getElementById(key)?.scrollIntoView({ block: 'center' }), 60);
  };
}

function History({ d }: { d: EuropeData }) {
  const { lang, t } = useT();
  const { map, nm } = useNames();
  const { setSeason } = useSeason();
  const go = useOpen();
  const [form, setForm] = useQuery('as', '');
  const by = useMemo(() => {
    const m = new Map<string, EuroCampaign[]>();
    for (const s of d.bySeason) for (const c of s.campaigns) if (c.competition !== 'UEFA Super Cup') m.set(`${c.slug}|${c.season}`, [...(m.get(`${c.slug}|${c.season}`) ?? []), c]);
    return m;
  }, [d]);
  const seasons = [...d.seasons].sort().reverse();
  const stage = (c: EuroCampaign) => (lang === 'th' ? c.stageTh : c.stageEn);
  const toSeason = (s: string) => { setSeason(s); writeQuery({ view: null, open: null }, true); window.scrollTo({ top: 0 }); };
  return (
    <Figure level={2} title={t('Who qualified, and how far they got', 'ใครได้ไป และไปได้ไกลแค่ไหน')} file="europe-history" lede={t('The fuller the square, the further the club went. Press one to see its matches.', 'ช่องยิ่งเต็ม ยิ่งไปได้ไกล กดเพื่อดูผลทุกนัด')}
      side={<Tabs label={t('Show as', 'แสดงแบบ')} value={form === 'years' ? 'years' : 'grid'} onChange={(v) => setForm(v === 'years' ? 'years' : '')} options={[{ v: 'grid', label: t('Grid', 'ตาราง') }, { v: 'years', label: t('Year by year', 'ไล่ตามปี') }]} />}>
      <ul className="dx-euro-key">{CUPS.slice(0, 3).map((c) => <li key={c.id} data-cup={c.id}><i aria-hidden />{t(c.en, c.th)}</li>)}<li><Trophy size={14} aria-hidden />{t('Won it', 'ได้แชมป์')}</li></ul>
      {form === 'years' ? (
        <ol className="dx-euro-years">
          {seasons.map((s) => {
            const l = d.bySeason.find((x) => x.season === s)?.campaigns.filter((c) => c.competition !== 'UEFA Super Cup') ?? [];
            return (
              <li key={s}>
                <h3><button type="button" onClick={() => toSeason(s)}>{seasonName(s)}</button></h3>
                {l.length ? <ul>{l.map((c) => <li key={`${c.slug}${c.competition}`} data-cup={cup(c.competition).id}><button type="button" onClick={() => go(c)}><i aria-hidden /><Crest slug={c.slug} size={24} /><span>{nm(c.slug)}<small>{t(cup(c.competition).en, cup(c.competition).th)}, {stage(c)}</small></span>{c.stageCode === 'winner' && <Trophy size={16} aria-hidden />}</button></li>)}</ul> : <p className="dx-none">{t('No matches on record.', 'ไม่มีบันทึก')}</p>}
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="dx-scroll" tabIndex={0} role="region" aria-label={t('Seasons in Europe by club, scrolls sideways', 'ฤดูกาลในยุโรปรายสโมสร เลื่อนซ้ายขวาได้')}>
          <table className="dx-euro-grid">
            <thead><tr><th scope="col">{t('Club', 'สโมสร')}</th><th scope="col">{t('Total', 'รวม')}</th>{seasons.map((s) => <th key={s} scope="col"><button type="button" aria-label={seasonName(s)} onClick={() => toSeason(s)}>{s.slice(2, 4)}<span>/{s.slice(7, 9)}</span></button></th>)}</tr></thead>
            <tbody>
              {d.leaderboard.map((c) => (
                <tr key={c.slug}>
                  <th scope="row"><ClubLink slug={c.slug}><ClubLabel club={map[c.slug]} size={22} /></ClubLink></th>
                  <td><b>{c.appearances}</b></td>
                  {seasons.map((s) => {
                    const l = by.get(`${c.slug}|${s}`);
                    if (!l) return <td key={s} />;
                    const show = l.find((x) => x.stageCode === 'winner') ?? l.find((x) => x.stageCode === 'final') ?? CUPS.flatMap((q) => l.filter((x) => x.competition === q.k))[0];
                    const say = `${nm(c.slug)}, ${seasonName(s)}. ${l.map((x) => `${t(cup(x.competition).en, cup(x.competition).th)}: ${stage(x)}, ${wdl(x, t)}`).join('. ')}`;
                    return <td key={s}><button type="button" data-cup={cup(show.competition).id} data-two={l.length > 1 || undefined} title={say} aria-label={say} style={{ '--v': Math.max(1, REACHED[show.stageCode]) / 7 } as CSSProperties} onClick={() => go(show)}><i aria-hidden />{show.stageCode === 'winner' && <Trophy size={13} aria-hidden />}</button></td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="dx-note">{t('A corner mark means the club played in two competitions that season. Only seasons when the club was in the Premier League are counted.', 'มุมที่มีเครื่องหมายคือปีที่เล่นสองรายการ นับเฉพาะฤดูกาลที่สโมสรอยู่ในพรีเมียร์ลีก')}</p>
    </Figure>
  );
}

/* ---------- finals ---------- */

function Finals({ d }: { d: EuropeData }) {
  const { lang, t } = useT();
  const { map, nm } = useNames();
  const go = useOpen();
  const [f, setF] = useQuery('show', '');
  const won = d.finals.filter((x) => x.won);
  const list = f === 'won' ? won : f === 'english' ? d.finals.filter((x) => x.allEnglish) : d.finals;
  // an all-English final is on file once for each club
  const seen = new Set<string>();
  const rows: EuroFinalRow[] = list.filter((x) => { const k = x.allEnglish ? `${x.date}${x.competition}` : `${x.date}${x.slug}`; if (seen.has(k)) return false; seen.add(k); return true; });
  return (
    <>
      <section>
        <h2>{t('The trophy cabinet', 'ตู้โชว์ถ้วย')}</h2>
        <div className="dx-cabinet">
          {CUPS.map((c) => {
            const l = won.filter((x) => x.competition === c.k);
            return (
              <div key={c.id} data-cup={c.id}>
                <p><b>{l.length}</b>{t(c.en, c.th)}</p>
                <ul>{l.map((x) => <li key={x.season}><button type="button" onClick={() => go(x)} aria-label={`${nm(x.slug)}, ${t(c.en, c.th)}, ${seasonName(x.season)}`}><Crest slug={x.slug} size={52} /><span aria-hidden>{x.date.slice(0, 4)}</span></button></li>)}</ul>
              </div>
            );
          })}
        </div>
      </section>
      <section>
        <div className="dx-sechead"><h2>{t('Every final', 'นัดชิงทั้งหมด')}</h2>
          <Pills label={t('Finals shown', 'นัดชิงที่แสดง')} value={f === 'won' || f === 'english' ? f : 'all'} onChange={(v) => setF(v === 'all' ? '' : v)} options={[{ v: 'all', label: t('All', 'ทั้งหมด') }, { v: 'won', label: t('Won', 'ได้แชมป์') }, { v: 'english', label: t('Between two English clubs', 'ทีมอังกฤษชิงกันเอง') }]} />
        </div>
        <p className="dx-count" aria-live="polite">{t(`${rows.length} finals`, `${rows.length} นัด`)}</p>
        <ul className="dx-euro-fin">
          {rows.map((x) => {
            const side = (slug: string | null, name: string | null, win: boolean) => <span data-win={win || undefined}>{slug && map[slug] ? <><Crest slug={slug} size={30} />{nm(slug)}</> : <><Crest slug={null} name={name} size={30} />{name ?? DASH}</>}{win && <Trophy size={16} aria-label={t('winner', 'แชมป์')} />}</span>;
            return (
              <li key={`${x.date}${x.slug}`} data-cup={cup(x.competition).id}>
                <small><i aria-hidden />{t(cup(x.competition).en, cup(x.competition).th)}<br /><time dateTime={x.date}>{fmtDate(x.date, lang, { day: 'numeric', month: 'long', year: 'numeric' })}</time></small>
                {side(x.slug, null, x.won)}
                <button type="button" onClick={() => go(x)} aria-label={t(`${nm(x.slug)} ${x.score}, open the run`, `${nm(x.slug)} ${x.score} ดูเส้นทาง`)}><b>{x.score}</b>{x.pens && <small>{t(`${x.pens} on penalties`, `จุดโทษ ${x.pens}`)}</small>}</button>
                {side(x.opponentSlug, x.opponent, !x.won)}
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

/* ---------- all-time table ---------- */

interface Rec { slug: string; appearances: number; split: string; trophies: number; finals: number; mp: number; w: number; d: number; l: number; gf: number; ga: number; best: string }

function Records({ d }: { d: EuropeData }) {
  const { lang, t } = useT();
  const { map } = useNames();
  const [c, setC] = useQuery('cup', '');
  const comp = CUPS.slice(0, 3).find((x) => x.id === c);
  const rows = useMemo((): Rec[] => {
    if (!comp) return d.leaderboard.map((r) => ({ ...r, split: CUPS.slice(0, 3).map((x, i) => [[r.uclApps, r.uelApps, r.ueclApps][i], x] as const).filter(([n]) => n).map(([n, x]) => `${t(x.en, x.th)} ${n}`).join(', '), best: lang === 'th' ? r.bestStageTh : r.bestStageEn }));
    const m = new Map<string, Rec & { top: number }>();
    for (const s of d.bySeason) for (const x of s.campaigns) {
      if (x.competition !== comp.k) continue;
      const r = m.get(x.slug) ?? { slug: x.slug, appearances: 0, split: '', trophies: 0, finals: 0, mp: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, best: '', top: -1 };
      r.appearances++; r.mp += x.mp; r.w += x.w; r.d += x.d; r.l += x.l; r.gf += x.gf; r.ga += x.ga;
      if (x.stageCode === 'winner') r.trophies++;
      if (x.stageCode === 'winner' || x.stageCode === 'final') r.finals++;
      const at = x.stageCode === 'ongoing' ? 0.5 : REACHED[x.stageCode] + 0.6;
      if (at > r.top) { r.top = at; r.best = lang === 'th' ? x.stageTh : x.stageEn; }
      m.set(x.slug, r);
    }
    return [...m.values()];
  }, [d, comp, lang, t]);
  const cols: Col<Rec>[] = [
    { k: 'n', h: t('Runs', 'ครั้ง'), full: t('Campaigns', 'จำนวนครั้งที่ลงเล่น'), v: (r) => r.appearances }, { k: 't', h: t('Trophies', 'แชมป์'), v: (r) => r.trophies }, { k: 'f', h: t('Finals', 'เข้าชิง'), v: (r) => r.finals },
    { k: 'mp', h: t('Played', 'แข่ง'), v: (r) => r.mp }, { k: 'w', h: t('Won', 'ชนะ'), v: (r) => r.w }, { k: 'd', h: t('Drew', 'เสมอ'), v: (r) => r.d }, { k: 'l', h: t('Lost', 'แพ้'), v: (r) => r.l },
    { k: 'gf', h: t('Goals', 'ยิง'), v: (r) => r.gf }, { k: 'ga', h: t('Conceded', 'เสีย'), v: (r) => r.ga }, { k: 'gd', h: '+/−', full: t('Goal difference', 'ผลต่างประตู'), v: (r) => r.gf - r.ga, sign: true },
    { k: 'pct', h: t('Win rate', 'อัตราชนะ'), v: (r) => (r.mp ? (r.w / r.mp) * 100 : null), dec: 2, suf: '%' }, { k: 'ppg', h: t('Points a match', 'แต้มต่อนัด'), v: (r) => (r.mp ? (r.w * 3 + r.d) / r.mp : null), dec: 2 },
    { k: 'best', h: t('Best run', 'ดีที่สุด'), left: true, v: (r) => r.best }, ...(comp ? [] : [{ k: 's', h: t('Competitions', 'รายการ'), left: true, v: (r: Rec) => r.split }]),
  ];
  return (
    <Figure level={2} title={t('Club records in Europe', 'สถิติสโมสรในยุโรป')} file={`europe-records${comp ? `-${comp.id}` : ''}`} lede={t('Since 1992/93, in seasons when the club was in the Premier League. Press a column to sort.', 'ตั้งแต่ 1992/93 เฉพาะฤดูกาลที่อยู่ในพรีเมียร์ลีก กดหัวคอลัมน์เพื่อเรียง')}
      side={<Pills label={t('Competition', 'รายการ')} value={comp?.id ?? 'all'} onChange={(v) => setC(v === 'all' ? '' : v)} options={[{ v: 'all', label: t('All', 'ทุกรายการ') }, ...CUPS.slice(0, 3).map((x) => ({ v: x.id, label: t(x.en, x.th) }))]} />}>
      <DataTable rows={rows} cols={cols} id={(r) => r.slug} head={t('Club', 'สโมสร')} initial={{ k: 'n', dir: 1 }} name={(r) => <ClubLink slug={r.slug}><ClubLabel club={map[r.slug]} size={24} /></ClubLink>} />
    </Figure>
  );
}
