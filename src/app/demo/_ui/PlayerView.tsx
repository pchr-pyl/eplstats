'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, type CSSProperties } from 'react';
import { fmtDate, loadPlayers, useFile, useSeen, useT } from '../_lib/client';
import { clubName, clubVars } from '../_lib/theme';
import type { Player, PlayerFile } from '../_lib/types';
import { ClubLink, Crest, MatchLink, Notice, PlayerLink, Roll, Shirt, Tabs, clubOf } from './bits';

export function PlayerView() {
  const { t } = useT();
  const q = useSearchParams();
  const rawClub = q.get('club');
  const club = rawClub && /^[a-z-]+$/.test(rawClub) ? rawClub : null;
  const key = q.get('p');
  const [file, retry] = useFile(club, loadPlayers);
  if (file.state === 'loading') return <div className="dx-skel" aria-busy="true"><span className="dx-sr">{t('Loading player', 'กำลังโหลดข้อมูลนักเตะ')}</span></div>;
  if (file.state === 'error')
    return (
      <Notice
        title={t('This player could not be loaded', 'โหลดข้อมูลนักเตะไม่ได้')}
        body={club ? t('Check your connection and try again.', 'ตรวจสอบการเชื่อมต่อแล้วลองใหม่') : t('Pick a player from the leaders.', 'เลือกนักเตะจากหน้าดาวเด่น')}
        action={club
          ? <button type="button" className="dx-btn dx-btn-solid" onClick={retry}>{t('Try again', 'ลองใหม่')}</button>
          : <Link href="/demo/#leaders" className="dx-btn dx-btn-solid">{t('See leaders', 'ดูดาวเด่น')}</Link>}
      />
    );
  const d = file.data;
  // Sources spell a few names differently; fall back to a unique shared surname.
  const last = key?.split('-').at(-1);
  const near = d.players.filter((x) => last && x.key.split('-').includes(last));
  const p = d.players.find((x) => x.key === key) ?? (near.length === 1 ? near[0] : undefined);
  if (!p)
    return (
      <Notice
        title={t('No minutes recorded for this player this season', 'ฤดูกาลนี้ยังไม่มีข้อมูลการลงเล่นของนักเตะคนนี้')}
        action={<Link href={`/demo/club/${d.club}/`} className="dx-btn dx-btn-solid">{t('See the squad', 'ดูนักเตะทั้งทีม')}</Link>}
      />
    );
  return <Profile key={p.key} p={p} d={d} />;
}

