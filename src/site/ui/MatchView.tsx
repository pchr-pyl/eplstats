'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Play } from 'lucide-react';
import type { CSSProperties } from 'react';
import { loadMatch, useFile, useSeen, useT } from '../lib/client';
import { highlightSearch, verifiedHighlight } from '../lib/highlights';
import { seasonName, useSeason } from '../lib/season';
import { clubName, matchColors, matchHex } from '../lib/theme';
import type { ClubMap, Goal, MatchFile, Side } from '../lib/types';
import { Notice, clubOf } from './bits';
import { ShareButton } from './kit';
import { Around, Before, Events, Leaders, PlayerTables, ShotRace, TeamStats, Teams, type MatchCtx } from './MatchParts';
import { compName } from './club/shared';
import { Key, TacticalPitch } from './Pitch';
import { Scoreboard } from './Scoreboard';

export function MatchView() {
  const { t } = useT();
  const { map: clubs } = useSeason();
  const raw = useSearchParams().get('id');
  // Match reports use fbref's 8-character ids and FotMob's `fotmob-N` ids.
  // Keep the accepted formats in sync with links emitted by the homepage.
  const id = raw && /^(?:[0-9a-f]{8}|fotmob-\d+)$/.test(raw) ? raw : null;
  const [file, retry] = useFile(id, loadMatch);
  if (file.state === 'loading') return <div className="dx-skel" aria-busy="true"><span className="dx-sr">{t('Loading match', 'กำลังโหลดข้อมูลนัด')}</span></div>;
  if (file.state === 'error')
    return (
      <Notice
        title={t('This match could not be loaded', 'โหลดข้อมูลนัดนี้ไม่ได้')}
        body={id ? t('Check your connection and try again.', 'ตรวจสอบการเชื่อมต่อแล้วลองใหม่') : t('Pick a match from the results.', 'เลือกนัดจากหน้าผลการแข่งขัน')}
        action={id
          ? <button type="button" className="dx-btn dx-btn-solid" onClick={retry}>{t('Try again', 'ลองใหม่')}</button>
          : <Link href="/" className="dx-btn dx-btn-solid">{t('See results', 'ดูผลการแข่งขัน')}</Link>}
      />
    );
  return <Match m={file.data} clubs={clubs} />;
}

const goalKind = (type: string): Goal['kind'] | null =>
  type === 'goal' ? 'goal' : type === 'pen_goal' ? 'pen' : type === 'own_goal' ? 'own' : null;

