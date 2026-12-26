'use client';

import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import type { InsightsExtendedData, PlayerLeaderRow } from '@/lib/insightsExtended';
import type { StatClub } from '@/lib/insights';
import type { QuadrantClub } from '@/lib/quadrants';
import { fmtDate, kickoff, loadSite, loadGames, useFile, useOldHash, useQuery, useT } from '../lib/client';
import { playerKey } from '../lib/key';
import { seasonName, useSeason } from '../lib/season';
import { clubName, clubVars, kitSet, matchColors, matchHex } from '../lib/theme';
import { ClubLabel, ClubLink, Crest, Notice, PlayerLink, ResultMark, Tabs } from './bits';
import { BarChart, LineChart, Scatter, type Dot } from './charts';
import { ManagersThen, StartsThen } from './InsightsPast';
import { RankMap } from './InsightsRanks';
import { DASH, DataTable, Duel, Figure, HBars, Missing, Pills, Select, ShareButton, Skeleton, Split, SubNav, n2, plus, type Bar, type Col } from './kit';

type Quads = Record<string, QuadrantClub[]>;
const loadNow = () => loadSite<InsightsExtendedData>('insights');
const loadQuads = () => loadSite<Quads>('quadrants');

const VIEWS = [
  { k: 'week', en: 'This week', th: 'สัปดาห์นี้' }, { k: 'map', en: 'Club map', th: 'แผนที่สโมสร' }, { k: 'ranks', en: 'Rankings', th: 'อันดับรายสถิติ' },
  { k: 'race', en: 'Points race', th: 'เส้นทางแต้ม' }, { k: 'finishing', en: 'Finishing', th: 'ความคม' }, { k: 'moments', en: 'Goals and drama', th: 'ประตูและดราม่า' },
  { k: 'venues', en: 'Home and away', th: 'เหย้าและเยือน' }, { k: 'then', en: 'Now and then', th: 'เทียบอดีต' }, { k: 'players', en: 'Top players', th: 'นักเตะเด่น' },
] as const;
type View = (typeof VIEWS)[number]['k'];
/** Views that follow the season picker; the others describe the season in progress. */
const ANY: View[] = ['map', 'ranks', 'finishing', 'venues'];

const OLD = {
  matchweek: { view: 'week' }, 'power-map': { view: 'map' }, 'more-quadrants': { view: 'map' }, 'rank-table': { view: 'ranks' }, races: { view: 'race' }, drama: { view: 'moments' },
  splits: { view: 'venues' }, leaders: { view: 'players' }, 'start-history': { view: 'then' }, 'manager-tracker': { view: 'then' },
};
export function Insights() {
  useOldHash(OLD);
  const { t } = useT();
  const { season, latest } = useSeason();
  const [raw, setView] = useQuery('view', 'week');
  const view = (VIEWS.find((v) => v.k === raw) ?? VIEWS[0]).k;
  const shown = ANY.includes(view) ? season : latest;
  return (
    <>
      <header className="dx-pagehead">
        <div className="dx-wrap dx-pagehead-in">
          <h1>{t('Insights', 'เจาะลึก')}</h1>
          <p>
            {t(`Premier League ${seasonName(shown)}.`, `พรีเมียร์ลีก ${seasonName(shown)}`)}
            {shown !== season && ` ${t('This part covers the season in progress. Club map, Rankings, Finishing and Home and away follow the season you picked.', 'หัวข้อนี้แสดงฤดูกาลปัจจุบัน ส่วนแผนที่สโมสร อันดับ ความคม และเหย้าเยือน จะเปลี่ยนตามฤดูกาลที่เลือก')}`}
          </p>
        </div>
      </header>
      <SubNav label={t('Insights sections', 'หัวข้อเจาะลึก')} value={view} onChange={(v) => setView(v, true)} items={VIEWS.map((v) => ({ v: v.k, label: t(v.en, v.th) }))} />
      <div className="dx-viewin" key={view}>
        {view === 'ranks' ? <WithQuads>{(q) => <RankMap rows={q[season] ?? []} />}</WithQuads>
          : view === 'map' ? <WithQuads>{(q) => <ClubMap rows={q[season] ?? []} />}</WithQuads>
          : view === 'venues' ? <WithQuads>{(q) => <Venues rows={q[season] ?? []} />}</WithQuads>
          : view === 'finishing' ? <WithQuads>{(q) => <Finishing rows={q[season] ?? []} />}</WithQuads>
          : view === 'then' ? <div className="dx-wrap dx-stack"><StartsThen /><ManagersThen /></div>
          : <WithNow>{(d) => (view === 'race' ? <Race d={d} /> : view === 'moments' ? <Moments d={d} /> : view === 'players' ? <Leaders d={d} /> : <Week d={d} />)}</WithNow>}
      </div>
    </>
  );
}

function Wait<T>({ k, get, children }: { k: string; get: () => Promise<T>; children: (d: T) => ReactNode }) {
  const { t } = useT();
  const [f, retry] = useFile(k, get);
  if (f.state === 'loading') return <div className="dx-wrap dx-stack"><Skeleton h={560} /></div>;
  if (f.state === 'error') return <Notice title={t('This section could not be loaded', 'โหลดหัวข้อนี้ไม่ได้')} action={<button type="button" className="dx-btn dx-btn-solid" onClick={retry}>{t('Try again', 'ลองใหม่')}</button>} />;
  return children(f.data);
}
const WithNow = ({ children }: { children: (d: InsightsExtendedData) => ReactNode }) => <Wait k="insights" get={loadNow}>{children}</Wait>;
const WithQuads = ({ children }: { children: (d: Quads) => ReactNode }) => <Wait k="quadrants" get={loadQuads}>{children}</Wait>;

