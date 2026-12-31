'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ExternalLink } from 'lucide-react';
import { fmtDate, useSeen, useT } from '../lib/client';
import type {
  Recap2026Data, RecapClubRow, RecapGoalMoment, RecapMatchItem, RecapMiniRow, RecapPlayerRow, RecapPlayerStat,
} from '../lib/recap2026';
import { useSeason } from '../lib/season';
import { clubName, clubVars } from '../lib/theme';
import { ClubLabel, ClubLink, Crest, MatchLink, PlayerLink, Shirt, Tabs } from './bits';
import { BarChart } from './charts';
import { DataTable, Figure, Figures, HBars, Pills, SearchBox, ShareButton, Split, int, n2, pc, plus, type Bar, type Col } from './kit';

const SECTIONS = [
  { id: 'attack', en: 'Attacking Kings', th: 'ราชาเกมรุก' },
  { id: 'table', en: '2026 Table', th: 'ตารางปี 2026' },
  { id: 'carriers', en: 'Team Carriers', th: 'แบกทีม' },
  { id: 'xg', en: 'xG Performance', th: 'ผลงาน xG' },
  { id: 'drama', en: 'Comebacks & Drama', th: 'คัมแบ็กและท้ายเกม' },
  { id: 'streaks', en: 'Streaks & Halves', th: 'สถิติต่อเนื่องและครึ่งปี' },
  { id: 'venues', en: 'Home, Away & Top 5', th: 'เหย้า-เยือนและท็อป 5' },
  { id: 'chaos', en: 'Upsets, Hat-Tricks & Cards', th: 'พลิกล็อก แฮตทริก และใบเหลือง-แดง' },
  { id: 'highlights', en: 'Highlights', th: 'ไฮไลต์' },
  { id: 'sources', en: 'Sources', th: 'แหล่งข้อมูล' },
] as const;

const SOURCES = [
  {
    en: 'StatMuse — Premier League 2026 G+A',
    th: 'StatMuse — พรีเมียร์ลีก G+A ปี 2026',
    url: 'https://www.statmuse.com/fc/ask/most-goals-and-assists-in-2026-calendar-year-premier-league',
  },
  {
    en: 'StatMuse — Premier League 2026 Assists',
    th: 'StatMuse — พรีเมียร์ลีก แอสซิสต์ ปี 2026',
    url: 'https://www.statmuse.com/fc/ask?l=pl&q=most+assists+since+1%2F1',
  },
  {
    en: 'AS USA — Premier League 2026 Scorers',
    th: 'AS USA — ดาวซัลโวพรีเมียร์ลีกปี 2026',
    url: 'https://en.as.com/soccer/which-players-scored-the-most-premier-league-goals-in-2026-f202612-n/',
  },
  {
    en: 'PLStandings — 2026 Calendar-Year Table',
    th: 'PLStandings — ตารางคะแนนปีปฏิทิน 2026',
    url: 'https://www.plstandings.com/table/calendar-year',
  },
  {
    en: 'AS USA — Premier League 2026 Table',
    th: 'AS USA — ตารางพรีเมียร์ลีกปี 2026',
    url: 'https://en.as.com/soccer/premier-league-table-2026-what-the-standings-look-like-across-the-calendar-year-f202612-n/?outputType=amp',
  },
];

export function Recap2026({ data }: { data: Recap2026Data }) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const leader = data.table[0];
  const [active, setActive] = useState<string>(SECTIONS[0].id);
  const subRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const els = SECTIONS.map((s) => document.getElementById(s.id)).filter((el): el is HTMLElement => !!el);
    if (!els.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (hit?.target.id) setActive(hit.target.id);
      },
      { rootMargin: '-120px 0px -65% 0px', threshold: 0 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const box = subRef.current;
    const el = box?.querySelector<HTMLElement>('[aria-current="true"]');
    if (box && el) box.scrollLeft = el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2;
  }, [active]);

  return (
    <>
      <header className="dx-pagehead dx-r26-head">
        <div className="dx-wrap dx-pagehead-in">
          <span className="dx-r26-kicker">
            {t(
              '1 Jan – 31 Dec 2026 (Europe/London) · 2025/26 & 2026/27',
              '1 ม.ค. – 31 ธ.ค. 2026 (เวลาอังกฤษ) · ข้ามฤดูกาล 2025/26 และ 2026/27',
            )}
          </span>
          <div className="dx-sechead">
            <h1>{t('Best of 2026', 'ที่สุดของพรีเมียร์ลีก 2026')}</h1>
            <ShareButton />
          </div>
          <p>
            {t(
              'Verified Premier League calendar-year review covering every league match completed between 1 January and 31 December 2026 — spanning the second half of 2025/26 and the opening half of 2026/27. League matches only; cups and internationals excluded.',
              'สรุปผลงานพรีเมียร์ลีกเฉพาะปีปฏิทิน 2026 นับทุกเกมลีกที่แข่งจบตั้งแต่ 1 มกราคม ถึง 31 ธันวาคม 2026 รวมช่วงท้ายฤดูกาล 2025/26 และช่วงต้น 2026/27 เฉพาะเกมลีก ไม่รวมบอลถ้วยและทีมชาติ',
            )}
          </p>
          <Figures
            items={[
              {
                l: t('Completed PL matches', 'เกมลีกที่แข่งจบ'),
                v: int(data.meta.matches),
                sub: t(`${data.meta.s2526} in 2025/26 · ${data.meta.s2627} in 2026/27`, `${data.meta.s2526} นัดใน 2025/26 · ${data.meta.s2627} นัดใน 2026/27`),
              },
              {
                l: t('Total goals', 'ประตูรวม'),
                v: int(data.meta.totalGoals),
                sub: t(`${n2(data.meta.avgGoals)} goals per match`, `${n2(data.meta.avgGoals)} ประตูต่อนัด`),
              },
              {
                l: t('Clubs featured', 'สโมสรที่ลงแข่ง'),
                v: int(data.meta.clubsCount),
                sub: t(`${data.meta.fullYearCount} full-year · ${data.meta.halfYearCount} half-year`, `${data.meta.fullYearCount} ทีมเต็มปี · ${data.meta.halfYearCount} ทีมครึ่งปี`),
              },
              leader && {
                l: t('2026 points leader', 'ทีมแต้มมากสุดปี 2026'),
                v: int(leader.pts),
                sub: `${clubName(map[leader.slug], lang, true)} · ${n2(leader.ppg)} ${t('PPG', 'แต้ม/นัด')}`,
              },
            ]}
          />
        </div>
      </header>

      <nav className="dx-subnav" aria-label={t('Recap sections', 'หัวข้อสรุปปี 2026')}>
        <div ref={subRef}>
          {SECTIONS.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              aria-current={active === s.id ? 'true' : undefined}
              onClick={() => setActive(s.id)}
            >
              {t(s.en, s.th)}
            </a>
          ))}
        </div>
      </nav>

      <div className="dx-wrap dx-stack">
        <AttackingKings data={data} />
        <CalendarTable data={data} />
        <TeamCarriers data={data} />
        <XgPerformance data={data} />
        <DramaSection data={data} />
        <StreaksSection data={data} />
        <VenuesAndTop5 data={data} />
        <ChaosSection data={data} />
        <Highlights data={data} />
        <Methodology data={data} />
      </div>
    </>
  );
}

/* ---------- (a) Attacking Kings 2026 ---------- */

function AttackingKings({ data }: { data: Recap2026Data }) {
  const { t } = useT();
  return (
    <section id="attack">
      <div className="dx-sechead">
        <h2>{t('Attacking Kings 2026', 'ราชาเกมรุก 2026')}</h2>
      </div>
      <p className="dx-lede">
        {t(
          'Top 5 Premier League leaders for Goals, Assists, and Goals + Assists (G+A) across the 2026 calendar year. Tied players share the same rank, and every player tied on the Top 5 cutoff is shown.',
          'Top 5 พรีเมียร์ลีกปีปฏิทิน 2026 แยกครบทั้งประตู, แอสซิสต์ และ G+A อันดับที่เท่ากันใช้ shared rank และแสดงทุกคนที่เสมอกันตรงเส้น Top 5',
        )}
      </p>
      <div className="dx-grid3 dx-gap-s">
        <KingBoard title={t('Goals', 'ประตู')} rows={data.attackingKings.goals} />
        <KingBoard title={t('Assists', 'แอสซิสต์')} rows={data.attackingKings.assists} />
        <KingBoard title={t('Goals + Assists', 'ประตู + แอสซิสต์ (G+A)')} rows={data.attackingKings.ga} showSplit />
      </div>
      <p className="dx-note">
        {t(
          'Source: StatMuse 2026 calendar-year Premier League queries; top scorers cross-checked against AS USA. Assists follow StatMuse credited-assist definitions. Jarrod Bowen’s tally covers West Ham’s 2025/26 matches in 2026.',
          'แหล่งข้อมูล: StatMuse (สถิติเกมลีกปีปฏิทิน 2026) โดยตรวจสอบตัวเลขผู้ทำประตูกับ AS USA เพิ่มเติม การนับแอสซิสต์อ้างอิงเกณฑ์ของ StatMuse และตัวเลขของ Jarrod Bowen นับจากช่วงครึ่งหลังฤดูกาล 2025/26 กับเวสต์แฮม',
        )}
      </p>
    </section>
  );
}