function Match({ m, clubs }: { m: MatchFile; clubs: ClubMap }) {
  const { lang, t } = useT();
  const colors = matchColors(m.home.slug, m.away.slug, clubs);
  const nm = (s: Side) => (clubOf(clubs, m[s].slug) ? clubName(clubs[m[s].slug!], lang, true) : m[s].name);
  const names = { home: nm('home'), away: nm('away') };
  const goals = m.events.flatMap((e): Goal[] => {
    const kind = goalKind(e.type);
    return kind ? [{ side: e.side, min: e.minute, player: e.player ?? '', kind }] : [];
  });
  const ctx: MatchCtx = { m, colors, names, hex: matchHex(m.home.slug, m.away.slug, clubs) };
  const mw = /Matchweek (\d+)/.exec(m.round ?? '')?.[1];
  return (
    <>
      <Scoreboard
        id={m.id} level={1} clubs={clubs} date={m.date} time={m.kickoff} goals={goals}
        home={{ slug: m.home.slug, name: m.home.name, score: m.home.score, pens: m.home.pens }}
        away={{ slug: m.away.slug, name: m.away.name, score: m.away.score, pens: m.away.pens }}
        line={[
          compName(m.competition, lang),
          ...(mw ? [t(`Matchweek ${mw}`, `นัดที่ ${mw}`)] : m.round && !m.round.includes(m.competition) ? [m.round] : []),
          ...(m.venue ? [m.venue] : []),
          ...(m.attendance ? [t(`${m.attendance} in attendance`, `ผู้ชม ${m.attendance} คน`)] : []),
          ...(m.referee ? [t(`Referee ${m.referee}`, `ผู้ตัดสิน ${m.referee}`)] : []),
          seasonName(m.season),
        ]}
        action={<div className="dx-board-acts"><Highlights m={m} clubs={clubs} /><ShareButton /></div>}
      />
      {m.basic ? <Basic {...ctx} /> : <>
      <nav className="dx-subnav" aria-label={t('Parts of this match', 'หัวข้อของนัดนี้')}>
        <div>
          {([['flow', 'Match', 'รูปเกม'], ['pitch', 'Pitch', 'บนสนาม'], ['shots', 'Shots', 'การยิง'], ['stats', 'Team stats', 'สถิติทีม'], ['players', 'Players', 'ผู้เล่น'], ['meetings', 'Meetings', 'เคยพบกัน']] as const)
            .filter(([k]) => k !== 'shots' || m.shots?.length || m.tactical?.shots?.length)
            .map(([k, en, th]) => <a key={k} href={`#${k}`}>{t(en, th)}</a>)}
        </div>
      </nav>
      <div className="dx-wrap dx-stack">
        <div id="flow" className="dx-stack-in"><Flow m={m} colors={colors} names={names} /><Events {...ctx} /></div>
        <div id="pitch" className="dx-stack-in"><TacticalPitch m={m} colors={colors} names={names} /><Teams {...ctx} /><Leaders {...ctx} /></div>
        <ShotRace {...ctx} />
        <div id="stats"><TeamStats {...ctx} /></div>
        <div id="players"><PlayerTables {...ctx} /></div>
        <div id="meetings" className="dx-stack-in"><Before {...ctx} /><Around {...ctx} /></div>
        {(m.reportUrl || m.h2hUrl || (m.home.slug && clubs[m.home.slug] && m.away.slug && clubs[m.away.slug])) && (
          <p className="dx-meet">
            {m.home.slug && clubs[m.home.slug] && m.away.slug && clubs[m.away.slug] && (
              <Link className="dx-btn dx-btn-solid" href={`/tactical-board/?home=${m.home.slug}&away=${m.away.slug}`}>{t('Open on tactical board', 'เปิดในกระดานแท็กติก')}</Link>
            )}
            {m.reportUrl && <a className="dx-btn" href={m.reportUrl} target="_blank" rel="noopener noreferrer">{m.source === 'fotmob' ? t('Match page on FotMob', 'หน้านัดนี้บน FotMob') : t('Match report on fbref', 'รายงานนัดนี้บน fbref')}</a>}
            {m.h2hUrl && <a className="dx-btn" href={m.h2hUrl} target="_blank" rel="noopener noreferrer">{t('Every meeting on fbref', 'การพบกันทั้งหมดบน fbref')}</a>}
          </p>
        )}
      </div>
      </>}
    </>
  );
}

/** Below the header of a match whose result is all we have. */
function Basic(ctx: MatchCtx) {
  const { t } = useT();
  return (
    <div className="dx-wrap dx-stack">
      <section>
        <h2>{t('No detailed report', 'ไม่มีรายงานละเอียด')}</h2>
        <p className="dx-lede">{t('We only have the result of this match. Goals, line-ups, shots and player figures are not available.', 'นัดนี้มีเฉพาะผลการแข่งขัน ไม่มีข้อมูลผู้ทำประตู รายชื่อผู้เล่น การยิง และสถิติผู้เล่น')}</p>
        {ctx.m.reportUrl && <p className="dx-meet" style={{ marginTop: 16 }}><a className="dx-btn" href={ctx.m.reportUrl} target="_blank" rel="noopener noreferrer">{t('Match page on fbref', 'หน้านัดนี้บน fbref')}</a></p>}
      </section>
      <Around {...ctx} />
    </div>
  );
}