function useNames() {
  const { lang } = useT();
  const { map } = useSeason();
  return { map, nm: (s: string) => clubName(map[s], lang, true) || s };
}
const Form = ({ r }: { r: string }) => <span className="dx-form">{[...r].map((x, i) => <ResultMark key={i} r={x} />)}</span>;

/* ---------- this week ---------- */

function Week({ d }: { d: InsightsExtendedData }) {
  const { lang, t } = useT();
  const { map, nm } = useNames();
  const [tab, setTab] = useQuery('show', d.base.preview?.games.length ? 'next' : 'last');
  const { base, table, marquee: m, roundSummary: r, leaders } = d;
  const rank = useMemo(() => new Map(table.map((x) => [x.slug, x])), [table]);
  const wk = base.round?.replace(/\D+/g, '') ?? '';
  const lead = table[0], back = [...table].sort((a, b) => a.ga - b.ga || a.rank - b.rank)[0], hot = base.form[0], boot = leaders.scorers[0];
  const facts = [
    lead && { slug: lead.slug, l: t('Top of the table', 'จ่าฝูง'), who: nm(lead.slug), v: String(lead.pts), sub: t(`points, ${n2(lead.ppg)} a match, goal difference ${plus(lead.gd, 0)}`, `แต้ม, ${n2(lead.ppg)} ต่อนัด ผลต่างประตู ${plus(lead.gd, 0)}`) },
    back && { slug: back.slug, l: t('Tightest defence', 'เกมรับแน่นที่สุด'), who: nm(back.slug), v: String(back.ga), sub: t(`conceded, ${n2(back.gaPerMp)} a match`, `ประตูที่เสีย ${n2(back.gaPerMp)} ต่อนัด`) },
    hot && { slug: hot.slug, l: t('Best over five matches', 'ฟอร์มดีที่สุด 5 นัด'), who: nm(hot.slug), v: String(hot.pts), sub: t(`of 15 points, ${hot.gf} scored and ${hot.ga} conceded`, `จาก 15 แต้ม ยิง ${hot.gf} เสีย ${hot.ga}`) },
    boot && { slug: boot.club, l: t('Leading scorer', 'ดาวซัลโว'), who: boot.name, v: String(boot.gls), sub: t(`goals and ${boot.ast} assists, ${n2(boot.ga90)} per 90`, `ประตู ${boot.ast} แอสซิสต์ ${n2(boot.ga90)} ต่อ 90 นาที`), man: playerKey(boot.name) },
  ].filter((x) => !!x);
  const c = m ? matchHex(m.home, m.away, map) : null;
  const v = m ? matchColors(m.home, m.away, map) : null;
  const ko = m ? kickoff(m.date, m.time) : null;
  return (
    <>
      {m && v && c && ko && (
        <section className="dx-marq" aria-label={t('The biggest match of the next round', 'คู่ใหญ่ของสัปดาห์หน้า')}>
          <div className="dx-marq-row">
            {(['home', 'away'] as const).map((s) => (
              <div key={s} className={`dx-half dx-half-${s}`} style={v[s]}>
                <ClubLink slug={m[s]}><Crest slug={m[s]} size={76} /><b className="dx-marq-n">{nm(m[s])}</b></ClubLink>
                <span>{t(`Position ${m[`${s}Rank`]}, ${m[`${s}Pts`]} points`, `อันดับ ${m[`${s}Rank`]}, ${m[`${s}Pts`]} แต้ม`)}</span>
                <Form r={m[`${s}Form`]} />
              </div>
            ))}
          </div>
          <div className="dx-wrap dx-marq-b">
            <div>
              <h2>{t('Biggest match next', 'คู่ใหญ่นัดถัดไป')}</h2>
              <p className="dx-lede">{fmtDate(ko.date, lang, { weekday: 'long', day: 'numeric', month: 'long' })}{ko.time && t(`, ${ko.time} Bangkok time`, ` ${ko.time} น.`)}</p>
              <a className="dx-btn dx-btn-solid dx-gap-s" href={`/clubs-compare/?clubs=${m.home},${m.away}`}>{t('Compare the two clubs', 'เทียบสองสโมสรนี้')}</a>
            </div>
            <Duel a={nm(m.home)} b={nm(m.away)} colors={[c.home, c.away]} rows={[
              { k: 'ppg', l: t('Points a match at home / away', 'แต้มต่อนัด ในบ้าน / นอกบ้าน'), a: m.homePpgAtHome, b: m.awayPpgAway, show: (x) => n2(x) },
              { k: 'gf', l: t('Goals this season', 'ประตูฤดูกาลนี้'), a: m.homeGf, b: m.awayGf }, { k: 'ga', l: t('Conceded', 'เสียประตู'), a: m.homeGa, b: m.awayGa, low: true },
            ]} />
          </div>
        </section>
      )}
      <div className="dx-wrap dx-stack">
        <section>
          <h2>{t('Where things stand', 'ภาพรวมตอนนี้')}</h2>
          <ul className="dx-marks8">
            {facts.map((x) => {
              const inner = <><Crest slug={x.slug} size={44} /><span><small>{x.l}</small><b>{x.who}</b><small>{x.sub}</small></span><em>{x.v}</em></>;
              return <li key={x.l} style={clubVars(map[x.slug]?.color ?? '#777777')}>{'man' in x && x.man ? <PlayerLink club={x.slug} k={x.man}>{inner}</PlayerLink> : <ClubLink slug={x.slug}>{inner}</ClubLink>}</li>;
            })}
          </ul>
          <CompareTop d={d} />
        </section>
        <section>
          <div className="dx-sechead">
            <h2>{tab === 'next' && base.preview ? t(`Matchweek ${base.preview.wk}`, `สัปดาห์ที่ ${base.preview.wk}`) : t(`Matchweek ${wk} results`, `ผลสัปดาห์ที่ ${wk}`)}</h2>
            {!!base.preview?.games.length && <Tabs label={t('Matches', 'การแข่งขัน')} value={tab} onChange={setTab} options={[{ v: 'next', label: t('Next', 'นัดหน้า') }, { v: 'last', label: t('Results', 'ผลล่าสุด') }]} />}
          </div>
          {tab === 'next' && base.preview ? (
            <ul className="dx-list dx-viewin">
              {base.preview.games.map((g) => {
                const k = kickoff(g.date, g.time), a = rank.get(g.home), b = rank.get(g.away);
                const side = (s: 'home' | 'away', x: typeof a) => (
                  <span className="dx-prev-s" data-side={s}><ClubLink slug={g[s]}><ClubLabel club={map[g[s]]} /></ClubLink><small>{x ? t(`Position ${x.rank}`, `อันดับ ${x.rank}`) : ''}</small><Form r={g[`${s}Form`]} /></span>
                );
                return (
                  <li key={g.home} className="dx-prev">
                    {side('home', a)}
                    <time dateTime={k.date}><b>{k.time ?? t('v', 'พบ')}</b>{fmtDate(k.date, lang, { weekday: 'short', day: 'numeric', month: 'short' })}{(a?.rank ?? 99) <= 6 && (b?.rank ?? 99) <= 6 && <strong>{t('Both in the top six', 'ท็อป 6 ทั้งคู่')}</strong>}</time>
                    {side('away', b)}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="dx-viewin">
              <p className="dx-lede">
                {t(`${r.totalGoals} goals, ${n2(r.avgGoals)} a match.`, `${r.totalGoals} ประตู ${n2(r.avgGoals)} ต่อนัด`)}
                {base.topScoring && ` ${t(`Most goals: ${nm(base.topScoring.home)} ${base.topScoring.hg}–${base.topScoring.ag} ${nm(base.topScoring.away)}.`, `ยิงกันมากสุด ${nm(base.topScoring.home)} ${base.topScoring.hg}–${base.topScoring.ag} ${nm(base.topScoring.away)}`)}`}
                {base.xgFest && ` ${t(`Most xG: ${nm(base.xgFest.home)} v ${nm(base.xgFest.away)}, ${n2((base.xgFest.homeXg ?? 0) + (base.xgFest.awayXg ?? 0))}.`, `xG รวมสูงสุด ${nm(base.xgFest.home)} พบ ${nm(base.xgFest.away)} ${n2((base.xgFest.homeXg ?? 0) + (base.xgFest.awayXg ?? 0))}`)}`}
              </p>
              <Split parts={[{ k: 'h', name: t('Home wins', 'เจ้าบ้านชนะ'), v: r.homeWins, color: 'var(--accent)' }, { k: 'd', name: t('Draws', 'เสมอ'), v: r.draws, color: 'var(--drew)' }, { k: 'a', name: t('Away wins', 'ทีมเยือนชนะ'), v: r.awayWins, color: 'var(--cl-zone)' }]} />
              <ul className="dx-list">
                {base.games.map((g) => (
                  <li key={g.home} className="dx-prev" data-done>
                    <span className="dx-prev-s" data-side="home"><ClubLink slug={g.home}><ClubLabel club={map[g.home]} /></ClubLink></span>
                    <time dateTime={g.date}><b>{g.hg}–{g.ag}</b>{fmtDate(g.date, lang)}{g.homeXg != null && g.awayXg != null && <span>xG {n2(g.homeXg)}–{n2(g.awayXg)}</span>}</time>
                    <span className="dx-prev-s" data-side="away"><ClubLink slug={g.away}><ClubLabel club={map[g.away]} /></ClubLink></span>
                  </li>
                ))}
              </ul>
              {base.games.every((g) => g.homeXg == null) && <p className="dx-note">{t('xG for this round has not been published yet.', 'ยังไม่มี xG ของสัปดาห์นี้')}</p>}
            </div>
          )}
        </section>
      </div>
    </>
  );
}

function CompareTop({ d }: { d: InsightsExtendedData }) {
  const { t } = useT();
  const [a, b] = d.leaders.scorers;
  if (!a || !b) return null;
  const s = d.base.season;
  return <a className="dx-btn dx-gap-s" href={`/players-compare/?${new URLSearchParams({ sa: s, a: a.key, sb: s, b: b.key })}`}>{t(`Compare ${a.name} with ${b.name}`, `เทียบ ${a.name} กับ ${b.name}`)}</a>;
}

/* ---------- club map ---------- */

const MAPS = ['power', 'finish', 'quality', 'venue', 'shots', 'clean'] as const;
function ClubMap({ rows }: { rows: QuadrantClub[] }) {
  const { t } = useT();
  const { season, latest } = useSeason();
  const { map, nm } = useNames();
  const [raw, setKind] = useQuery('map', 'power');
  const kind = MAPS.find((x) => x === raw) ?? 'power';
  const anyXg = rows.some((r) => r.xg != null && r.xga != null);
  const [src, setSrc] = useQuery('by', 'xg');
  const xg = src === 'xg' && anyXg;
  const [club, setClub] = useState('');
  const per = t(' a match', ' ต่อนัด');
  const defs: Record<(typeof MAPS)[number], { l: string; lede: string; x: string; y: string; get: (r: QuadrantClub) => [number | null, number | null]; xFlip?: boolean; yFlip?: boolean; zero?: boolean; corners: [string, string, string, string]; xgOnly?: boolean; fy?: (v: number) => string }> = {
    power: {
      l: t('Attack and defence', 'รุกและรับ'), lede: t('Further right scores more. Higher up concedes less.', 'ยิ่งขวายิ่งยิงมาก ยิ่งสูงยิ่งเสียน้อย'),
      x: xg ? `xG${per}` : t('Goals a match', 'ประตูต่อนัด'), y: xg ? `xGA${per}` : t('Conceded a match', 'เสียต่อนัด'), get: (r) => (xg ? [r.xg, r.xga] : [r.gf, r.gaTot / r.mp]), yFlip: true,
      corners: [t('Solid, few goals', 'รับแน่น ยิงน้อย'), t('Strong at both ends', 'แข็งแกร่งทั้งรุกและรับ'), t('Struggling at both ends', 'ฝืดทั้งรุกและรับ'), t('Open matches', 'เกมเปิดแลก')],
    },
    finish: { l: t('Chances and finishing', 'โอกาสและความคม'), lede: t('Above the line means more goals than the chances suggest.', 'เหนือเส้นคือยิงได้มากกว่าโอกาสที่มี'), x: `xG${per}`, y: t('Goals minus xG, a match', 'ประตูลบ xG ต่อนัด'), get: (r) => [r.xg, r.xg == null || r.xgGf == null ? null : r.xgGf - r.xg], zero: true, xgOnly: true, corners: [t('Few chances, taken well', 'โอกาสน้อยแต่คม'), t('Many chances, taken well', 'โอกาสมากและคม'), t('Few chances, wasted', 'โอกาสน้อยและเสียเปล่า'), t('Many chances, wasted', 'โอกาสมากแต่เสียเปล่า')] },
    quality: { l: t('Chances and points', 'โอกาสและแต้ม'), lede: t('Do the points match the balance of chances?', 'แต้มสมกับโอกาสที่สร้างและเสียไหม'), x: t('xG difference a match', 'ผลต่าง xG ต่อนัด'), y: t('Points a match', 'แต้มต่อนัด'), get: (r) => [r.xg == null || r.xga == null ? null : r.xg - r.xga, r.xgPpg], xgOnly: true, corners: [t('More points than expected', 'แต้มเกินรูปเกม'), t('Good and rewarded', 'เล่นดีและได้แต้ม'), t('Second best', 'เป็นรองทั้งสองด้าน'), t('Fewer points than deserved', 'แต้มต่ำกว่าที่ควร')] },
    venue: { l: t('Home and away', 'เหย้าและเยือน'), lede: t('Points a match at each kind of ground.', 'แต้มต่อนัดในบ้านและนอกบ้าน'), x: t('Points a match at home', 'แต้มต่อนัดในบ้าน'), y: t('Points a match away', 'แต้มต่อนัดนอกบ้าน'), get: (r) => [r.home, r.away], corners: [t('Better away', 'เก่งนอกบ้าน'), t('Good anywhere', 'ดีทุกสนาม'), t('Poor anywhere', 'แย่ทุกสนาม'), t('Better at home', 'เก่งในบ้าน')] },
    shots: { l: t('Shots and accuracy', 'การยิงและความแม่น'), lede: t('How often a club shoots, and how often it is on target.', 'ยิงบ่อยแค่ไหน และเข้ากรอบบ่อยแค่ไหน'), x: t('Shots a match', 'ยิงต่อนัด'), y: t('Shots on target %', 'ยิงตรงกรอบ %'), get: (r) => [r.shots, r.accuracy], fy: (v) => `${n2(v)}%`, corners: [t('Few but accurate', 'น้อยแต่แม่น'), t('Often and accurate', 'บ่อยและแม่น'), t('Few and wayward', 'น้อยและไม่แม่น'), t('Often but wayward', 'บ่อยแต่ไม่แม่น')] },
    clean: { l: t('Chances conceded', 'โอกาสที่เสีย'), lede: t('Further right gives up fewer chances. Higher up keeps more clean sheets.', 'ยิ่งขวายิ่งเสียโอกาสน้อย ยิ่งสูงยิ่งคลีนชีตบ่อย'), x: `xGA${per}`, y: t('Clean sheets %', 'คลีนชีต %'), get: (r) => [r.xga, r.xgClean], xFlip: true, xgOnly: true, fy: (v) => `${n2(v)}%`, corners: [t('Keeps them out anyway', 'โดนบุกแต่ไม่เสีย'), t('Secure', 'รับมั่นคง'), t('Leaky', 'รับรั่ว'), t('Unlucky at the back', 'รับดีแต่ยังเสีย')] },
  };
  const c = defs[kind];
  const pts = rows.flatMap((r) => { const [x, y] = c.get(r); return x == null || y == null ? [] : [{ r, x, y }]; });
  const dots: Dot[] = pts.map(({ r, x, y }) => ({ k: r.slug, x, y, name: nm(r.slug), color: map[r.slug]?.color ?? '#777777', crest: r.slug, note: t(`${r.pts} points, ${r.gfTot} scored, ${r.gaTot} conceded`, `${r.pts} แต้ม ยิง ${r.gfTot} เสีย ${r.gaTot}`) }));
  const avg = (k: 'x' | 'y') => pts.reduce((a, p) => a + p[k], 0) / (pts.length || 1);
  const mx = avg('x'), my = c.zero ? 0 : avg('y');
  const me = pts.find((p) => p.r.slug === club);
  const usesXg = c.xgOnly || (kind === 'power' && xg);
  const part = usesXg && rows.some((r) => r.xgMp < r.mp);
  return (
    <div className="dx-wrap dx-stack">
      <section>
        <div className="dx-ctrls dx-ctrls-tight"><Pills label={t('What to compare', 'สิ่งที่เทียบ')} value={kind} onChange={setKind} options={MAPS.map((k) => ({ v: k, label: defs[k].l }))} /></div>
        <Figure level={2} labels title={c.l} lede={c.lede} file={`club-map-${kind}-${season}`}
          side={kind === 'power' && anyXg ? <Tabs label={t('Measure', 'ตัวชี้วัด')} value={xg ? 'xg' : 'goals'} onChange={setSrc} options={[{ v: 'xg', label: 'xG' }, { v: 'goals', label: t('Goals', 'ประตู') }]} /> : undefined}>
          {(l) => (dots.length ? <Scatter dots={dots} xName={c.x} yName={c.y} xFlip={c.xFlip} yFlip={c.yFlip} mid={{ x: mx, y: my }} corners={c.corners} name={c.l} labels={l} fx={(v) => n2(v)} fy={c.fy ?? ((v) => n2(v))} h={520} picked={club ? [club] : []} onPick={(k) => setClub(club === k ? '' : k)} />
            : <Missing>{c.xgOnly ? t('xG starts in 2014/15, so this map is empty for the season you picked.', 'xG เริ่มปี 2014/15 จึงไม่มีข้อมูลของฤดูกาลที่เลือก') : t('Not recorded for this season.', 'ไม่มีข้อมูลของฤดูกาลนี้')}</Missing>)}
        </Figure>
        {dots.length > 0 && (
          <div className="dx-ctrls">
            <Select label={t('Find a club', 'เลือกสโมสร')} value={club} onChange={setClub} options={[{ v: '', label: t('Choose', 'เลือก') }, ...pts.map((p) => ({ v: p.r.slug, label: nm(p.r.slug) })).sort((a, b) => a.label.localeCompare(b.label))]} />
            <p className="dx-count" aria-live="polite">
              {me ? t(`${nm(club)}: ${c.x} ${n2(me.x)}, ${c.y} ${n2(me.y)}. `, `${nm(club)}: ${c.x} ${n2(me.x)}, ${c.y} ${n2(me.y)} `) : ''}
              {t(`Average ${n2(avg('x'))} and ${n2(avg('y'))}. ${dots.length} of ${rows.length} clubs shown.`, `ค่าเฉลี่ย ${n2(avg('x'))} และ ${n2(avg('y'))} แสดง ${dots.length} จาก ${rows.length} สโมสร`)}
            </p>
          </div>
        )}
        {part && <p className="dx-note">{t(`xG has been published for ${Math.min(...rows.map((r) => r.xgMp))} to ${Math.max(...rows.map((r) => r.xgMp))} matches per club${season === latest ? ' so far' : ''}. Both axes use only those matches.`, `มี xG ${Math.min(...rows.map((r) => r.xgMp))} ถึง ${Math.max(...rows.map((r) => r.xgMp))} นัดต่อสโมสร ทั้งสองแกนคิดจากนัดเหล่านั้น`)}</p>}
      </section>
    </div>
  );
}

/* ---------- finishing ---------- */

function Finishing({ rows }: { rows: QuadrantClub[] }) {
  const { t } = useT();
  const { season } = useSeason();
  const { map, nm } = useNames();
  const [mode, setMode] = useQuery('side', 'att');
  const [pick, setClub] = useQuery('club', '');
  // only matches with xG count on both sides of the subtraction
  const all = rows.flatMap((r) => {
    if (r.xg == null || r.xga == null || r.xgGf == null || r.xgGa == null) return [];
    const att = (r.xgGf - r.xg) * r.xgMp, def = (r.xga - r.xgGa) * r.xgMp;
    return [{ slug: r.slug, n: r.xgMp, att, def, net: att + def }];
  });
  const k = mode === 'def' || mode === 'net' ? mode : 'att';
  const list = [...all].sort((a, b) => b[k] - a[k]);
  const club = rows.some((r) => r.slug === pick) ? pick : list[0]?.slug ?? '';
  const [g] = useFile(club || null, loadGames);
  const run = useMemo(() => {
    if (g.state !== 'ok') return [];
    const l = g.data.filter((m) => m.season === season && m.competition === 'Premier League' && m.gf != null && m.xg != null).sort((a, b) => a.date.localeCompare(b.date));
    return l.map((m, i) => ({ d: m.date, gf: l.slice(0, i + 1).reduce((a, x) => a + (x.gf ?? 0), 0), xg: l.slice(0, i + 1).reduce((a, x) => a + (x.xg ?? 0), 0) }));
  }, [g, season]);
  if (!all.length) return <div className="dx-wrap dx-stack"><Missing>{t('xG starts in 2014/15, so there is nothing to compare for the season you picked.', 'xG เริ่มปี 2014/15 จึงไม่มีข้อมูลเทียบของฤดูกาลที่เลือก')}</Missing></div>;
  const last = run[run.length - 1];
  const bars: Bar[] = list.map((r) => ({ k: r.slug, name: <ClubLink slug={r.slug}><ClubLabel club={map[r.slug]} size={20} /></ClubLink>, v: r[k], color: map[r.slug]?.color ?? '#777777', show: plus(r[k]) }));
  const top = list[0], low = list[list.length - 1];
  const part = rows.some((r) => r.xgMp < r.mp);
  return (
    <div className="dx-wrap dx-stack">
      <Figure level={2} title={k === 'att' ? t('Goals above or below xG', 'ประตูเทียบกับ xG') : k === 'def' ? t('Goals prevented against xG', 'ประตูที่ป้องกันได้เทียบ xGA') : t('Goal difference against xG difference', 'ผลต่างประตูเทียบผลต่าง xG')} file={`xg-gap-${k}-${season}`}
        lede={t(`${nm(top.slug)} gained most, ${plus(top[k])}. ${nm(low.slug)} lost most, ${plus(low[k])}.`, `${nm(top.slug)} ได้มากที่สุด ${plus(top[k])} ส่วน ${nm(low.slug)} เสียมากที่สุด ${plus(low[k])}`)}
        side={<Tabs label={t('Side of the game', 'ด้านของเกม')} value={k} onChange={setMode} options={[{ v: 'att', label: t('Attack', 'รุก') }, { v: 'def', label: t('Defence', 'รับ') }, { v: 'net', label: t('Both', 'รวม') }]} />}>
        <HBars items={bars} />
      </Figure>
      {part && <p className="dx-note">{t('Only matches with published xG are counted, for goals as well as xG.', 'นับเฉพาะนัดที่มี xG ทั้งฝั่งประตูจริงและ xG')}</p>}
      <Figure level={2} title={t(`${nm(club)}: goals and xG added up`, `${nm(club)}: ประตูและ xG สะสม`)} file={`xg-run-${club}-${season}`}
        lede={last && t(`${last.gf} goals from ${n2(last.xg)} xG in ${run.length} matches: ${plus(last.gf - last.xg)}.`, `${last.gf} ประตู จาก xG ${n2(last.xg)} ใน ${run.length} นัด: ${plus(last.gf - last.xg)}`)}
        side={<Select hideLabel label={t('Club', 'สโมสร')} value={club} onChange={setClub} options={rows.map((r) => ({ v: r.slug, label: nm(r.slug) })).sort((a, b) => a.label.localeCompare(b.label))} />}>
        {g.state === 'loading' ? <Skeleton h={300} /> : run.length ? <LineChart name={t('Goals and xG', 'ประตูและ xG')} zero x={run.map((_, i) => String(i + 1))} xFull={(i) => t(`Match ${i + 1}`, `นัดที่ ${i + 1}`)} series={[{ k: 'gf', name: t('Goals', 'ประตู'), color: map[club]?.color ?? '#777777', v: run.map((r) => r.gf) }, { k: 'xg', name: 'xG', color: 'var(--ink-2)', v: run.map((r) => r.xg), dash: true }]} show={(v, s) => (s.k === 'gf' ? String(v) : n2(v))} /> : <Missing>{t('No matches with xG.', 'ไม่มีนัดที่มี xG')}</Missing>}
      </Figure>
    </div>
  );
}

/* ---------- points race ---------- */

function Race({ d }: { d: InsightsExtendedData }) {
  const { t } = useT();
  const { map, nm } = useNames();
  const [raw, setSet] = useQuery('race', 'title');
  const k = raw === 'europe' || raw === 'survival' ? raw : 'title';
  const list = k === 'title' ? d.pointsRace.slice(0, 5) : k === 'europe' ? d.pointsRace.slice(3, 9) : d.pointsRace.slice(-6);
  const n = Math.max(1, ...list.map((c) => c.series.length));
  const kits = kitSet(list.map((c) => map[c.slug]));
  const rows = d.base.projections.map((p) => ({ ...p, ppg: d.table.find((r) => r.slug === p.slug)?.ppg ?? null, move: p.cur - p.projRank }));
  type P = (typeof rows)[number];
  const cols: Col<P>[] = [
    { k: 'ppg', h: t('Points a match', 'แต้มต่อนัด'), v: (r) => r.ppg, dec: 2 }, { k: 'pts', h: t('Points after 38', 'แต้มหลัง 38 นัด'), v: (r) => r.projPts, dec: 2 },
    { k: 'move', h: t('Against now', 'เทียบตอนนี้'), full: t('Places gained or lost against the table now', 'อันดับที่ขึ้นหรือลงเทียบตารางตอนนี้'), v: (r) => r.move, f: (r) => <span className={r.move > 0 ? 'dx-up' : r.move < 0 ? 'dx-down' : ''}>{r.move ? Math.abs(r.move) : DASH}</span> },
  ];
  return (
    <div className="dx-wrap dx-stack">
      <Figure level={2} labels title={k === 'title' ? t('The title race', 'ลุ้นแชมป์') : k === 'europe' ? t('The race for Europe', 'ลุ้นไปยุโรป') : t('The fight to stay up', 'หนีตกชั้น')} file={`points-race-${k}`}
        lede={list.map((c) => `${nm(c.slug)} ${c.pts}`).join(', ')}
        side={<Tabs label={t('Part of the table', 'ช่วงของตาราง')} value={k} onChange={setSet} options={[{ v: 'title', label: t('Top five', '5 อันดับแรก') }, { v: 'europe', label: t('4th to 9th', 'อันดับ 4-9') }, { v: 'survival', label: t('Bottom six', '6 อันดับท้าย') }]} />}>
        {(l) => <LineChart name={t('Points after each match', 'แต้มหลังแต่ละนัด')} zero h={400} labels={l} x={Array.from({ length: n }, (_, i) => String(i + 1))} xFull={(i) => t(`After match ${i + 1}`, `หลังนัดที่ ${i + 1}`)} dec={0} series={list.map((c, i) => ({ k: c.slug, name: nm(c.slug), color: kits[i], v: Array.from({ length: n }, (_, m) => c.series[m]?.pts ?? null) }))} />}
      </Figure>
      <Figure level={2} title={t('If this pace holds', 'ถ้าทำแต้มอัตรานี้ต่อไป')} file="projection" lede={t('Points so far, plus the current points a match over the games left. It takes no account of who is still to be played.', 'แต้มปัจจุบันบวกแต้มเฉลี่ยต่อนัดคูณนัดที่เหลือ ไม่ได้คิดความยากของโปรแกรม')}>
        <DataTable rows={rows} cols={cols} id={(r) => r.slug} head={t('Club', 'สโมสร')} rowAttr={(r) => ({ 'data-zone': r.projRank <= 4 ? 'cl' : r.projRank === 5 ? 'el' : r.projRank >= 18 ? 'rel' : undefined })}
          name={(r) => <><b className="dx-place">{r.projRank}</b><ClubLink slug={r.slug}><ClubLabel club={map[r.slug]} /></ClubLink></>} />
        <ul className="dx-legend"><li data-zone="cl">{t('Top four', 'ท็อปโฟร์')}</li><li data-zone="el">{t('Fifth', 'อันดับ 5')}</li><li data-zone="rel">{t('Relegation', 'ตกชั้น')}</li></ul>
      </Figure>
    </div>
  );
}

/* ---------- goals and drama ---------- */

function Block({ title, lede, l, file }: { title: string; lede?: string; l: StatClub[]; file: string }) {
  const { t } = useT();
  const { map } = useNames();
  const items: Bar[] = l.map((x) => ({ k: x.slug, name: <ClubLink slug={x.slug}><ClubLabel club={map[x.slug]} size={20} /></ClubLink>, v: x.n, color: map[x.slug]?.color ?? '#777777' }));
  return <Figure title={title} lede={lede} file={file}>{l.length ? <HBars items={items} /> : <Missing>{t('No club yet.', 'ยังไม่มีสโมสร')}</Missing>}</Figure>;
}

function Moments({ d }: { d: InsightsExtendedData }) {
  const { t } = useT();
  const { map } = useNames();
  const g = d.goalTiming, b = d.base;
  const peak = g.buckets.reduce((a, x) => (x.count > a.count ? x : a), g.buckets[0]);
  const forms = (l: typeof b.form) => (
    <ul className="dx-list">{l.map((f) => <li key={f.slug}><ClubLink slug={f.slug} className="dx-list-a"><span className="dx-list-main"><ClubLabel club={map[f.slug]} /></span><Form r={f.record} /><span className="dx-list-score">{f.pts}</span></ClubLink></li>)}</ul>
  );
  return (
    <div className="dx-wrap dx-stack">
      {g.totalGoals > 0 && (
        <section>
          <Figure level={2} labels title={t('When the goals come', 'ประตูมาตอนไหน')} file="goal-timing" lede={t(`Most came in minutes ${peak.label}: ${peak.count} of ${g.totalGoals}, or ${n2(peak.pct)}%.`, `มากที่สุดช่วงนาที ${peak.label}: ${peak.count} จาก ${g.totalGoals} ประตู หรือ ${n2(peak.pct)}%`)}>
            {(l) => <BarChart name={t('Goals by minute', 'ประตูตามนาที')} labels={l} x={g.buckets.map((x) => x.label)} xFull={(i) => t(`${g.buckets[i].label}: ${n2(g.buckets[i].pct)}% of goals`, `${g.buckets[i].label}: ${n2(g.buckets[i].pct)}% ของประตู`)} series={[{ k: 'n', name: t('Goals', 'ประตู'), color: 'var(--accent)', v: g.buckets.map((x) => x.count) }]} />}
          </Figure>
          <Split parts={[{ k: '1', name: t('First half', 'ครึ่งแรก'), v: g.firstHalf, color: 'var(--ink-2)' }, { k: '2', name: t('Second half', 'ครึ่งหลัง'), v: g.secondHalf, color: 'var(--accent)' }]} />
          <p className="dx-note">{t(`From ${g.matchesParsed} matches with goal times.`, `จาก ${g.matchesParsed} นัดที่มีเวลาประตู`)}</p>
          <div className="dx-grid2 dx-gap">
            <Block title={t('Fast starters', 'ออกตัวแรง')} lede={t('Goals in the first 30 minutes', 'ประตูใน 30 นาทีแรก')} l={g.fastStarters} file="fast-starters" />
            <Block title={t('Late scorers', 'ทีเด็ดท้ายเกม')} lede={t('Goals from minute 76 on', 'ประตูตั้งแต่นาที 76')} l={g.lateSurgeons} file="late-scorers" />
          </div>
        </section>
      )}
      <section>
        <h2>{t('Matches that turned', 'เกมที่พลิก')}</h2>
        <div className="dx-grid2 dx-gap-s">
          <Block title={t('Won from behind', 'ตามหลังแล้วชนะ')} l={b.drama.comebackWins} file="comebacks" />
          <Block title={t('Drew from behind', 'ตามหลังแล้วเสมอ')} l={b.drama.fightbacks} file="fightbacks" />
          <Block title={t('Won it after minute 80', 'ประตูชัยหลังนาที 80')} l={b.drama.lateWinners} file="late-winners" />
          <Block title={t('Led but did not win', 'นำแล้วไม่ชนะ')} l={b.drama.blownLeads} file="blown-leads" />
        </div>
      </section>
      <section>
        <h2>{t('Last five matches', '5 นัดล่าสุด')}</h2>
        <p className="dx-lede">{t('Latest result first, points on the right.', 'นัดล่าสุดอยู่ซ้ายสุด แต้มอยู่ขวา')}</p>
        <div className="dx-grid2 dx-gap-s"><div><h3>{t('In form', 'ฟอร์มดี')}</h3>{forms(b.form.slice(0, 5))}</div><div><h3>{t('Out of form', 'ฟอร์มแย่')}</h3>{forms(b.form.slice(-5).reverse())}</div></div>
      </section>
      <section>
        <h2>{t('Runs still going', 'สถิติที่ยังต่อเนื่อง')}</h2>
        <div className="dx-grid3 dx-gap-s">
          <Block title={t('Unbeaten', 'ไม่แพ้')} l={b.unbeaten} file="unbeaten" /><Block title={t('Winning', 'ชนะรวด')} l={b.winRun} file="winning" /><Block title={t('Without a win', 'ไม่ชนะ')} l={b.winless} file="winless" />
        </div>
      </section>
    </div>
  );
}

/* ---------- home and away ---------- */

function Venues({ rows }: { rows: QuadrantClub[] }) {
  const { t } = useT();
  const { season } = useSeason();
  const { map, nm } = useNames();
  const list = rows.filter((r) => r.home != null && r.away != null).map((r) => ({ slug: r.slug, h: r.home!, a: r.away!, gap: r.home! - r.away!, hp: Math.round(r.home! * r.homeMp), ap: Math.round(r.away! * r.awayMp) }));
  type R = (typeof list)[number];
  const most = [...list].sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))[0];
  const cols: Col<R>[] = [
    { k: 'h', h: t('At home', 'ในบ้าน'), full: t('Points a match at home', 'แต้มต่อนัดในบ้าน'), v: (r) => r.h, f: (r) => <Bar3 v={r.h} />, best: true }, { k: 'a', h: t('Away', 'นอกบ้าน'), full: t('Points a match away', 'แต้มต่อนัดนอกบ้าน'), v: (r) => r.a, f: (r) => <Bar3 v={r.a} />, best: true },
    { k: 'gap', h: t('Gap', 'ต่างกัน'), v: (r) => Math.abs(r.gap), f: (r) => plus(r.gap) }, { k: 'hp', h: t('Home points', 'แต้มในบ้าน'), v: (r) => r.hp }, { k: 'ap', h: t('Away points', 'แต้มนอกบ้าน'), v: (r) => r.ap },
  ];
  return (
    <div className="dx-wrap dx-stack">
      <Figure level={2} title={t('Points a match, home and away', 'แต้มต่อนัด ในบ้านและนอกบ้าน')} file={`home-away-${season}`} lede={most && t(`${nm(most.slug)} differ most: ${n2(most.h)} at home and ${n2(most.a)} away.`, `${nm(most.slug)} ต่างกันมากที่สุด: ในบ้าน ${n2(most.h)} นอกบ้าน ${n2(most.a)}`)}>
        <DataTable rows={list} cols={cols} id={(r) => r.slug} head={t('Club', 'สโมสร')} name={(r) => <ClubLink slug={r.slug}><ClubLabel club={map[r.slug]} /></ClubLink>} initial={{ k: 'h', dir: 1 }} rowStyle={(r) => clubVars(map[r.slug]?.color ?? '#777777')} empty={t('No results yet this season.', 'ฤดูกาลนี้ยังไม่มีผล')} />
      </Figure>
    </div>
  );
}
const Bar3 = ({ v }: { v: number }) => <span className="dx-minbar dx-minbar-w" style={{ '--v': v / 3 } as CSSProperties}>{n2(v)}</span>;

/* ---------- players ---------- */

function Leaders({ d }: { d: InsightsExtendedData }) {
  const { t } = useT();
  const { map } = useNames();
  const col = (title: string, l: PlayerLeaderRow[], v: (r: PlayerLeaderRow) => string, sub: (r: PlayerLeaderRow) => string, lede?: string) => (
    <div>
      <h3>{title}</h3>{lede && <p className="dx-sub">{lede}</p>}
      <ol className="dx-list">
        {l.map((p, i) => (
          <li key={p.key} style={clubVars(map[p.club]?.color ?? '#777777')}>
            <PlayerLink club={p.club} k={playerKey(p.name)} className="dx-list-a"><span className="dx-num">{i + 1}</span><Crest slug={p.club} size={26} /><span className="dx-list-main"><b>{p.name}</b><small>{sub(p)}</small></span><span className="dx-list-score">{v(p)}</span></PlayerLink>
          </li>
        ))}
      </ol>
    </div>
  );
  return (
    <div className="dx-wrap dx-stack">
      <section>
        <div className="dx-sechead"><h2>{t('League players this season', 'นักเตะในลีกฤดูกาลนี้')}</h2><ShareButton /></div>
        <CompareTop d={d} />
        <div className="dx-grid3 dx-gap-s">
          {col(t('Goals', 'ประตู'), d.leaders.scorers, (r) => String(r.gls), (r) => t(`${r.ast} assists, ${r.min} minutes`, `${r.ast} แอสซิสต์ ${r.min} นาที`))}
          {col(t('Assists', 'แอสซิสต์'), d.leaders.assisters, (r) => String(r.ast), (r) => t(`${r.gls} goals, ${r.min} minutes`, `${r.gls} ประตู ${r.min} นาที`))}
          {col(t('Goals and assists per 90 minutes', 'ประตูและแอสซิสต์ต่อ 90 นาที'), d.leaders.ga90, (r) => n2(r.ga90), (r) => t(`${r.gls} goals, ${r.ast} assists`, `${r.gls} ประตู ${r.ast} แอสซิสต์`), t('At least 30% of the minutes', 'ลงเล่นอย่างน้อย 30% ของเวลา'))}
        </div>
      </section>
    </div>
  );
}