function KingBoard({
  title,
  rows,
  showSplit,
}: {
  title: string;
  rows: RecapPlayerRow[];
  showSplit?: boolean;
}) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const ref = useSeen<HTMLDivElement>();
  const top = rows[0];
  if (!top) return null;

  return (
    <div className="dx-r26-board">
      <div className="dx-r26-board-h">
        <h3>{title}</h3>
        <span className="dx-sub">{t(`Top ${rows.length === 5 ? 5 : '5 (incl. ties)'}`, `Top 5${rows.length > 5 ? ' (รวมอันดับร่วม)' : ''}`)}</span>
      </div>

      <PlayerLink
        club={top.club}
        k={top.key}
        season={top.season}
        className="dx-topman dx-r26-king"
        style={clubVars(map[top.club]?.color ?? '#777777')}
      >
        <Shirt color={map[top.club]?.color ?? '#777777'} name={top.name} num={null} />
        <span className="dx-topman-txt">
          <span className="dx-topman-v">{top.v}</span>
          <span className="dx-topman-n">{top.name}</span>
          <span>
            {clubName(map[top.club], lang, true)}
            {showSplit && top.goals != null && top.assists != null ? ` · ${top.goals}G ${top.assists}A` : ''}
          </span>
        </span>
      </PlayerLink>

      <div ref={ref} className="dx-rank">
        <ol className="dx-r26-ranklist">
          {rows.slice(1).map((r, i) => (
            <li
              key={`${r.club}-${r.key}`}
              style={{ ...clubVars(map[r.club]?.color ?? '#777777'), '--k': i, '--v': r.v / top.v } as CSSProperties}
            >
              <PlayerLink club={r.club} k={r.key} season={r.season} className="dx-rank-a">
                <span className="dx-r26-pos">{r.rank}</span>
                <Crest slug={r.club} size={22} />
                <span className="dx-r26-pname">
                  <span className="dx-trunc">{r.name}</span>
                  <small>
                    {clubName(map[r.club], lang, true)}
                    {showSplit && r.goals != null && r.assists != null ? ` · ${r.goals}G ${r.assists}A` : ''}
                    {r.season === '2025-2026' ? ' (25/26)' : ''}
                  </small>
                </span>
                <b>{r.v}</b>
                <i className="dx-rank-bar" aria-hidden />
              </PlayerLink>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/* ---------- (b) 2026 Calendar-Year League Table ---------- */

type SpanFilter = 'all' | 'full' | 'half';

function CalendarTable({ data }: { data: Recap2026Data }) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const [span, setSpan] = useState<SpanFilter>('all');
  const [q, setQ] = useState('');

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return data.table.filter((r) => {
      if (span === 'full' && r.span !== 'full') return false;
      if (span === 'half' && r.span === 'full') return false;
      if (!s) return true;
      const c = map[r.slug];
      return [c?.name, c?.short, c?.th, r.slug].some((x) => x?.toLowerCase().includes(s));
    });
  }, [data.table, span, q, map]);

  const cols: Col<RecapClubRow>[] = useMemo(
    () => [
      { k: 'mp', h: t('MP', 'นัด'), full: t('Matches played', 'จำนวนนัด'), v: (r) => r.mp },
      {
        k: 'wdl',
        h: t('W-D-L', 'ช-ส-พ'),
        full: t('Wins - Draws - Losses (sorts by wins)', 'ชนะ-เสมอ-แพ้ (เรียงตามจำนวนชนะ)'),
        v: (r) => r.w,
        f: (r) => `${r.w}-${r.d}-${r.l}`,
      },
      {
        k: 'gfga',
        h: t('GF:GA', 'ได้:เสีย'),
        full: t('Goals for : Goals against (sorts by GF)', 'ประตูได้:ประตูเสีย (เรียงตามประตูได้)'),
        v: (r) => r.gf,
        f: (r) => `${r.gf}:${r.ga}`,
      },
      {
        k: 'gd',
        h: t('GD', '+/-'),
        full: t('Goal difference', 'ผลต่างประตู'),
        v: (r) => r.gd,
        sign: true,
        best: true,
      },
      {
        k: 'pts',
        h: t('Pts', 'แต้ม'),
        full: t('Points', 'คะแนน'),
        v: (r) => r.pts,
        f: (r) => <b className="dx-r26-pts">{r.pts}</b>,
        best: true,
      },
      {
        k: 'ppg',
        h: t('PPG', 'แต้ม/นัด'),
        full: t('Points per game', 'แต้มต่อนัด'),
        v: (r) => r.ppg,
        dec: 2,
        best: true,
      },
      {
        k: 'cs',
        h: t('CS', 'คลีนชีต'),
        full: t('Clean sheets', 'คลีนชีต'),
        v: (r) => r.cs,
        wide: true,
      },
    ],
    [t],
  );

  return (
    <section id="table">
      <div className="dx-sechead">
        <h2>{t('2026 Calendar-Year League Table', 'ตารางคะแนนพรีเมียร์ลีกปีปฏิทิน 2026')}</h2>
        <Pills
          label={t('Filter clubs by year coverage', 'กรองตามช่วงฤดูกาล')}
          value={span}
          onChange={setSpan}
          options={[
            { v: 'all', label: t(`All ${data.meta.clubsCount} clubs`, `ครบ ${data.meta.clubsCount} สโมสร`) },
            { v: 'full', label: t(`Full year (${data.meta.fullYearCount})`, `เต็มปี (${data.meta.fullYearCount})`) },
            { v: 'half', label: t(`Half year (${data.meta.halfYearCount})`, `ครึ่งปี (${data.meta.halfYearCount})`) },
          ]}
        />
      </div>
      <p className="dx-lede">
        {t(
          'Recomputed directly from local 2026 Premier League match logs (374 completed games). Because calendar-year totals combine two seasons and promoted/relegated clubs played 18–19 matches rather than 37–38, both Points and Points Per Game (PPG) are shown.',
          'คำนวณจากบันทึกการแข่งขันพรีเมียร์ลีกปี 2026 ทั้งหมด 374 นัด เนื่องจากรวมสองฤดูกาลและทีมเลื่อนชั้น/ตกชั้นแข่งเพียง 18–19 นัด จึงแสดงทั้งแต้มรวมและแต้มต่อนัด (PPG) ควบคู่กัน',
        )}
      </p>

      <div className="dx-ctrls">
        <SearchBox value={q} onChange={setQ} label={t('Find a club', 'ค้นหาสโมสร')} />
      </div>

      <DataTable
        rows={rows}
        cols={cols}
        id={(r) => r.slug}
        head={t('Club', 'สโมสร')}
        rowStyle={(r) => clubVars(map[r.slug]?.color ?? '#777777')}
        rowAttr={(r) => ({
          'data-zone': r.rank === 1 ? 'cl' : r.span !== 'full' ? 'half' : undefined,
        })}
        name={(r) => (
          <span className="dx-r26-clubcell">
            <b className="dx-place">{r.rank}</b>
            <ClubLink slug={r.slug} season={r.span === '2526' ? '2025-2026' : undefined}>
              <ClubLabel club={map[r.slug]} />
            </ClubLink>
            {r.span !== 'full' && (
              <span className="dx-r26-tag" title={r.span === '2526' ? t('Relegated after 2025/26', 'ตกชั้นหลังจบ 2025/26') : t('Promoted for 2026/27', 'เลื่อนชั้นขึ้นมาใน 2026/27')}>
                {r.span === '2526' ? '25/26' : '26/27'}
              </span>
            )}
          </span>
        )}
      />

      <p className="dx-note">
        {t(
          `Span: ${fmtDate(data.meta.from, lang, { day: 'numeric', month: 'short', year: 'numeric' })} – ${fmtDate(data.meta.to, lang, { day: 'numeric', month: 'short', year: 'numeric' })}. Tagged clubs played only one half of 2026 in the Premier League (West Ham, Wolves, Burnley in 2025/26; Hull City, Coventry City, Ipswich Town in 2026/27). Cross-checked with PLStandings and AS USA.`,
          `ช่วงแข่งขัน: ${fmtDate(data.meta.from, lang, { day: 'numeric', month: 'short', year: 'numeric' })} – ${fmtDate(data.meta.to, lang, { day: 'numeric', month: 'short', year: 'numeric' })} สโมสรที่มีป้ายกำกับลงเล่นในพรีเมียร์ลีกเพียงครึ่งปี (เวสต์แฮม, วูล์ฟส์, เบิร์นลีย์ ใน 2025/26 และ ฮัลล์, โคเวนทรี, อิปสวิช ใน 2026/27) ตรวจสอบตรงกับ PLStandings และ AS USA`,
        )}
      </p>
    </section>
  );
}

/* ---------- (c) Biggest Team Carriers 2026 ---------- */

function TeamCarriers({ data }: { data: Recap2026Data }) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const seen = useSeen<HTMLDivElement>();

  return (
    <section id="carriers">
      <h2>{t('Biggest Team Carriers 2026', 'ใครแบกทีมหนักที่สุดในปี 2026')}</h2>
      <p className="dx-lede">
        {t(
          'Share of club Premier League goals directly involved in (Player G+A ÷ Club 2026 PL Goals) among players with at least 12 league G+A in 2026 and a verified single-club split.',
          'วัดสัดส่วนการมีส่วนร่วมกับประตูของทีม (G+A ของผู้เล่น ÷ ประตูลีกทั้งหมดของสโมสรในปี 2026) ในกลุ่มผู้เล่นที่มีอย่างน้อย 12 G+A และระบุสโมสรของผลงานได้ชัดเจน',
        )}
      </p>

      <div ref={seen} className="dx-r26-carriers">
        <ol>
          {data.carriers.map((c, i) => (
            <li
              key={c.key}
              style={{ ...clubVars(map[c.club]?.color ?? '#777777'), '--k': i, '--v': Math.min(1, c.share / 100) } as CSSProperties}
            >
              <PlayerLink club={c.club} k={c.key} season={c.season} className="dx-r26-carrier">
                <span className="dx-num">{c.rank}</span>
                <Crest slug={c.club} size={32} />
                <div className="dx-r26-carrier-main">
                  <div className="dx-r26-carrier-top">
                    <span className="dx-r26-carrier-who">
                      <b>{c.name}</b>
                      <small>
                        {clubName(map[c.club], lang, false)}
                        {c.halfYear ? t(' · 2025/26 (19 PL games)', ' · 2025/26 (19 นัดลีก)') : ''}
                      </small>
                    </span>
                    <span className="dx-r26-carrier-nums">
                      <span className="dx-r26-ratio">
                        {c.ga} / {c.teamGoals}
                      </span>
                      <strong>{pc(c.share)}</strong>
                    </span>
                  </div>
                  <span className="dx-r26-bar" aria-hidden>
                    <i />
                  </span>
                </div>
              </PlayerLink>
            </li>
          ))}
        </ol>
      </div>

      <div className="dx-r26-callout">
        <h3>{t('Threshold & transfer handling', 'เกณฑ์การคัดกรองและกรณีย้ายทีมกลางปี')}</h3>
        <ul>
          <li>
            {t(
              'Qualification threshold: G+A ≥ 12 in 2026 Premier League matches. Players below 12 contributions are excluded even if a small team goal total yields a high percentage.',
              'เกณฑ์ขั้นต่ำ: ต้องมีอย่างน้อย 12 G+A ในเกมพรีเมียร์ลีกปี 2026 ผู้เล่นที่ต่ำกว่าเกณฑ์จะไม่ถูกจัดอันดับ แม้จะมีเปอร์เซ็นต์สูงจากจำนวนประตูทีมที่น้อย',
            )}
          </li>
          <li>
            {t(
              'Ratio meaning: Numerator is the player’s 2026 PL Goals + Assists (StatMuse); denominator is the club’s 2026 PL goals (verified from local match logs). It reflects direct attacking involvement, not solo scoring or defensive work.',
              'ความหมายของสัดส่วน: ตัวเศษคือ G+A ในลีกปี 2026 ของผู้เล่น (StatMuse) หารด้วยตัวส่วนคือประตูลีกปี 2026 ของสโมสร (จาก local match logs) ไม่ได้แปลว่ายิงเองทั้งหมดและไม่วัดเกมรับ',
            )}
          </li>
          <li>
            {t(
              'Mid-year transfers: Combined multi-club annual G+A is never attributed to a single club. Players whose 2026 tally spanned multiple Premier League clubs without a verified club-by-club split are excluded from this share ranking.',
              'กรณีย้ายสโมสรกลางปี: ไม่นำยอด G+A รวมข้ามสโมสรไปยกให้ทีมปัจจุบัน หากไม่มีข้อมูลแยกช่วงสโมสรที่ตรวจสอบได้จะตัดออกจากอันดับสัดส่วนนี้',
            )}
          </li>
        </ul>
      </div>
    </section>
  );
}