/** Opens the verified highlight video, or a YouTube search when there is none. Finished matches only. */
function Highlights({ m, clubs }: { m: MatchFile; clubs: ClubMap }) {
  const { t } = useT();
  if (m.home.score == null || m.away.score == null) return null;
  // the search stays in English whatever the page language: most uploads are titled that way
  const name = (s: Side) => clubName(clubOf(clubs, m[s].slug), 'en') || m[s].name;
  const video = verifiedHighlight(m.id);
  const label = video ? t('Watch highlights', 'ดูไฮไลต์') : t('Find highlights', 'ค้นหาไฮไลต์');
  return (
    <a
      className="dx-btn dx-hl" target="_blank" rel="noopener noreferrer"
      href={video ?? highlightSearch([name('home'), name('away'), `${m.home.score}-${m.away.score}`, m.competition, seasonName(m.season)])}
      aria-label={`${label} ${t('on YouTube (opens in a new tab)', 'บน YouTube (เปิดในแท็บใหม่)')}`}
    >
      <Play size={17} fill="currentColor" aria-hidden />
      {label}
    </a>
  );
}

type Ctx = { m: MatchFile; colors: Record<Side, CSSProperties>; names: Record<Side, string> };

/** Momentum by minute with goals and cards on the same time axis. */
function Flow({ m, colors, names }: Ctx) {
  const { t } = useT();
  const ref = useSeen<HTMLDivElement>();
  const mom = m.tactical?.momentum ?? [];
  const evs = m.events.filter((e) => goalKind(e.type) || e.type === 'red' || e.type === 'second_yellow');
  const minute = (e: { minute: string; sort: number }) => {
    // FotMob stores `sort` as the event's list index, while other match feeds
    // encode a time there. Use the displayed minute when it is available.
    const match = /^(\d+)(?:\+(\d+))?$/.exec(e.minute);
    return match
      ? Number(match[1]) + Number(match[2] ?? 0) / 10
      : Math.floor(e.sort / 100) + (e.sort % 100) / 10;
  };
  const end = Math.max(90, ...mom.map((x) => x.minute), ...evs.map(minute));
  const peak = Math.max(1, ...mom.map((x) => Math.abs(x.value)));
  return (
    <section>
      <h2>{t('How it went', 'รูปเกม')}</h2>
      <div className="dx-flow" ref={ref} data-flat={!mom.length || undefined}>
        {mom.length > 0 && (
          <div className="dx-flow-bars" aria-hidden>
            {mom.map((x) => (
              <i key={x.minute} data-side={x.value >= 0 ? 'home' : 'away'}
                style={{ ...colors[x.value >= 0 ? 'home' : 'away'], left: `${(x.minute / (end + 1)) * 100}%`, width: `${100 / (end + 1)}%`, '--v': Math.abs(x.value) / peak, '--k': x.minute } as CSSProperties} />
            ))}
          </div>
        )}
        <div className="dx-flow-axis" aria-hidden>
          {[0, 15, 30, 45, 60, 75, 90].map((x) => <span key={x} style={{ left: `${(x / (end + 1)) * 100}%` }}>{x}&apos;</span>)}
        </div>
        <ol className="dx-flow-ev">
          {evs.map((e, i) => {
            const g = goalKind(e.type);
            const x = (minute(e) / (end + 1)) * 100;
            // labels of events close together would overprint each other
            const next = evs.slice(i + 1).find((o) => o.side === e.side);
            const room = next ? ((minute(next) - minute(e)) / (end + 1)) * 100 : 100;
            return (
              <li key={i} data-tight={room < 5 ? 'all' : room < 20 ? 'name' : undefined} data-side={e.side} data-edge={x > 82 ? 'r' : x < 12 ? 'l' : undefined} style={{ ...colors[e.side], left: `${x}%` }}>
                <span className={g ? 'dx-ev-goal' : 'dx-ev-red'} aria-hidden />
                <span className="dx-ev-t"><b>{g ? e.score.replace(':', '–') : t('Red card', 'ใบแดง')}</b> <span>{e.player} {e.minute}&apos;</span></span>
              </li>
            );
          })}
        </ol>
      </div>
      <p className="dx-tac-cap">
        <Key style={colors.home}>{names.home}</Key><Key style={colors.away}>{names.away}</Key>
        <span>{mom.length ? t('Taller bars mean more pressure in that minute.', 'แท่งยิ่งสูงยิ่งกดดันในนาทีนั้น') : t('Minute-by-minute pressure is not available for this match.', 'นัดนี้ยังไม่มีข้อมูลความกดดันรายนาที')}</span>
      </p>
    </section>
  );
}
