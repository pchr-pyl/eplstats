'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import { fmtDate, kickoff, useT } from '../_lib/client';
import { clubName, matchColors } from '../_lib/theme';
import type { HomeData, LeaderKey, RoundMatch } from '../_lib/types';
import { ClubLabel, ClubLink, Crest, MatchLink, PlayerLink, Shirt, Tabs, Roll, clubOf } from './bits';
import { clubVars } from '../_lib/theme';
import { Scoreboard } from './Scoreboard';
import { Standings } from './Standings';
import { useSeen } from '../_lib/client';

const matchKey = (m: RoundMatch) => m.id ?? `${m.home}-${m.away}`;

/** The round's highest-scoring game; ties go to the one with the best-placed club. */
function pickFeatured(d: HomeData): number {
  const rank = (s: string) => d.views.all.findIndex((r) => r.s === s);
  let best = 0;
  d.last.forEach((m, i) => {
    const b = d.last[best];
    const diff = (m.hs ?? 0) + (m.as ?? 0) - ((b.hs ?? 0) + (b.as ?? 0));
    if (diff > 0 || (diff === 0 && Math.min(rank(m.home), rank(m.away)) < Math.min(rank(b.home), rank(b.away)))) best = i;
  });
  return best;
}

export function Home({ data }: { data: HomeData }) {
  const { lang, t } = useT();
  const [sel, setSel] = useState(() => pickFeatured(data));
  const m = data.last[sel];

  return (
    <>
      <h1 className="dx-sr">{t(`Premier League ${data.season}`, `พรีเมียร์ลีก ${data.season}`)}</h1>
      {m && (
        <div id="results" className="dx-results">
          <Scoreboard
            id={matchKey(m)} clubs={data.clubs} date={m.date} time={m.time} goals={m.goals}
            home={{ slug: m.home, name: m.home, score: m.hs }}
            away={{ slug: m.away, name: m.away, score: m.as }}
            line={[t(`Matchweek ${data.week}`, `นัดที่ ${data.week}`), ...(m.venue ? [m.venue] : [])]}
            action={m.id && m.hasPage ? <MatchLink id={m.id} className="dx-btn dx-btn-solid">{t('Open match', 'ดูรายละเอียดนัดนี้')}</MatchLink> : null}
          />
          <div className="dx-rail" role="group" aria-label={t(`Matchweek ${data.week} results`, `ผลการแข่งขันนัดที่ ${data.week}`)}>
            {data.last.map((x, i) => {
              const c = matchColors(x.home, x.away, data.clubs);
              return (
                <button
                  key={matchKey(x)} type="button" aria-pressed={i === sel} className="dx-tile"
                  onClick={(e) => {
                    setSel(i);
                    e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
                  }}
                  aria-label={`${clubName(data.clubs[x.home], lang)} ${x.hs}–${x.as} ${clubName(data.clubs[x.away], lang)}`}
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
        </div>
      )}

      <div className="dx-wrap dx-main">
        <Standings data={data} />
        <Leaders data={data} />
      </div>
      {data.next && data.next.matches.length > 0 && <NextRound data={data} />}
    </>
  );
}

function Leaders({ data }: { data: HomeData }) {
  const { lang, t } = useT();
  const [tab, setTab] = useState<LeaderKey>('goals');
  const ref = useSeen<HTMLOListElement>();
  const list = data.leaders[tab];
  const label: Record<LeaderKey, string> = {
    goals: t('Goals', 'ประตู'),
    assists: t('Assists', 'แอสซิสต์'),
    xg: 'xG',
    chances: t('Chances', 'สร้างโอกาส'),
  };
  const top = list[0];
  if (!top) return null;
  const f = (v: number) => (tab === 'xg' ? v.toFixed(2) : String(v));
  return (
    <section id="leaders" className="dx-leaders">
      <h2>{t('League leaders', 'ดาวเด่นของลีก')}</h2>
      <Tabs label={t('Leaderboard', 'หมวดผู้นำ')} value={tab} onChange={setTab} options={(Object.keys(label) as LeaderKey[]).map((v) => ({ v, label: label[v] }))} />
      <PlayerLink club={top.club} k={top.key} className="dx-topman" style={clubVars(data.clubs[top.club].color)}>
        <Shirt key={top.key} color={data.clubs[top.club].color} name={top.name} num={top.num} />
        <span className="dx-topman-txt">
          <Roll className="dx-topman-v" value={f(top.v)} />
          <span className="dx-topman-n">{top.name}</span>
          <span>{clubName(data.clubs[top.club], lang, true)}</span>
        </span>
      </PlayerLink>
      <ol className="dx-rank" key={tab} ref={ref} start={2}>
        {list.slice(1).map((p, i) => (
          <li key={`${p.club}-${p.key}`} style={{ ...clubVars(data.clubs[p.club].color), '--k': i, '--v': p.v / top.v } as CSSProperties}>
            <PlayerLink club={p.club} k={p.key} className="dx-rank-a">
              <Crest slug={p.club} size={22} />
              <span className="dx-trunc">{p.name}</span>
              <b>{f(p.v)}</b>
              <i className="dx-rank-bar" aria-hidden />
            </PlayerLink>
          </li>
        ))}
      </ol>
      {data.leadersUpdated && (
        <p className="dx-note">{t('Premier League only. Opta, updated', 'เฉพาะพรีเมียร์ลีก ข้อมูล Opta อัปเดต')} {fmtDate(data.leadersUpdated, lang)}</p>
      )}
    </section>
  );
}

function NextRound({ data }: { data: HomeData }) {
  const { lang, t } = useT();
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
    <section className="dx-next">
      <div className="dx-wrap">
        <h2>{t(`Up next, matchweek ${next.wk}`, `โปรแกรมนัดที่ ${next.wk}`)}</h2>
        <div className="dx-days">
          {days.map(([d, ms]) => (
            <div key={d}>
              <h3>{fmtDate(d, lang, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
              <ul>
                {ms.map(({ m, time }) => (
                  <li key={`${m.home}-${m.away}`} className="dx-fix">
                    <ClubLink slug={m.home}><ClubLabel club={clubOf(data.clubs, m.home)} /></ClubLink>
                    <b>{time ?? t('TBC', 'รอยืนยัน')}</b>
                    <ClubLink slug={m.away}><ClubLabel club={clubOf(data.clubs, m.away)} /></ClubLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