/* ---------- (1) xG Over/Underperformers ---------- */

function XgPerformance({ data }: { data: Recap2026Data }) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const [side, setSide] = useState<'att' | 'def'>('att');
  const [span, setSpan] = useState<'full' | 'all'>('all');

  const list = useMemo(() => {
    const base = span === 'full' ? data.xgPerf.clubs.filter((c) => c.span === 'full') : data.xgPerf.clubs;
    return [...base].sort((a, b) => (side === 'att' ? b.attDiff - a.attDiff : b.defDiff - a.defDiff));
  }, [data.xgPerf.clubs, side, span]);

  const best = list[0];
  const worst = list[list.length - 1];
  const nm = (slug: string) => clubName(map[slug], lang, true) || slug;

  const bars: Bar[] = list.map((r) => {
    const v = side === 'att' ? r.attDiff : r.defDiff;
    return {
      k: r.slug,
      name: (
        <ClubLink slug={r.slug} season={r.span === '2526' ? '2025-2026' : undefined}>
          <ClubLabel club={map[r.slug]} size={20} />
        </ClubLink>
      ),
      sub:
        side === 'att'
          ? t(`${r.gf} goals vs ${n2(r.xg)} xG (${r.xgMp} MP)`, `ยิง ${r.gf} จาก xG ${n2(r.xg)} (${r.xgMp} นัด)`)
          : t(`${r.ga} conceded vs ${n2(r.xga)} xGA (${r.xgMp} MP)`, `เสีย ${r.ga} จาก xGA ${n2(r.xga)} (${r.xgMp} นัด)`),
      v,
      color: map[r.slug]?.color ?? '#777777',
      show: plus(v),
    };
  });

  return (
    <section id="xg">
      <div className="dx-sechead">
        <h2>{t('xG Over/Underperformers 2026', 'ทีมคมกว่า xG และทีมเสียประตูน้อยกว่า xGA ปี 2026')}</h2>
        <Tabs
          label={t('Side of pitch', 'ฝั่งรุกหรือรับ')}
          value={side}
          onChange={setSide}
          options={[
            { v: 'att', label: t('Attack (Goals − xG)', 'เกมรุก (ประตู − xG)') },
            { v: 'def', label: t('Defence (xGA − GA)', 'เกมรับ (xGA − เสียประตู)') },
          ]}
        />
      </div>
      <p className="dx-lede">
        {side === 'att'
          ? t(
              'Goals minus Expected Goals (xG) across 2026 Premier League matches: positive values finished above chance quality, negative values left goals behind.',
              'ประตูจริงลบ xG ในพรีเมียร์ลีกปี 2026: ค่าบวกคือจบสกอร์ได้คมกว่าคุณภาพโอกาส ส่วนค่าลบคือพลาดโอกาสมากกว่าที่ควร',
            )
          : t(
              'Expected Goals Against (xGA) minus Goals Conceded: positive values mean the defence and goalkeeper prevented more goals than chances allowed; negative values leaked more than expected.',
              'xGA ลบประตูที่เสียจริง: ค่าบวกคือเกมรับและผู้รักษาประตูช่วยเซฟประตูได้มากกว่าที่ควรเสีย ส่วนค่าลบคือเสียประตูเกินโอกาสที่คู่แข่งสร้าง',
            )}
      </p>

      <div className="dx-ctrls">
        <Pills
          label={t('Club sample', 'กลุ่มสโมสร')}
          value={span}
          onChange={setSpan}
          options={[
            { v: 'all', label: t(`All ${data.meta.clubsCount} clubs`, `ครบ ${data.meta.clubsCount} สโมสร`) },
            { v: 'full', label: t(`Full year (${data.meta.fullYearCount})`, `เต็มปี (${data.meta.fullYearCount})`) },
          ]}
        />
      </div>

      {best && worst && (
        <ul className="dx-marks8 dx-r26-marks dx-r26-pair">
          <li style={clubVars(map[best.slug]?.color ?? '#777777')}>
            <ClubLink slug={best.slug} season={best.span === '2526' ? '2025-2026' : undefined}>
              <Crest slug={best.slug} size={44} />
              <span>
                <small>{side === 'att' ? t('Most clinical', 'จบสกอร์คมที่สุด') : t('Most resilient defence / GK', 'เกมรับและโกล์เหนียวที่สุด')}</small>
                <b>{nm(best.slug)}</b>
                <small>
                  {side === 'att'
                    ? t(`${best.gf} goals from ${n2(best.xg)} xG (${best.xgMp} MP)`, `ยิง ${best.gf} จาก xG ${n2(best.xg)} (${best.xgMp} นัด)`)
                    : t(`${best.ga} conceded from ${n2(best.xga)} xGA (${best.xgMp} MP)`, `เสีย ${best.ga} จาก xGA ${n2(best.xga)} (${best.xgMp} นัด)`)}
                </small>
              </span>
              <em>{plus(side === 'att' ? best.attDiff : best.defDiff)}</em>
            </ClubLink>
          </li>
          <li style={clubVars(map[worst.slug]?.color ?? '#777777')}>
            <ClubLink slug={worst.slug} season={worst.span === '2526' ? '2025-2026' : undefined}>
              <Crest slug={worst.slug} size={44} />
              <span>
                <small>{side === 'att' ? t('Most wasteful', 'พลาดโอกาสมากที่สุด') : t('Leaked most vs xGA', 'เสียเกิน xGA มากที่สุด')}</small>
                <b>{nm(worst.slug)}</b>
                <small>
                  {side === 'att'
                    ? t(`${worst.gf} goals from ${n2(worst.xg)} xG (${worst.xgMp} MP)`, `ยิง ${worst.gf} จาก xG ${n2(worst.xg)} (${worst.xgMp} นัด)`)
                    : t(`${worst.ga} conceded from ${n2(worst.xga)} xGA (${worst.xgMp} MP)`, `เสีย ${worst.ga} จาก xGA ${n2(worst.xga)} (${worst.xgMp} นัด)`)}
                </small>
              </span>
              <em>{plus(side === 'att' ? worst.attDiff : worst.defDiff)}</em>
            </ClubLink>
          </li>
        </ul>
      )}

      <div className="dx-gap-s">
        <Figure
          title={side === 'att' ? t('Goals minus xG (2026 PL)', 'ประตูจริงลบ xG (พรีเมียร์ลีก 2026)') : t('xGA minus Goals Conceded (2026 PL)', 'xGA ลบประตูเสียจริง (พรีเมียร์ลีก 2026)')}
          file={`recap2026-xg-${side}-${span}`}
        >
          <HBars items={bars} wide />
        </Figure>
      </div>

      <p className="dx-note">
        {t(
          `Verified local xG coverage: ${data.meta.xgCovered} / ${data.meta.matches} completed 2026 PL matches (${data.meta.xgUnderstat} Understat + ${data.meta.xgFotmob} FotMob). Note: Understat xG totals run higher than actual goals league-wide, so club-to-club spread is the key signal.`,
          `ความครอบคลุมข้อมูล xG ในเครื่อง: ${data.meta.xgCovered} / ${data.meta.matches} นัดที่แข่งจบในปี 2026 (Understat ${data.meta.xgUnderstat} นัด + FotMob ${data.meta.xgFotmob} นัด) หมายเหตุ: โมเดล Understat ให้ค่า xG รวมทั้งลีกสูงกว่าประตูจริงเล็กน้อย จึงควรดูการเปรียบเทียบระหว่างสโมสรเป็นหลัก`,
        )}
      </p>
    </section>
  );
}

/* ---------- (2) Comeback Kings & Late Drama ---------- */

