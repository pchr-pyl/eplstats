'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { CSSProperties } from 'react';
import { loadMatch, useFile, useSeen, useT } from '../_lib/client';
import { playerKey } from '../_lib/key';
import { clubName, matchColors } from '../_lib/theme';
import type { ClubMap, Goal, MatchFile, Side } from '../_lib/types';
import { Notice, PlayerLink, clubOf } from './bits';
import { compName } from './ClubView';
import { Key, TacticalPitch } from './Pitch';
import { Scoreboard } from './Scoreboard';

const SIDES: Side[] = ['home', 'away'];

export function MatchView({ clubs }: { clubs: ClubMap }) {
  const { t } = useT();
  const raw = useSearchParams().get('id');
  const id = raw && /^[0-9a-f]{8}$/.test(raw) ? raw : null;
  const [file, retry] = useFile(id, loadMatch);
  if (file.state === 'loading') return <div className="dx-skel" aria-busy="true"><span className="dx-sr">{t('Loading match', 'กำลังโหลดข้อมูลนัด')}</span></div>;
  if (file.state === 'error')
    return (
      <Notice
        title={t('This match could not be loaded', 'โหลดข้อมูลนัดนี้ไม่ได้')}
        body={id ? t('Check your connection and try again.', 'ตรวจสอบการเชื่อมต่อแล้วลองใหม่') : t('Pick a match from the results.', 'เลือกนัดจากหน้าผลการแข่งขัน')}
        action={id
          ? <button type="button" className="dx-btn dx-btn-solid" onClick={retry}>{t('Try again', 'ลองใหม่')}</button>
          : <Link href="/demo/" className="dx-btn dx-btn-solid">{t('See results', 'ดูผลการแข่งขัน')}</Link>}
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
        ]}
      />
      <div className="dx-wrap dx-stack">
        <Flow m={m} colors={colors} names={names} />
        <TacticalPitch m={m} colors={colors} names={names} />
        <div className="dx-two">
          <Stats m={m} colors={colors} names={names} />
          <Performers m={m} clubs={clubs} colors={colors} names={names} />
        </div>
      </div>
    </>
  );
}

type Ctx = { m: MatchFile; colors: Record<Side, CSSProperties>; names: Record<Side, string> };

/** Momentum by minute with goals and cards on the same time axis. */
function Flow({ m, colors, names }: Ctx) {
  const { t } = useT();
  const ref = useSeen<HTMLDivElement>();
  const mom = m.tactical?.momentum ?? [];
  const evs = m.events.filter((e) => goalKind(e.type) || e.type === 'red' || e.type === 'second_yellow');
  const minute = (e: { sort: number }) => Math.floor(e.sort / 100) + (e.sort % 100) / 10;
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
            return (
              <li key={i} data-side={e.side} data-edge={x > 82 ? 'r' : x < 12 ? 'l' : undefined} style={{ ...colors[e.side], left: `${x}%` }}>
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

const STATS: [string, string, string][] = [
  ['possession', 'Possession', 'ครองบอล'], ['shots', 'Shots', 'ยิง'], ['sot', 'On target', 'ยิงตรงกรอบ'],
  ['corners', 'Corners', 'เตะมุม'], ['crosses', 'Crosses', 'ครอส'], ['interceptions', 'Interceptions', 'ตัดบอล'],
  ['saves', 'Saves', 'เซฟ'], ['fouls', 'Fouls', 'ฟาวล์'], ['offsides', 'Offsides', 'ล้ำหน้า'], ['yellow', 'Yellow cards', 'ใบเหลือง'],
];
const n = (v: string | number | null | undefined) => (v == null || v === '' ? null : parseFloat(String(v)));

function Stats({ m, colors, names }: Ctx) {
  const { t } = useT();
  const ref = useSeen<HTMLTableSectionElement>();
  const rows = STATS.flatMap(([k, en, th]) => {
    const s = m.teamStats?.[k];
    const h = n(s?.home), a = n(s?.away);
    return h == null || a == null ? [] : [{ k, label: t(en, th), h, a, pct: k === 'possession' }];
  });
  return (
    <section>
      <h2>{t('Team stats', 'สถิติทีม')}</h2>
      {!rows.length ? <Notice title={t('No team stats for this match', 'นัดนี้ไม่มีสถิติทีม')} /> : (
        <table className="dx-duel">
          <thead><tr><th scope="col">{names.home}</th><td /><th scope="col">{names.away}</th></tr></thead>
          <tbody ref={ref}>
            {rows.map((r, i) => {
              const sum = r.h + r.a || 1;
              return (
                <tr key={r.k} style={{ '--k': i } as CSSProperties}>
                  <td data-lead={r.h > r.a || undefined}>{r.h}{r.pct ? '%' : ''}</td>
                  <th scope="row">
                    {r.label}
                    <span className="dx-duel-bar" aria-hidden>
                      <i style={{ ...colors.home, '--v': r.h / sum } as CSSProperties} />
                      <i style={{ ...colors.away, '--v': r.a / sum } as CSSProperties} />
                    </span>
                  </th>
                  <td data-lead={r.a > r.h || undefined}>{r.a}{r.pct ? '%' : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

function Performers({ m, clubs, colors, names }: Ctx & { clubs: ClubMap }) {
  const { t } = useT();
  const int = (v?: string) => parseInt(v ?? '', 10) || 0;
  return (
    <section>
      <h2>{t('Who made the difference', 'คนสร้างความต่าง')}</h2>
      {SIDES.map((s) => {
        const list = (m.playerStats?.[s]?.rows ?? [])
          .map((r) => ({ r, g: int(r.goals), a: int(r.assists), sh: int(r.shots), sot: int(r.shots_on_target) }))
          .sort((a, b) => b.g - a.g || b.a - a.a || b.sot - a.sot || b.sh - a.sh || int(b.r.minutes) - int(a.r.minutes))
          .slice(0, 4);
        const slug = clubOf(clubs, m[s].slug)?.slug;
        return (
          <div key={s} className="dx-perf" style={colors[s]}>
            <h3><Key style={colors[s]}>{names[s]}</Key></h3>
            <ul className="dx-list">
              {list.map(({ r, g, a, sh }) => {
                const bits = [
                  g ? t(`${g} ${g > 1 ? 'goals' : 'goal'}`, `${g} ประตู`) : null,
                  a ? t(`${a} ${a > 1 ? 'assists' : 'assist'}`, `${a} แอสซิสต์`) : null,
                  t(`${sh} ${sh === 1 ? 'shot' : 'shots'}`, `ยิง ${sh}`), t(`${r.minutes} min`, `${r.minutes} นาที`),
                ].filter(Boolean).join(', ');
                const inner = <><span className="dx-num">{r.shirtnumber || '–'}</span><span className="dx-list-main"><b className="dx-trunc">{r.player}</b><small>{bits}</small></span></>;
                return (
                  <li key={r.player}>
                    {slug ? <PlayerLink club={slug} k={playerKey(r.player)} className="dx-list-a">{inner}</PlayerLink> : <span className="dx-list-a">{inner}</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