function Profile({ p, d }: { p: Player; d: PlayerFile }) {
  const { lang, t } = useT();
  const [scope, setScope] = useState<'all' | 'pl'>('all');
  const club = d.clubs[d.club];
  const pl = scope === 'pl' && p.pl ? p.pl : null;
  const s = pl
    ? { mp: pl.apps, min: pl.min, gls: pl.gls, ast: pl.ast, sh: pl.sh as number | null }
    : { mp: p.all.mp, min: p.all.min, gls: p.all.gls, ast: p.all.ast, sh: p.all.sh };
  const facts: [string, string | number][] = [
    [t('Goals', 'ประตู'), s.gls], [t('Assists', 'แอสซิสต์'), s.ast], [t('Matches', 'ลงเล่น'), s.mp],
    [t('Minutes', 'นาที'), s.min.toLocaleString('en-GB')], [t('Shots', 'ยิง'), s.sh ?? '—'],
    ...(pl ? ([['xG', pl.xg.toFixed(2)], ['xA', pl.xa.toFixed(2)]] as [string, string][]) : []),
  ];
  const mates = [...d.players].sort((a, b) => b.all.min - a.all.min).slice(0, 18);
  return (
    <div style={clubVars(club.color)}>
      <section className="dx-manhero">
        <div className="dx-wrap dx-manhero-in">
          <Shirt color={club.color} name={p.name} num={p.num} />
          <div className="dx-manhero-txt">
            <ClubLink slug={d.club} className="dx-clublabel"><Crest slug={d.club} size={30} />{clubName(club, lang)}</ClubLink>
            <h1>{p.name}</h1>
            <p>
              {[p.pos, p.nation, p.age != null ? t(`${p.age} years old`, `อายุ ${p.age} ปี`) : null].filter(Boolean).map((x) => <span key={x}>{x}</span>)}
            </p>
            <Tabs
              label={t('Competitions', 'รายการ')} value={scope} onChange={setScope}
              options={[{ v: 'all', label: t('All competitions', 'ทุกรายการ') }, { v: 'pl', label: t('Premier League', 'พรีเมียร์ลีก'), off: !p.pl }]}
            />
            <dl className="dx-facts">
              {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd><Roll value={v} /></dd></div>)}
            </dl>
            {!pl && p.log.length > p.all.mp && (
              <p>{t('Season totals do not include the latest match yet.', 'ตัวเลขรวมฤดูกาลยังไม่รวมนัดล่าสุด')}</p>
            )}
          </div>
        </div>
      </section>
      <div className="dx-wrap dx-stack">
        <div className="dx-two">
          <ShotMap p={p} d={d} />
          <Profile90 p={p} />
        </div>
        <Log p={p} d={d} />
        <section>
          <h2>{t('Team-mates', 'เพื่อนร่วมทีม')}</h2>
          <ul className="dx-mates">
            {mates.filter((x) => x.key !== p.key).map((x) => (
              <li key={x.key}><PlayerLink club={d.club} k={x.key}><span className="dx-num">{x.num ?? '–'}</span>{x.name}</PlayerLink></li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

/** Attacking half, goal at the top. */
function ShotMap({ p, d }: { p: Player; d: PlayerFile }) {
  const { lang, t } = useT();
  const [pick, setPick] = useState<number | null>(null);
  const goals = p.shots.filter((s) => s.goal).length;
  const xg = p.shots.reduce((a, s) => a + (s.xg ?? 0), 0);
  const sel = pick != null ? p.shots[pick] : null;
  const m = sel ? p.log.find((l) => l.id === sel.id) : null;
  const oppName = m ? (clubOf(d.clubs, m.oppSlug) ? clubName(d.clubs[m.oppSlug!], lang, true) : m.opp) : '';
  return (
    <section>
      <h2>{t('Shot map', 'แผนที่การยิง')}</h2>
      <div className="dx-halfpitch">
        <svg viewBox="0 0 680 525" aria-hidden>
          <g fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M1.5 525V1.5H678.5V525M138.5 0V165H541.5V0M248.5 0V55H431.5V0M267 165A91.5 91.5 0 0 0 413 165M248.5 525A91.5 91.5 0 0 1 431.5 525" />
          </g>
        </svg>
        <div className="dx-shots">
          {p.shots.map((s, i) => (
            <button
              key={i} type="button" className="dx-shot" data-goal={s.goal || undefined} aria-pressed={pick === i}
              style={{ '--x': s.y, '--y': Math.min(100, (100 - s.x) * 2), '--r': Math.sqrt(s.xg ?? 0.02), '--k': Math.min(i, 20) } as CSSProperties}
              onClick={() => setPick(pick === i ? null : i)}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setPick(i)}
              onFocus={() => setPick(i)}
              aria-label={`${s.min}'${s.goal ? t(', goal', ' ประตู') : ''}${s.xg != null ? `, xG ${s.xg.toFixed(2)}` : ''}`}
            />
          ))}
        </div>
        {!p.shots.length && <p className="dx-empty">{p.shotMatches ? t('No shots recorded.', 'ยังไม่มีการยิง') : t('Shot locations are not available.', 'ยังไม่มีข้อมูลตำแหน่งการยิง')}</p>}
      </div>
      <p className="dx-tac-cap" aria-live="polite">
        {sel && m
          ? <><b>{sel.min}&apos; {t('v', 'พบ')} {oppName}</b> {sel.goal ? t('Goal.', 'ประตู') : t('No goal.', 'ไม่เป็นประตู')} {sel.xg != null && `xG ${sel.xg.toFixed(2)}`}</>
          : !p.shots.length
            ? t(`Shot locations cover ${p.shotMatches} of ${p.log.length} matches.`, `มีข้อมูลตำแหน่งยิง ${p.shotMatches} จาก ${p.log.length} นัด`)
            : t(`${goals} goals from ${p.shots.length} shots worth ${xg.toFixed(2)} xG. Shot locations cover ${p.shotMatches} of ${p.log.length} matches.`,
              `${goals} ประตูจากการยิง ${p.shots.length} ครั้ง รวม ${xg.toFixed(2)} xG มีข้อมูลตำแหน่งยิง ${p.shotMatches} จาก ${p.log.length} นัด`)}
      </p>
    </section>
  );
}

function Profile90({ p }: { p: Player }) {
  const { t } = useT();
  const ref = useSeen<HTMLUListElement>();
  const label: Record<string, string> = {
    gls: t('Goals', 'ประตู'), xg: 'xG', sh: t('Shots', 'ยิง'), ast: t('Assists', 'แอสซิสต์'), chances: t('Chances created', 'สร้างโอกาส'),
    passPct: t('Pass accuracy', 'จ่ายบอลแม่นยำ'), prog: t('Progressive carries', 'พาบอลขึ้นหน้า'), tkl: t('Tackles and interceptions', 'แท็กเกิลและตัดบอล'),
    duelPct: t('Ground duels won', 'ชนะดวลภาคพื้น'), savePct: t('Save rate', 'เซฟสำเร็จ'), prevented: t('Goals prevented', 'ประตูที่ป้องกันได้'),
  };
  const group: Record<string, string> = {
    Forward: t('forwards', 'กองหน้า'), Midfielder: t('midfielders', 'กองกลาง'), Defender: t('defenders', 'กองหลัง'), Goalkeeper: t('goalkeepers', 'ผู้รักษาประตู'),
  };
  const g = group[p.group ?? ''] ?? '';
  return (
    <section>
      <h2>{t('League comparison', 'เทียบกับคนอื่น')}</h2>
      {p.pct.length ? (
        <>
          <p className="dx-lede">{t(`Percentile among ${p.pool} Premier League ${g} with 450+ minutes.${p.group === 'Goalkeeper' ? '' : ' Counts are per 90 minutes.'}`, `เปอร์เซ็นไทล์เทียบ${g}ในพรีเมียร์ลีก ${p.pool} คนที่เล่น 450 นาทีขึ้นไป${p.group === 'Goalkeeper' ? '' : ' ค่าคิดต่อ 90 นาที'}`)}</p>
          <ul className="dx-pct" ref={ref}>
            {p.pct.map((m, i) => (
              <li key={m.key} style={{ '--v': m.p / 100, '--k': i } as CSSProperties}>
                <span>{label[m.key] ?? m.key}</span>
                <small>{m.v.toFixed(2)}{m.pct ? '%' : ''}</small>
                <span className="dx-pct-bar" aria-hidden><i /></span>
                <b>{m.p}</b>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Notice
          title={t('Not enough league minutes to compare', 'นาทีลงเล่นในลีกยังไม่พอสำหรับเปรียบเทียบ')}
          body={t('Comparison starts at 450 Premier League minutes with Opta data.', 'เริ่มเปรียบเทียบเมื่อเล่นพรีเมียร์ลีกครบ 450 นาทีและมีข้อมูล Opta')}
        />
      )}
    </section>
  );
}

function Log({ p, d }: { p: Player; d: PlayerFile }) {
  const { lang, t } = useT();
  const ref = useSeen<HTMLOListElement>();
  if (!p.log.length) return null;
  return (
    <section>
      <h2>{t('Match by match', 'ผลงานรายนัด')}</h2>
      <p className="dx-lede">{t('Bar height is minutes played; balls are goals. Choose a bar to open the match.', 'ความสูงแท่งคือนาทีที่เล่น ลูกบอลคือประตู กดที่แท่งเพื่อดูนัดนั้น')}</p>
      <ol className="dx-log" ref={ref}>
        {p.log.map((l, i) => {
          const opp = clubOf(d.clubs, l.oppSlug) ? clubName(d.clubs[l.oppSlug!], lang, true) : l.opp;
          return (
            <li key={l.id} style={{ '--v': Math.min(1, l.min / 90), '--k': i } as CSSProperties}>
              <MatchLink
                id={l.id}
                aria-label={t(
                  `${fmtDate(l.date, lang)}, ${l.gf}–${l.ga} v ${opp}: ${l.min} minutes, ${l.g} goals, ${l.a} assists`,
                  `${fmtDate(l.date, lang)} ${l.gf}–${l.ga} พบ ${opp}: ${l.min} นาที ${l.g} ประตู ${l.a} แอสซิสต์`)}
              >
                <span className="dx-log-g" aria-hidden>{Array.from({ length: l.g }, (_, k) => <i key={k} />)}</span>
                <span className="dx-log-b" aria-hidden><i /><em>{l.min}</em></span>
                <Crest slug={l.oppSlug} size={22} />
                <small aria-hidden>{l.gf}–{l.ga}</small>
              </MatchLink>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