function DramaSection({ data }: { data: Recap2026Data }) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const [swingTab, setSwingTab] = useState<'won' | 'dropped'>('won');
  const [lateTab, setLateTab] = useState<'f85' | 'a85' | 'f90' | 'a90'>('f85');
  const nm = (slug: string) => clubName(map[slug], lang, true) || slug;
  const d = data.drama;

  const topComebackPts = d.ptsFromBehind[0]?.pts ?? 0;
  const topComebackClubs = d.ptsFromBehind.filter((x) => x.pts === topComebackPts);
  const topDrop = d.ptsDropped[0];
  const top85Pts = d.late85For[0]?.n ?? 0;
  const top85Clubs = d.late85For.filter((x) => x.n === top85Pts);
  const top85Ag = d.late85Against[0];

  const swingBars: Bar[] =
    swingTab === 'won'
      ? d.ptsFromBehind.map((r) => ({
          k: r.slug,
          name: <ClubLink slug={r.slug}><ClubLabel club={map[r.slug]} size={20} /></ClubLink>,
          sub: t(`${r.wins} comeback wins`, `พลิกชนะ ${r.wins} นัด`),
          v: r.pts,
          color: map[r.slug]?.color ?? '#777777',
          show: `${r.pts}`,
        }))
      : d.ptsDropped.map((r) => ({
          k: r.slug,
          name: <ClubLink slug={r.slug}><ClubLabel club={map[r.slug]} size={20} /></ClubLink>,
          v: r.pts,
          color: map[r.slug]?.color ?? '#777777',
          show: `${r.pts}`,
        }));

  const lateMap = {
    f85: d.late85For,
    a85: d.late85Against,
    f90: d.late90For,
    a90: d.late90Against,
  };
  const lateBars: Bar[] = lateMap[lateTab].map((r) => ({
    k: r.slug,
    name: <ClubLink slug={r.slug}><ClubLabel club={map[r.slug]} size={20} /></ClubLink>,
    v: r.n,
    color: map[r.slug]?.color ?? '#777777',
    show: `${r.n}`,
  }));

  return (
    <section id="drama">
      <h2>{t('Comeback Kings & Late Drama 2026', 'ราชาคัมแบ็กและดราม่าท้ายเกม 2026')}</h2>
      <p className="dx-lede">
        {t(
          'Points rescued from losing positions, points dropped after taking the lead, late goals from minute 85 and stoppage time (90+), plus the earliest goals and latest match-winners of 2026.',
          'แต้มที่เก็บได้หลังตกเป็นฝ่ายตามหลัง, แต้มที่หลุดมือหลังขึ้นนำก่อน, ประตูช่วงท้ายเกมตั้งแต่นาที 85 และทดเจ็บ 90+ รวมถึงประตูเร็วที่สุดและประตูชัยนาทีท้ายที่สุดของปี 2026',
        )}
      </p>

      <ul className="dx-marks8 dx-r26-marks">
        {topComebackClubs.length > 0 && (
          <li style={clubVars(map[topComebackClubs[0].slug]?.color ?? '#777777')}>
            <ClubLink slug={topComebackClubs[0].slug}>
              <span className="dx-r26-crests">
                {topComebackClubs.map((x) => <Crest key={x.slug} slug={x.slug} size={topComebackClubs.length > 1 ? 34 : 44} />)}
              </span>
              <span>
                <small>{t('Points won from behind', 'แต้มจากการพลิกตามหลัง')}</small>
                <b>{topComebackClubs.map((x) => nm(x.slug)).join(' & ')}</b>
                <small>{t(`${topComebackClubs[0].wins} comeback wins each`, `พลิกชนะทีมละ ${topComebackClubs[0].wins} นัด`)}</small>
              </span>
              <em>{topComebackPts}</em>
            </ClubLink>
          </li>
        )}
        {topDrop && (
          <li style={clubVars(map[topDrop.slug]?.color ?? '#777777')}>
            <ClubLink slug={topDrop.slug}>
              <Crest slug={topDrop.slug} size={44} />
              <span>
                <small>{t('Points dropped from winning', 'แต้มหลุดมือหลังขึ้นนำ')}</small>
                <b>{nm(topDrop.slug)}</b>
                <small>{t(`Next: ${nm(d.ptsDropped[1]?.slug ?? '')} ${d.ptsDropped[1]?.pts ?? 0}`, `อันดับ 2: ${nm(d.ptsDropped[1]?.slug ?? '')} ${d.ptsDropped[1]?.pts ?? 0} แต้ม`)}</small>
              </span>
              <em>{topDrop.pts}</em>
            </ClubLink>
          </li>
        )}
        {top85Clubs.length > 0 && (
          <li style={clubVars(map[top85Clubs[0].slug]?.color ?? '#777777')}>
            <ClubLink slug={top85Clubs[0].slug}>
              <span className="dx-r26-crests">
                {top85Clubs.map((x) => <Crest key={x.slug} slug={x.slug} size={top85Clubs.length > 1 ? 34 : 44} />)}
              </span>
              <span>
                <small>{t('Most 85+ min goals scored', 'ยิงนาที 85+ มากที่สุด')}</small>
                <b>{top85Clubs.map((x) => nm(x.slug)).join(' & ')}</b>
                <small>{t(`90+ leader: ${nm(d.late90For[0]?.slug ?? '')} (${d.late90For[0]?.n ?? 0})`, `นาที 90+ มากสุด: ${nm(d.late90For[0]?.slug ?? '')} (${d.late90For[0]?.n ?? 0})`)}</small>
              </span>
              <em>{top85Pts}</em>
            </ClubLink>
          </li>
        )}
        {top85Ag && (
          <li style={clubVars(map[top85Ag.slug]?.color ?? '#777777')}>
            <ClubLink slug={top85Ag.slug}>
              <Crest slug={top85Ag.slug} size={44} />
              <span>
                <small>{t('Most 85+ min conceded', 'เสียนที 85+ มากที่สุด')}</small>
                <b>{nm(top85Ag.slug)}</b>
                <small>{t(`90+ conceded: 3 clubs tied on ${d.late90Against[0]?.n ?? 0}`, `เสียนที 90+: 3 ทีมเท่ากันที่ ${d.late90Against[0]?.n ?? 0} ประตู`)}</small>
              </span>
              <em>{top85Ag.n}</em>
            </ClubLink>
          </li>
        )}
      </ul>

      <div className="dx-grid2 dx-gap">
        <Figure
          title={swingTab === 'won' ? t('Points won from losing positions', 'แต้มที่ได้หลังตกเป็นฝ่ายตามหลัง') : t('Points dropped from winning positions', 'แต้มที่เสียไปหลังขึ้นนำก่อน')}
          file={`recap2026-comebacks-${swingTab}`}
          side={
            <Tabs
              label={t('Lead swings', 'การพลิกเกม')}
              value={swingTab}
              onChange={setSwingTab}
              options={[
                { v: 'won', label: t('Won back', 'เก็บแต้มคืน') },
                { v: 'dropped', label: t('Dropped', 'แต้มหลุดมือ') },
              ]}
            />
          }
        >
          <HBars items={swingBars} />
        </Figure>

        <Figure
          title={t('Late goals (85+ and 90+)', 'ประตูท้ายเกม (85+ และ 90+)')}
          file={`recap2026-late-${lateTab}`}
          side={
            <Tabs
              label={t('Late goal filter', 'ตัวกรองประตูท้ายเกม')}
              value={lateTab}
              onChange={setLateTab}
              options={[
                { v: 'f85', label: t('85+ For', 'ยิง 85+') },
                { v: 'a85', label: t('85+ Ag', 'เสีย 85+') },
                { v: 'f90', label: t('90+ For', 'ยิง 90+') },
                { v: 'a90', label: t('90+ Ag', 'เสีย 90+') },
              ]}
            />
          }
        >
          <HBars items={lateBars} />
        </Figure>
      </div>

      <div className="dx-grid2 dx-gap">
        <GoalMomentList
          title={t('Earliest goals of 2026 (1’ — 4 tied)', 'ประตูเร็วที่สุดของปี 2026 (นาทีที่ 1 — เสมอกัน 4 ประตู)')}
          lede={t('Match logs record whole minutes (not seconds), leaving four 1st-minute strikes tied.', 'บันทึกการแข่งขันเก็บเวลาเป็นนาทีเต็ม (ไม่ระบุวินาที) ทำให้มี 4 ประตูที่นาทีที่ 1 เท่ากัน')}
          items={d.earliestGoals}
        />
        <GoalMomentList
          title={t('Latest match-winning goals', 'ประตูชัยนาทีท้ายที่สุดของปี 2026')}
          lede={t('Goals that put the eventual winner ahead permanently in stoppage time (90+).', 'ประตูที่พาทีมผู้ชนะขึ้นนำขาดในเกมช่วงทดเวลาบาดเจ็บ (90+)')}
          items={d.latestWinners}
        />
      </div>

      <p className="dx-note">
        {t(
          `Verified event-log coverage: ${data.meta.eventCovered} / ${data.meta.matches} matches (${int(data.meta.goalEventsMatched)} / ${int(data.meta.totalGoals)} goals matched across all 2026 PL games).`,
          `ความครอบคลุมบันทึกเหตุการณ์รายนัด: ${data.meta.eventCovered} / ${data.meta.matches} นัด (ตรงกับประตูทั้งหมด ${int(data.meta.goalEventsMatched)} / ${int(data.meta.totalGoals)} ประตู)`,
        )}
      </p>
    </section>
  );
}

