'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import { ExternalLink } from 'lucide-react';
import { fmtDate, useSeen, useT } from '../lib/client';
import type { Recap2026Data, RecapClubRow, RecapMatchItem, RecapPlayerRow } from '../lib/recap2026';
import { useSeason } from '../lib/season';
import { clubName, clubVars } from '../lib/theme';
import { ClubLabel, ClubLink, Crest, MatchLink, PlayerLink, Shirt } from './bits';
import { DataTable, Figures, Pills, SearchBox, ShareButton, Split, int, n2, pc, type Col } from './kit';

const SECTIONS = [
  { id: 'attack', en: 'Attacking Kings', th: 'ราชาเกมรุก' },
  { id: 'table', en: '2026 League Table', th: 'ตารางปี 2026' },
  { id: 'carriers', en: 'Team Carriers', th: 'แบกทีมหนักสุด' },
  { id: 'highlights', en: 'Highlights', th: 'ไฮไลต์ทีมและแมตช์' },
  { id: 'sources', en: 'Methodology & Sources', th: 'วิธีคำนวณและแหล่งข้อมูล' },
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
        <div>
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`}>
              {t(s.en, s.th)}
            </a>
          ))}
        </div>
      </nav>

      <div className="dx-wrap dx-stack">
        <AttackingKings data={data} />
        <CalendarTable data={data} />
        <TeamCarriers data={data} />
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
        <KingBoard
          title={t('Goals', 'ประตู')}
          rows={data.attackingKings.goals}
        />
        <KingBoard
          title={t('Assists', 'แอสซิสต์')}
          rows={data.attackingKings.assists}
        />
        <KingBoard
          title={t('Goals + Assists', 'ประตู + แอสซิสต์ (G+A)')}
          rows={data.attackingKings.ga}
          showSplit
        />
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
  const winRun = h.longestWin[0];
  const unbRun = h.longestUnbeaten[0];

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
    winRun && {
      key: 'win',
      slugs: [winRun.slug],
      label: t('Longest winning run', 'ชนะติดต่อกันยาวที่สุด'),
      who: nm(winRun.slug),
      sub: `${fmtDate(winRun.from, lang)} – ${fmtDate(winRun.to, lang)}`,
      value: String(winRun.n),
    },
    unbRun && {
      key: 'unb',
      slugs: [unbRun.slug],
      label: t('Longest unbeaten run', 'ไม่แพ้ติดต่อกันยาวที่สุด'),
      who: nm(unbRun.slug),
      sub: `${fmtDate(unbRun.from, lang)} – ${fmtDate(unbRun.to, lang)}`,
      value: String(unbRun.n),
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
          <h3>{t('Local verification vs provider totals', 'ข้อมูลที่คำนวณเองเทียบกับข้อมูลผู้ให้บริการ')}</h3>
          <p>
            {t(
              'The 23-club calendar-year table, team-goal denominators, club superlatives, and match highlights are computed directly from this site’s local match logs (374 unique matches / 748 club-appearances) and cross-checked against PLStandings and AS USA. Because local player datasets store season-level aggregates rather than complete match-by-match calendar splits, individual 2026 player totals (Goals, Assists, G+A) come from StatMuse calendar-year queries and are cross-checked with AS USA.',
              'ตารางคะแนนทั้ง 23 สโมสร, ตัวส่วนประตูทีม, สถิติทีมเด่น และแมตช์ไฮไลต์ คำนวณใหม่โดยตรงจาก local match logs ของเว็บไซต์ (374 นัด / 748 club-appearances) และตรวจสอบตรงกับ PLStandings และ AS USA ส่วนสถิตินักเตะรายบุคคล (Goals, Assists, G+A) ใช้ข้อมูลจาก StatMuse (และตรวจเทียบกับ AS USA) เนื่องจากไฟล์นักเตะในเครื่องเก็บเป็นยอดรวมรายฤดูกาล ไม่ใช่รายนัดครบทั้งสองช่วงปี',
            )}
          </p>
        </div>
        <div>
          <h3>{t('Ranking, ties & decimals', 'การจัดอันดับ การเสมอ และทศนิยม')}</h3>
          <p>
            {t(
              'Player leaderboards use shared ranks for ties and display all players tied on the Top 5 cutoff. Biggest Team Carriers requires G+A ≥ 12 and excludes players whose 2026 league totals spanned multiple clubs without a verified club split. All rates and percentages are rounded to exactly 2 decimal places.',
              'ตารางผู้นำนักเตะใช้ shared rank เมื่อตัวเลขเท่ากันและแสดงทุกคนที่เสมอกันตรงเส้น Top 5 ส่วนตารางนักเตะแบกทีมใช้เกณฑ์ G+A ≥ 12 และตัดผู้เล่นที่ย้ายทีมกลางปีโดยไม่มีตัวเลขแยกสโมสรที่ยืนยันได้ อัตราเฉลี่ยและเปอร์เซ็นต์ทั้งหมดปัดเป็นทศนิยม 2 ตำแหน่ง',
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