function GoalMomentList({ title, lede, items }: { title: string; lede: string; items: RecapGoalMoment[] }) {
  const { lang } = useT();
  const { map } = useSeason();
  return (
    <div>
      <h3>{title}</h3>
      <p className="dx-sub">{lede}</p>
      <ul className="dx-list dx-r26-moments">
        {items.map((g, idx) => {
          const inner = (
            <>
              <span className="dx-r26-min">{g.minute}&apos;</span>
              <Crest slug={g.club} size={24} />
              <span className="dx-list-main">
                <b>{g.player}</b>
                <small>
                  {clubName(map[g.home], lang, true)} {g.hg}–{g.ag} {clubName(map[g.away], lang, true)} · {fmtDate(g.date, lang, { day: 'numeric', month: 'short' })}
                </small>
              </span>
            </>
          );
          return (
            <li key={`${g.date}-${g.key}-${idx}`} style={clubVars(map[g.club]?.color ?? '#777777')}>
              {g.id ? <MatchLink id={g.id} className="dx-list-a">{inner}</MatchLink> : <div className="dx-list-a">{inner}</div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------- (3) Streaks & Two-Half Story ---------- */

function StreaksSection({ data }: { data: Recap2026Data }) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const nm = (slug: string) => clubName(map[slug], lang, true) || slug;
  const st = data.streaks;

  const topWin = st.win[0];
  const topUnb = st.unbeaten[0];
  const topCsN = st.cleanSheet[0]?.n ?? 0;
  const topCsClubs = st.cleanSheet.filter((x) => x.n === topCsN);
  const topWinless = st.winless[0];

  const improved = st.twoHalf[0];
  const dropped = st.twoHalf[st.twoHalf.length - 1];

  const swingBars: Bar[] = st.twoHalf.map((r) => ({
    k: r.slug,
    name: <ClubLink slug={r.slug}><ClubLabel club={map[r.slug]} size={20} /></ClubLink>,
    sub: t(`H1 ${n2(r.h1Ppg)} (${r.h1Pts}/${r.h1Mp}) → H2 ${n2(r.h2Ppg)} (${r.h2Pts}/${r.h2Mp})`, `ครึ่งปีแรก ${n2(r.h1Ppg)} (${r.h1Pts}/${r.h1Mp}) → ครึ่งปีหลัง ${n2(r.h2Ppg)} (${r.h2Pts}/${r.h2Mp})`),
    v: r.delta,
    color: map[r.slug]?.color ?? '#777777',
    show: plus(r.delta),
  }));

  const monthLabel = (ym: string) => fmtDate(`${ym}-15`, lang, { month: 'short' });
  const peakMonth = [...st.months].sort((a, b) => b.avg - a.avg)[0];
  const lowMonth = [...st.months].sort((a, b) => a.avg - b.avg)[0];
  const busiestMonth = [...st.months].sort((a, b) => b.matches - a.matches)[0];

  return (
    <section id="streaks">
      <h2>{t('Streaks & Two-Half Story 2026', 'สถิติต่อเนื่องและเรื่องราวสองครึ่งปี 2026')}</h2>
      <p className="dx-lede">
        {t(
          'Longest runs of 2026, how the 17 full-year clubs shifted between H1 2026 (Jan–May, end of 2025/26) and H2 2026 (Aug–Dec, start of 2026/27), and the league’s scoring tempo month by month.',
          'สถิติต่อเนื่องยาวที่สุดในปี 2026, การเปลี่ยนแปลงของ 17 สโมสรเต็มปีระหว่างครึ่งปีแรก (ม.ค.–พ.ค. ท้ายฤดูกาล 2025/26) กับครึ่งปีหลัง (ส.ค.–ธ.ค. ต้นฤดูกาล 2026/27) และค่าเฉลี่ยประตูรายเดือน',
        )}
      </p>

      <ul className="dx-marks8 dx-r26-marks">
        {topWin && (
          <li style={clubVars(map[topWin.slug]?.color ?? '#777777')}>
            <ClubLink slug={topWin.slug}>
              <Crest slug={topWin.slug} size={44} />
              <span>
                <small>{t('Longest winning streak', 'ชนะรวดยาวที่สุด')}</small>
                <b>{nm(topWin.slug)}</b>
                <small>{fmtDate(topWin.from, lang)} – {fmtDate(topWin.to, lang)}</small>
              </span>
              <em>{topWin.n}</em>
            </ClubLink>
          </li>
        )}
        {topUnb && (
          <li style={clubVars(map[topUnb.slug]?.color ?? '#777777')}>
            <ClubLink slug={topUnb.slug}>
              <Crest slug={topUnb.slug} size={44} />
              <span>
                <small>{t('Longest unbeaten run', 'ไม่แพ้ติดต่อกันยาวที่สุด')}</small>
                <b>{nm(topUnb.slug)}</b>
                <small>{fmtDate(topUnb.from, lang)} – {fmtDate(topUnb.to, lang)}</small>
              </span>
              <em>{topUnb.n}</em>
            </ClubLink>
          </li>
        )}
        {topCsClubs.length > 0 && (
          <li style={clubVars(map[topCsClubs[0].slug]?.color ?? '#777777')}>
            <ClubLink slug={topCsClubs[0].slug}>
              <span className="dx-r26-crests">
                {topCsClubs.map((x) => <Crest key={x.slug} slug={x.slug} size={topCsClubs.length > 1 ? 34 : 44} />)}
              </span>
              <span>
                <small>{t('Longest clean-sheet streak', 'คลีนชีตติดต่อกันยาวที่สุด')}</small>
                <b>{topCsClubs.map((x) => nm(x.slug)).join(' & ')}</b>
                <small>{t(`${topCsClubs.length > 1 ? 'Tied · ' : ''}${fmtDate(topCsClubs[0].from, lang)} – ${fmtDate(topCsClubs[0].to, lang)}`, `${topCsClubs.length > 1 ? 'เท่ากัน · ' : ''}${fmtDate(topCsClubs[0].from, lang)} – ${fmtDate(topCsClubs[0].to, lang)}`)}</small>
              </span>
              <em>{topCsN}</em>
            </ClubLink>
          </li>
        )}
        {topWinless && (
          <li style={clubVars(map[topWinless.slug]?.color ?? '#777777')}>
            <ClubLink slug={topWinless.slug}>
              <Crest slug={topWinless.slug} size={44} />
              <span>
                <small>{t('Longest winless run', 'ไม่ชนะติดต่อกันยาวที่สุด')}</small>
                <b>{nm(topWinless.slug)}</b>
                <small>{fmtDate(topWinless.from, lang)} – {fmtDate(topWinless.to, lang)}</small>
              </span>
              <em>{topWinless.n}</em>
            </ClubLink>
          </li>
        )}
      </ul>

      <div className="dx-gap">
        <Figure
          title={t('Two-Half PPG Swing: H2 2026 minus H1 2026', 'แต้มต่อนัดที่เปลี่ยนไป: ครึ่งปีหลัง (ส.ค.–ธ.ค.) ลบ ครึ่งปีแรก (ม.ค.–พ.ค.)')}
          lede={
            improved && dropped
              ? t(
                  `Most improved: ${nm(improved.slug)} (${plus(improved.delta)}, from ${n2(improved.h1Ppg)} to ${n2(improved.h2Ppg)}). Biggest drop: ${nm(dropped.slug)} (${plus(dropped.delta)}, from ${n2(dropped.h1Ppg)} to ${n2(dropped.h2Ppg)}).`,
                  `พัฒนาขึ้นมากสุด: ${nm(improved.slug)} (${plus(improved.delta)} จาก ${n2(improved.h1Ppg)} เป็น ${n2(improved.h2Ppg)}) · ตกลงมากสุด: ${nm(dropped.slug)} (${plus(dropped.delta)} จาก ${n2(dropped.h1Ppg)} เหลือ ${n2(dropped.h2Ppg)})`,
                )
              : undefined
          }
          file="recap2026-two-half-ppg"
        >
          <HBars items={swingBars} wide />
        </Figure>
      </div>

      <div className="dx-gap">
        <Figure
          labels
          title={t('Month-by-month goals per match (2026 PL)', 'ค่าเฉลี่ยประตูต่อนัดรายเดือน (พรีเมียร์ลีก 2026)')}
          lede={
            peakMonth && lowMonth && busiestMonth
              ? t(
                  `Highest scoring: ${monthLabel(peakMonth.ym)} (${n2(peakMonth.avg)}/match in ${peakMonth.matches} games). Lowest: ${monthLabel(lowMonth.ym)} (${n2(lowMonth.avg)}). Busiest: ${monthLabel(busiestMonth.ym)} (${busiestMonth.matches} matches, ${busiestMonth.goals} goals).`,
                  `ยิงเฉลี่ยสูงสุด: ${monthLabel(peakMonth.ym)} (${n2(peakMonth.avg)} ประตู/นัด จาก ${peakMonth.matches} นัด) · ต่ำสุด: ${monthLabel(lowMonth.ym)} (${n2(lowMonth.avg)}) · แข่งแน่นสุด: ${monthLabel(busiestMonth.ym)} (${busiestMonth.matches} นัด ${busiestMonth.goals} ประตู)`,
                )
              : undefined
          }
          file="recap2026-monthly-goals"
        >
          {(l) => (
            <BarChart
              name={t('Monthly goals per match', 'ประตูต่อนัดรายเดือน')}
              labels={l}
              dec={2}
              x={st.months.map((m) => monthLabel(m.ym))}
              xFull={(i) => {
                const m = st.months[i];
                return t(
                  `${monthLabel(m.ym)} 2026 · ${m.goals} goals in ${m.matches} matches`,
                  `${monthLabel(m.ym)} 2026 · ${m.goals} ประตูจาก ${m.matches} นัด`,
                );
              }}
              series={[{ k: 'avg', name: t('Goals / match', 'ประตู/นัด'), color: 'var(--accent)', v: st.months.map((m) => m.avg) }]}
            />
          )}
        </Figure>
      </div>
    </section>
  );
}

/* ---------- (4) Home Fortress vs Away Kings & Giant Killers ---------- */

function VenuesAndTop5({ data }: { data: Recap2026Data }) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const nm = (slug: string) => clubName(map[slug], lang, true) || slug;
  const v = data.venues;

  type HaRow = (typeof v.homeAway)[number];
  const haCols: Col<HaRow>[] = useMemo(
    () => [
      { k: 'hPpg', h: t('Home PPG', 'เหย้า PPG'), full: t('Home points per game', 'แต้มต่อนัดในบ้าน'), v: (r) => r.hPpg, dec: 2, best: true },
      { k: 'hWdl', h: t('Home W-D-L', 'เหย้า ช-ส-พ'), v: (r) => r.hPts, f: (r) => `${r.hW}-${r.hD}-${r.hL} (${r.hPts})`, wide: true },
      { k: 'aPpg', h: t('Away PPG', 'เยือน PPG'), full: t('Away points per game', 'แต้มต่อนัดนอกบ้าน'), v: (r) => r.aPpg, dec: 2, best: true },
      { k: 'aWdl', h: t('Away W-D-L', 'เยือน ช-ส-พ'), v: (r) => r.aPts, f: (r) => `${r.aW}-${r.aD}-${r.aL} (${r.aPts})`, wide: true },
      { k: 'split', h: t('H − A', 'เหย้า−เยือน'), full: t('Home PPG minus Away PPG', 'แต้มต่อนัดในบ้านลบนอกบ้าน'), v: (r) => r.split, dec: 2, sign: true },
    ],
    [t],
  );

  const miniCols: Col<RecapMiniRow>[] = useMemo(
    () => [
      { k: 'mp', h: t('MP', 'นัด'), v: (r) => r.mp },
      { k: 'wdl', h: t('W-D-L', 'ช-ส-พ'), v: (r) => r.w, f: (r) => `${r.w}-${r.d}-${r.l}` },
      { k: 'gfga', h: t('GF:GA', 'ได้:เสีย'), v: (r) => r.gf, f: (r) => `${r.gf}:${r.ga}`, wide: true },
      { k: 'gd', h: t('GD', '+/-'), v: (r) => r.gd, sign: true },
      { k: 'pts', h: t('Pts', 'แต้ม'), v: (r) => r.pts, f: (r) => <b className="dx-r26-pts">{r.pts}</b>, best: true },
      { k: 'ppg', h: t('PPG', 'แต้ม/นัด'), v: (r) => r.ppg, dec: 2, best: true },
    ],
    [t],
  );

  const bigHomeSplit = [...v.homeAway].sort((a, b) => b.split - a.split)[0];
  const bigAwaySplit = [...v.homeAway].sort((a, b) => a.split - b.split)[0];

  return (
    <section id="venues">
      <h2>{t('Home Fortress vs Away Kings & Giant Killers', 'แกร่งในบ้าน vs เก่งนอกบ้าน และนักฆ่ายักษ์ 2026')}</h2>
      <p className="dx-lede">
        {bigHomeSplit && bigAwaySplit
          ? t(
              `Among the 17 full-year clubs, ${nm(bigHomeSplit.slug)} had the largest home-over-away gap (${plus(bigHomeSplit.split)} PPG: ${n2(bigHomeSplit.hPpg)} H vs ${n2(bigHomeSplit.aPpg)} A), while ${nm(bigAwaySplit.slug)} earned more per game away (${plus(bigAwaySplit.split)}: ${n2(bigAwaySplit.hPpg)} H vs ${n2(bigAwaySplit.aPpg)} A).`,
              `ในกลุ่ม 17 ทีมเต็มปี ${nm(bigHomeSplit.slug)} ต่างระหว่างในบ้านกับนอกบ้านมากที่สุด (${plus(bigHomeSplit.split)} PPG: เหย้า ${n2(bigHomeSplit.hPpg)} เยือน ${n2(bigHomeSplit.aPpg)}) ขณะที่ ${nm(bigAwaySplit.slug)} เก็บแต้มนอกบ้านได้ดีกว่าในบ้านมากที่สุด (${plus(bigAwaySplit.split)}: เหย้า ${n2(bigAwaySplit.hPpg)} เยือน ${n2(bigAwaySplit.aPpg)})`,
            )
          : undefined}
      </p>

      <div className="dx-gap-s">
        <Figure
          title={t('Home vs Away PPG (17 full-year clubs)', 'แต้มต่อนัดในบ้านเทียบกับนอกบ้าน (17 สโมสรเต็มปี)')}
          file="recap2026-home-away"
        >
          <DataTable
            rows={v.homeAway}
            cols={haCols}
            id={(r) => r.slug}
            head={t('Club', 'สโมสร')}
            initial={{ k: 'hPpg', dir: 1 }}
            rowStyle={(r) => clubVars(map[r.slug]?.color ?? '#777777')}
            name={(r) => <ClubLink slug={r.slug}><ClubLabel club={map[r.slug]} /></ClubLink>}
          />
        </Figure>
      </div>

      <div className="dx-grid2 dx-gap">
        <Figure
          title={t('2026 Top-5 Mini-League', 'มินิลีก 5 อันดับแรกปี 2026')}
          lede={t(
            `Head-to-head record across ${v.top5Matches} meetings between the 2026 calendar-year Top 5 (${v.top5Slugs.map(nm).join(', ')}).`,
            `ผลงานเจอกันเองทั้ง ${v.top5Matches} นัดระหว่าง 5 อันดับแรกของตารางปี 2026 (${v.top5Slugs.map(nm).join(', ')})`,
          )}
          file="recap2026-top5-mini"
        >
          <DataTable
            rows={v.top5Mini}
            cols={miniCols}
            id={(r) => r.slug}
            head={t('Club', 'สโมสร')}
            rowStyle={(r) => clubVars(map[r.slug]?.color ?? '#777777')}
            name={(r) => <ClubLink slug={r.slug}><ClubLabel club={map[r.slug]} /></ClubLink>}
          />
        </Figure>

        <Figure
          title={t('Giant Killers (vs 2026 Top 5)', 'นักฆ่ายักษ์ (เก็บแต้มจากท็อป 5 ปี 2026)')}
          lede={t(
            'Non-Top-5 clubs taking the most points off the 2026 calendar-year Top 5.',
            'สโมสรนอกท็อป 5 ที่เก็บแต้มจากการพบ 5 อันดับแรกปี 2026 ได้มากที่สุด',
          )}
          file="recap2026-giant-killers"
        >
          <DataTable
            rows={v.giantKillers}
            cols={miniCols}
            id={(r) => r.slug}
            head={t('Club', 'สโมสร')}
            rowStyle={(r) => clubVars(map[r.slug]?.color ?? '#777777')}
            name={(r) => (
              <ClubLink slug={r.slug} season={data.table.find((x) => x.slug === r.slug)?.span === '2526' ? '2025-2026' : undefined}>
                <ClubLabel club={map[r.slug]} />
              </ClubLink>
            )}
          />
        </Figure>
      </div>
    </section>
  );
}

/* ---------- (5) Biggest xG Upsets, Hat-Tricks & Discipline/Penalties ---------- */

function ChaosSection({ data }: { data: Recap2026Data }) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const [penTab, setPenTab] = useState<'club' | 'player' | 'conceded'>('club');
  const [cardTab, setCardTab] = useState<'yc' | 'rc' | 'yp' | 'rp'>('yc');
  const c = data.chaos;

  const renderPlayerLabel = (p: RecapPlayerStat) => (
    <span className="dx-r26-pbar">
      <Crest slug={p.club} size={20} />
      {p.playerSeason ? (
        <PlayerLink club={p.club} k={p.key} season={p.playerSeason} className="dx-trunc">
          {p.player}
        </PlayerLink>
      ) : (
        <span className="dx-trunc">{p.player}</span>
      )}
    </span>
  );

  const penBars: Bar[] =
    penTab === 'club'
      ? c.penScoredClub.map((r) => ({
          k: r.slug,
          name: <ClubLink slug={r.slug}><ClubLabel club={map[r.slug]} size={20} /></ClubLink>,
          v: r.n,
          color: map[r.slug]?.color ?? '#777777',
          show: `${r.n}`,
        }))
      : penTab === 'conceded'
        ? c.penConcededClub.map((r) => ({
            k: r.slug,
            name: <ClubLink slug={r.slug}><ClubLabel club={map[r.slug]} size={20} /></ClubLink>,
            v: r.n,
            color: map[r.slug]?.color ?? '#777777',
            show: `${r.n}`,
          }))
        : c.penScoredPlayer.map((r) => ({
            k: `${r.club}-${r.key}`,
            name: renderPlayerLabel(r),
            sub: clubName(map[r.club], lang, true),
            v: r.v,
            color: map[r.club]?.color ?? '#777777',
            show: `${r.v}`,
          }));

  const cardBars: Bar[] =
    cardTab === 'yc'
      ? c.yellowClub.map((r) => ({
          k: r.slug,
          name: <ClubLink slug={r.slug}><ClubLabel club={map[r.slug]} size={20} /></ClubLink>,
          v: r.n,
          color: map[r.slug]?.color ?? '#777777',
          show: `${r.n}`,
        }))
      : cardTab === 'rc'
        ? c.redClub.map((r) => ({
            k: r.slug,
            name: <ClubLink slug={r.slug}><ClubLabel club={map[r.slug]} size={20} /></ClubLink>,
            sub: t(`${r.direct} direct · ${r.secondYellow} 2nd yellow`, `แดงตรง ${r.direct} · เหลืองสอง ${r.secondYellow}`),
            v: r.n,
            color: map[r.slug]?.color ?? '#777777',
            show: `${r.n}`,
          }))
        : cardTab === 'yp'
          ? c.yellowPlayer.map((r) => ({
              k: `${r.club}-${r.key}`,
              name: renderPlayerLabel(r),
              sub: clubName(map[r.club], lang, true),
              v: r.v,
              color: map[r.club]?.color ?? '#777777',
              show: `${r.v}`,
            }))
          : c.redPlayer.map((r) => ({
              k: `${r.club}-${r.key}`,
              name: renderPlayerLabel(r),
              sub: clubName(map[r.club], lang, true),
              v: r.v,
              color: map[r.club]?.color ?? '#777777',
              show: `${r.v}`,
            }));

  return (
    <section id="chaos">
      <h2>{t('Biggest xG Upsets, Hat-Tricks & Discipline 2026', 'พลิกล็อก xG, แฮตทริก และจุดโทษ/ใบเหลือง-แดง 2026')}</h2>
      <p className="dx-lede">
        {t(
          'Biggest statistical smash-and-grabs where the winning side posted a large negative xG margin, every verified Premier League hat-trick in 2026, plus penalties scored and cards across all 374 matches.',
          'แมตช์พลิกล็อกที่ทีมชนะมี xG เป็นรองคู่แข่งมากที่สุด, แฮตทริกพรีเมียร์ลีกครบทุกครั้งในปี 2026 รวมถึงสถิติจุดโทษที่ยิงเข้าและใบเหลือง-ใบแดงจากบันทึกครบทั้ง 374 นัด',
        )}
      </p>

      <div className="dx-grid2 dx-gap-s">
        <div>
          <h3>{t('Biggest xG upsets', 'แมตช์พลิกล็อก xG มากที่สุด')}</h3>
          <p className="dx-sub">
            {t('Winning side with the largest negative xG difference (all 374 matches have xG).', 'ทีมชนะที่มีผลต่าง xG ติดลบมากที่สุด (มี xG ครบทั้ง 374 นัด)')}
          </p>
          <ul className="dx-list dx-r26-upsets">
            {c.xgUpsets.map((u) => {
              const inner = (
                <>
                  <span className="dx-r26-mdate">
                    <time dateTime={u.date}>{fmtDate(u.date, lang, { day: 'numeric', month: 'short' })}</time>
                    <small>{plus(u.xgDiff)} xG</small>
                  </span>
                  <span className="dx-r26-upset-body">
                    <span className="dx-r26-mteams">
                      <span className="dx-r26-mside" data-win={u.hg > u.ag || undefined}>
                        <ClubLabel club={map[u.home]} size={20} />
                      </span>
                      <b className="dx-r26-mscore">{u.hg}–{u.ag}</b>
                      <span className="dx-r26-mside" data-win={u.ag > u.hg || undefined}>
                        <ClubLabel club={map[u.away]} size={20} />
                      </span>
                    </span>
                    <small className="dx-r26-xgline">
                      xG {n2(u.hxg)} – {n2(u.axg)} · {u.source}
                    </small>
                  </span>
                </>
              );
              return (
                <li key={`${u.date}-${u.home}-${u.away}`}>
                  {u.id ? <MatchLink id={u.id} className="dx-list-a dx-r26-mrow">{inner}</MatchLink> : <div className="dx-list-a dx-r26-mrow">{inner}</div>}
                </li>
              );
            })}
          </ul>
        </div>

        <div>
          <h3>{t(`Verified 2026 PL Hat-Tricks (${c.hatTricks.length})`, `แฮตทริกพรีเมียร์ลีกปี 2026 ครบทั้งหมด (${c.hatTricks.length} ครั้ง)`)}</h3>
          <p className="dx-sub">
            {t('Every 3+ goal haul verified across all 374 match event logs.', 'ผู้เล่นที่ยิงตั้งแต่ 3 ประตูขึ้นไปต่อนัด ครบทุกครั้งจากบันทึกทั้ง 374 นัด')}
          </p>
          <ul className="dx-list dx-r26-hats">
            {c.hatTricks.map((h) => {
              const inner = (
                <>
                  <Crest slug={h.club} size={28} />
                  <span className="dx-list-main">
                    <b>{h.player}</b>
                    <small>
                      {clubName(map[h.home], lang, true)} {h.hg}–{h.ag} {clubName(map[h.away], lang, true)} · {fmtDate(h.date, lang, { day: 'numeric', month: 'short' })}
                    </small>
                  </span>
                  <span className="dx-r26-hatmins">{h.minutes.map((m) => `${m}'`).join(', ')}</span>
                </>
              );
              return (
                <li key={`${h.date}-${h.key}`} style={clubVars(map[h.club]?.color ?? '#777777')}>
                  {h.id ? <MatchLink id={h.id} className="dx-list-a">{inner}</MatchLink> : <div className="dx-list-a">{inner}</div>}
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="dx-grid2 dx-gap">
        <Figure
          title={t(`Penalties scored (${data.meta.penGoalsTotal} in 2026)`, `จุดโทษที่ยิงเข้า (${data.meta.penGoalsTotal} ลูกในปี 2026)`)}
          lede={t('Scored penalty events (pen_goal) from all 374 matches. Missed penalties are omitted because provider coverage differs between seasons.', 'นับจากเหตุการณ์ยิงจุดโทษเข้า (pen_goal) ครบทั้ง 374 นัด ไม่รวมจุดโทษที่ยิงพลาดเนื่องจากข้อมูลผู้ให้บริการแต่ละฤดูกาลบันทึกไม่เท่ากัน')}
          file={`recap2026-pens-${penTab}`}
          side={
            <Tabs
              label={t('Penalty view', 'มุมมองจุดโทษ')}
              value={penTab}
              onChange={setPenTab}
              options={[
                { v: 'club', label: t('Clubs', 'สโมสร') },
                { v: 'player', label: t('Players', 'นักเตะ') },
                { v: 'conceded', label: t('Conceded', 'เสียจุดโทษ') },
              ]}
            />
          }
        >
          <HBars items={penBars} />
        </Figure>

        <Figure
          title={t(
            `Cards & Discipline (${int(data.meta.yellowTotal)}Y · ${data.meta.directRedTotal + data.meta.secondYellowTotal}R)`,
            `ใบเหลือง-ใบแดง (${int(data.meta.yellowTotal)} เหลือง · ${data.meta.directRedTotal + data.meta.secondYellowTotal} แดง)`,
          )}
          lede={t(
            `Yellow = single yellow card events; Red = ${data.meta.directRedTotal} direct reds + ${data.meta.secondYellowTotal} second-yellow dismissals across ${data.meta.eventCovered} matches.`,
            `ใบเหลืองนับเหตุการณ์ใบเหลืองเดี่ยว ส่วนใบแดงรวมแดงตรง ${data.meta.directRedTotal} ใบ + เหลืองแดง ${data.meta.secondYellowTotal} ใบ จากครบ ${data.meta.eventCovered} นัด`,
          )}
          file={`recap2026-cards-${cardTab}`}
          side={
            <Tabs
              label={t('Cards view', 'มุมมองใบเหลือง-แดง')}
              value={cardTab}
              onChange={setCardTab}
              options={[
                { v: 'yc', label: t('Club Y', 'ทีมเหลือง') },
                { v: 'rc', label: t('Club R', 'ทีมแดง') },
                { v: 'yp', label: t('Player Y', 'คนเหลือง') },
                { v: 'rp', label: t('Player R', 'คนแดง') },
              ]}
            />
          }
        >
          <HBars items={cardBars} />
        </Figure>
      </div>
    </section>
  );
}

/* ---------- (d) Team and Match Highlights 2026 ---------- */

function Highlights({ data }: { data: Recap2026Data }) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const nm = (slug: string) => clubName(map[slug], lang, true) || slug;
  const h = data.highlights;

  const leader = data.table[0];
  const att = h.bestAttack[0];
  const def = h.bestDefense;
  const cs = h.mostCleanSheets;
  const home = h.bestHome[0];
  const home2 = h.bestHome[1];
  const away = h.bestAway[0];
  const away2 = h.bestAway[1];

  type HighlightCard = {
    key: string;
    slugs: string[];
    label: string;
    who: string;
    sub: string;
    value: string;
  };

  const cards: HighlightCard[] = [
    leader && {
      key: 'pts',
      slugs: [leader.slug],
      label: t('Most points', 'แต้มมากที่สุด'),
      who: nm(leader.slug),
      sub: t(`${n2(leader.ppg)} PPG · ${leader.w}W-${leader.d}D-${leader.l}L (${leader.mp} MP)`, `${n2(leader.ppg)} แต้ม/นัด · ${leader.w}-${leader.d}-${leader.l} (${leader.mp} นัด)`),
      value: String(leader.pts),
    },
    att && {
      key: 'att',
      slugs: [att.slug],
      label: t('Best attack', 'เกมรุกดีที่สุด'),
      who: nm(att.slug),
      sub: t(`${n2(att.perMatch)} goals/match in ${att.mp} games`, `${n2(att.perMatch)} ประตู/นัด จาก ${att.mp} นัด`),
      value: String(att.gf),
    },
    def.length > 0 && {
      key: 'def',
      slugs: def.map((x) => x.slug),
      label: t('Best defence (fewest conceded)', 'เกมรับแน่นที่สุด (เสียน้อยสุด)'),
      who: def.map((x) => nm(x.slug)).join(' & '),
      sub: t(
        `${n2(def[0].perMatch)} conceded/match in ${def[0].mp} games${def.length > 1 ? ' (tied)' : ''}`,
        `เสีย ${n2(def[0].perMatch)} ประตู/นัด จาก ${def[0].mp} นัด${def.length > 1 ? ' (เท่ากัน)' : ''}`,
      ),
      value: String(def[0].ga),
    },
    cs.length > 0 && {
      key: 'cs',
      slugs: cs.map((x) => x.slug),
      label: t('Most clean sheets', 'คลีนชีตมากที่สุด'),
      who: cs.map((x) => nm(x.slug)).join(' & '),
      sub: t(
        `in ${cs[0].mp} matches (${pc((cs[0].cs / cs[0].mp) * 100)})${cs.length > 1 ? ' · tied' : ''}`,
        `จาก ${cs[0].mp} นัด (${pc((cs[0].cs / cs[0].mp) * 100)})${cs.length > 1 ? ' · เท่ากัน' : ''}`,
      ),
      value: String(cs[0].cs),
    },
    home && {
      key: 'home',
      slugs: [home.slug],
      label: t('Best home record', 'ผลงานในบ้านดีที่สุด'),
      who: nm(home.slug),
      sub: t(
        `${n2(home.ppg)} PPG (${home.w}-${home.d}-${home.l} in ${home.mp})${home2 && home2.pts === home.pts ? ` · ${nm(home2.slug)} also ${home2.pts} in ${home2.mp}` : ''}`,
        `${n2(home.ppg)} แต้ม/นัด (${home.w}-${home.d}-${home.l} จาก ${home.mp} นัด)${home2 && home2.pts === home.pts ? ` · ${nm(home2.slug)} เท่ากัน ${home2.pts} แต้มจาก ${home2.mp} นัด` : ''}`,
      ),
      value: String(home.pts),
    },
    away && {
      key: 'away',
      slugs: [away.slug],
      label: t('Best away record', 'ผลงานนอกบ้านดีที่สุด'),
      who: nm(away.slug),
      sub: t(
        `${n2(away.ppg)} PPG (${away.w}-${away.d}-${away.l} in ${away.mp})${away2 ? ` · next ${nm(away2.slug)} ${away2.pts}` : ''}`,
        `${n2(away.ppg)} แต้ม/นัด (${away.w}-${away.d}-${away.l} จาก ${away.mp} นัด)${away2 ? ` · อันดับ 2 ${nm(away2.slug)} ${away2.pts}` : ''}`,
      ),
      value: String(away.pts),
    },
  ].filter((x): x is HighlightCard => Boolean(x));

  return (
    <section id="highlights">
      <h2>{t('Team & Match Highlights 2026', 'ไฮไลต์ทีมและแมตช์เด่นปี 2026')}</h2>
      <p className="dx-lede">
        {t(
          'Computed strictly from local 2026 Premier League match logs. Club superlatives compare the 17 clubs active in both 2025/26 and 2026/27 so half-year clubs do not skew fewest-conceded or cumulative totals.',
          'คำนวณจากบันทึกการแข่งขันพรีเมียร์ลีกปี 2026 ในระบบโดยตรง โดยสถิติทีมเด่นเปรียบเทียบเฉพาะ 17 สโมสรที่ลงเล่นทั้งสองช่วงฤดูกาล เพื่อไม่ให้ทีมครึ่งปีทำให้ตัวเลขเสียประตูน้อยสุดหรือยอดสะสมคลาดเคลื่อน',
        )}
      </p>

      <ul className="dx-marks8 dx-r26-marks">
        {cards.map((c) => {
          const primary = c.slugs[0];
          const inner = (
            <>
              <span className="dx-r26-crests">
                {c.slugs.map((s) => (
                  <Crest key={s} slug={s} size={c.slugs.length > 1 ? 34 : 44} />
                ))}
              </span>
              <span>
                <small>{c.label}</small>
                <b>{c.who}</b>
                <small>{c.sub}</small>
              </span>
              <em>{c.value}</em>
            </>
          );
          return (
            <li key={c.key} style={clubVars(map[primary]?.color ?? '#777777')}>
              <ClubLink slug={primary}>{inner}</ClubLink>
            </li>
          );
        })}
      </ul>

      <div className="dx-gap">
        <h3>{t('2026 match outcomes', 'สัดส่วนผลการแข่งขันปี 2026')}</h3>
        <p className="dx-sub">
          {t(
            `${data.meta.matches} completed Premier League matches · ${int(data.meta.totalGoals)} goals (${n2(data.meta.avgGoals)} per match)`,
            `${data.meta.matches} นัดพรีเมียร์ลีกที่แข่งจบ · ${int(data.meta.totalGoals)} ประตู (${n2(data.meta.avgGoals)} ต่อนัด)`,
          )}
        </p>
        <Split
          parts={[
            { k: 'h', name: t('Home wins', 'เจ้าบ้านชนะ'), v: data.meta.homeWins, color: 'var(--accent)' },
            { k: 'd', name: t('Draws', 'เสมอ'), v: data.meta.draws, color: 'var(--drew)' },
            { k: 'a', name: t('Away wins', 'ทีมเยือนชนะ'), v: data.meta.awayWins, color: 'var(--cl-zone)' },
          ]}
        />
      </div>

      <div className="dx-grid2 dx-gap">
        <MatchHighlightList
          title={t('Highest-scoring matches', 'แมตช์ยิงประตูรวมมากที่สุด')}
          lede={t(`All ${h.highestScoring.length} matches with 7+ goals (two 8-goal games, seven 7-goal games)`, `ทุกนัดที่ยิงรวมตั้งแต่ 7 ประตูขึ้นไป (${h.highestScoring.length} นัด: 8 ประตู 2 นัด, 7 ประตู 7 นัด)`)}
          items={h.highestScoring}
          badge={(m) => t(`${m.total} goals`, `${m.total} ประตู`)}
        />
        <MatchHighlightList
          title={t('Biggest wins', 'ชัยชนะขาดลอยที่สุด')}
          lede={t(`All ${h.biggestWins.length} matches decided by 5+ goals`, `ทุกนัดที่ชนะห่างตั้งแต่ 5 ประตูขึ้นไป (${h.biggestWins.length} นัด)`)}
          items={h.biggestWins}
          badge={(m) => `+${m.margin}`}
        />
      </div>
    </section>
  );
}

function MatchHighlightList({
  title,
  lede,
  items,
  badge,
}: {
  title: string;
  lede: string;
  items: RecapMatchItem[];
  badge: (m: RecapMatchItem) => string;
}) {
  const { lang } = useT();
  const { map } = useSeason();

  return (
    <div>
      <h3>{title}</h3>
      <p className="dx-sub">{lede}</p>
      <ul className="dx-list dx-r26-matches">
        {items.map((m) => {
          const content = (
            <>
              <span className="dx-r26-mdate">
                <time dateTime={m.date}>{fmtDate(m.date, lang, { day: 'numeric', month: 'short' })}</time>
                <small>{badge(m)}</small>
              </span>
              <span className="dx-r26-mteams">
                <span className="dx-r26-mside" data-win={m.hg > m.ag || undefined}>
                  <ClubLabel club={map[m.home]} size={20} />
                </span>
                <b className="dx-r26-mscore">
                  {m.hg}–{m.ag}
                </b>
                <span className="dx-r26-mside" data-win={m.ag > m.hg || undefined}>
                  <ClubLabel club={map[m.away]} size={20} />
                </span>
              </span>
            </>
          );
          return (
            <li key={`${m.date}-${m.home}-${m.away}`}>
              {m.id ? (
                <MatchLink id={m.id} className="dx-list-a dx-r26-mrow">
                  {content}
                </MatchLink>
              ) : (
                <div className="dx-list-a dx-r26-mrow">{content}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------- (e) Methodology & Sources ---------- */

function Methodology({ data }: { data: Recap2026Data }) {
  const { t } = useT();
  return (
    <section id="sources" className="dx-r26-method">
      <h2>{t('Methodology & Sources', 'วิธีคำนวณและแหล่งข้อมูล')}</h2>
      <div className="dx-r26-method-grid">
        <div>
          <h3>{t('Scope & date window', 'ขอบเขตและช่วงเวลา')}</h3>
          <p>
            {t(
              `Includes only completed Premier League matches dated 1 Jan – 31 Dec 2026 in local league date (Europe/London; actual fixtures ${data.meta.from} to ${data.meta.to}), combining ${data.meta.s2526} matches from 2025/26 and ${data.meta.s2627} matches from 2026/27. Domestic cups, European competitions, and internationals are excluded.`,
              `นับเฉพาะเกมพรีเมียร์ลีกที่แข่งจบระหว่าง 1 ม.ค. – 31 ธ.ค. 2026 ตามวันที่แข่งขันท้องถิ่นอังกฤษ (Europe/London; วันที่แข่งจริง ${data.meta.from} ถึง ${data.meta.to}) รวม ${data.meta.s2526} นัดจากฤดูกาล 2025/26 และ ${data.meta.s2627} นัดจาก 2026/27 ไม่รวมบอลถ้วย บอลยุโรป และทีมชาติ`,
            )}
          </p>
        </div>
        <div>
          <h3>{t('Local match, xG & event coverage', 'ความครอบคลุมข้อมูลในเครื่อง')}</h3>
          <p>
            {t(
              `Table, streaks, two-half swings, home/away splits, Top-5 mini-league, Giant Killers, xG performance (${data.meta.xgCovered}/${data.meta.matches}: ${data.meta.xgUnderstat} Understat + ${data.meta.xgFotmob} FotMob), xG upsets, comebacks, late goals, hat-tricks, scored penalties (${data.meta.penGoalsTotal}), and cards are all computed directly from local 2026 match and event logs (${data.meta.eventCovered}/${data.meta.matches} matches; ${int(data.meta.goalEventsMatched)}/${int(data.meta.totalGoals)} goals matched). Missed penalties are omitted due to uneven provider coverage.`,
              `ตารางคะแนน, สถิติต่อเนื่อง, สองครึ่งปี, เหย้า-เยือน, มินิลีกท็อป 5, นักฆ่ายักษ์, ผลงาน xG (${data.meta.xgCovered}/${data.meta.matches}: Understat ${data.meta.xgUnderstat} + FotMob ${data.meta.xgFotmob}), พลิกล็อก xG, คัมแบ็ก, ประตูท้ายเกม, แฮตทริก, จุดโทษที่ยิงเข้า (${data.meta.penGoalsTotal}) และใบเหลือง-แดง คำนวณจากไฟล์แมตช์และบันทึกเหตุการณ์ในระบบครบทุกนัด (${data.meta.eventCovered}/${data.meta.matches} นัด; ตรงครบ ${int(data.meta.goalEventsMatched)}/${int(data.meta.totalGoals)} ประตู) ส่วนจุดโทษที่ยิงพลาดไม่นำมาแสดงเพราะบันทึกไม่ครบทั้งสองแหล่ง`,
            )}
          </p>
        </div>
        <div>
          <h3>{t('Player totals, ties & decimals', 'สถิตินักเตะ การเสมอ และทศนิยม')}</h3>
          <p>
            {t(
              'Individual calendar-year Goals, Assists, and G+A totals come from StatMuse calendar-year PL queries (cross-checked with AS USA) because local player files store season aggregates. Ties use shared ranks and show everyone on the Top 5 cutoff; Team Carriers requires G+A ≥ 12 and excludes unsplit multi-club transfers. All decimals are rounded to 2 decimal places.',
              'ยอดรวม Goals, Assists และ G+A รายบุคคลปี 2026 ใช้ข้อมูลจาก StatMuse (ตรวจสอบกับ AS USA) เนื่องจากไฟล์นักเตะในเครื่องเก็บเป็นยอดรวมรายฤดูกาล อันดับที่เท่ากันใช้ shared rank และแสดงทุกคนตรงเส้น Top 5 ส่วนตารางแบกทีมใช้เกณฑ์ G+A ≥ 12 และตัดกรณีย้ายทีมที่ไม่มีตัวเลขแยกสโมสร ทศนิยมทั้งหมดปัดเป็น 2 ตำแหน่ง',
            )}
          </p>
        </div>
      </div>

      <div className="dx-r26-srcs">
        <h3>{t('External references', 'แหล่งอ้างอิงภายนอก')}</h3>
        <ul>
          {SOURCES.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noreferrer" className="dx-btn">
                <span>{t(s.en, s.th)}</span>
                <ExternalLink size={15} aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
