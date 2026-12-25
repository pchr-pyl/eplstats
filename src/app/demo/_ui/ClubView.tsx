'use client';
/// <reference types="react/canary" />

import { ViewTransition, useMemo, useState, type CSSProperties } from 'react';
import { fmtDate, kickoff, useFlip, useSeen, useT } from '../_lib/client';
import { clubName, clubVars } from '../_lib/theme';
import type { ClubData, ClubMatch } from '../_lib/types';
import { Crest, MatchLink, PlayerLink, ResultMark, Roll, Tabs, Words, clubOf } from './bits';

const TH_COMP: Record<string, string> = {
  'Premier League': 'พรีเมียร์ลีก', 'Champions League': 'แชมเปียนส์ลีก', 'Europa League': 'ยูโรปาลีก',
  'Conference League': 'คอนเฟอเรนซ์ลีก', 'FA Cup': 'เอฟเอ คัพ', 'EFL Cup': 'อีเอฟแอล คัพ',
  'Community Shield': 'คอมมิวนิตี้ ชิลด์', 'UEFA Super Cup': 'ยูฟ่า ซูเปอร์คัพ',
};
export const compName = (c: string, lang: string) => (lang === 'th' ? TH_COMP[c] ?? c : c);

function ordinal(n: number, lang: string) {
  if (lang === 'th') return '';
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return s[(v - 20) % 10] ?? s[v] ?? s[0];
}

export function ClubView({ data }: { data: ClubData }) {
  const { lang, t } = useT();
  const club = data.clubs[data.slug];
  const { row } = data;
  const gd = row.gf - row.ga;
  const next = data.matches.find((m) => !m.res);
  const nk = next ? kickoff(next.date, next.time) : null;

  return (
    <div style={clubVars(club.color)}>
      <section className="dx-clubhero">
        <ViewTransition name={`crest-${data.slug}`} share="dx-morph" default="none">
          <span className="dx-clubhero-crest"><Crest slug={data.slug} size={420} /></span>
        </ViewTransition>
        <div className="dx-wrap dx-clubhero-in">
          <h1><Words text={clubName(club, lang)} /></h1>
          <p className="dx-clubhero-rank">
            {lang === 'th' && <small>อันดับ</small>}
            <Roll value={data.rank} /><sup>{ordinal(data.rank, lang)}</sup>
          </p>
          <dl className="dx-facts">
            <div><dt>{t('Points', 'คะแนน')}</dt><dd>{row.pts}</dd></div>
            <div><dt>{t('Won, drawn, lost', 'ชนะ เสมอ แพ้')}</dt><dd>{row.w}–{row.d}–{row.l}</dd></div>
            <div><dt>{t('Goals', 'ประตูได้เสีย')}</dt><dd>{row.gf}:{row.ga}</dd></div>
            <div><dt>{t('Goal difference', 'ผลต่าง')}</dt><dd>{gd > 0 ? `+${gd}` : gd}</dd></div>
          </dl>
          {next && nk && (
            <p className="dx-nextup">
              <span>{t('Next', 'นัดต่อไป')}</span>
              <Crest slug={next.oppSlug} size={26} />
              <b>{clubOf(data.clubs, next.oppSlug) ? clubName(data.clubs[next.oppSlug!], lang, true) : next.opp}</b>
              <span>{next.venue === 'Home' ? t('at home', 'เหย้า') : next.venue === 'Away' ? t('away', 'เยือน') : t('neutral ground', 'สนามกลาง')}</span>
              <span>{fmtDate(nk.date, lang, { weekday: 'short', day: 'numeric', month: 'short' })}{nk.time ? ` ${nk.time}` : ''}</span>
            </p>
          )}
        </div>
      </section>

      <div className="dx-wrap dx-stack">
        <Run data={data} />
        <div className="dx-two">
          <Matches data={data} />
          <Squad data={data} />
        </div>
        <Strips data={data} />
      </div>
    </div>
  );
}

/** League position after every matchweek; each point is that week's game. */
function Run({ data }: { data: ClubData }) {
  const { lang, t } = useT();
  const ref = useSeen<HTMLDivElement>();
  const byWeek = useMemo(() => {
    const m = new Map<number, ClubMatch>();
    for (const x of data.matches) {
      const w = /Matchweek (\d+)/.exec(x.round ?? '');
      if (w && x.comp === 'Premier League') m.set(+w[1], x);
    }
    return m;
  }, [data.matches]);
  const n = data.run.length;
  const X = (i: number) => (n < 2 ? 50 : (i / (n - 1)) * 100);
  const Y = (rank: number) => ((rank - 1) / 19) * 100;
  const best = Math.min(...data.run.map((r) => r.rank));
  const worst = Math.max(...data.run.map((r) => r.rank));
  return (
    <section>
      <h2>{t('Season so far', 'เส้นทางฤดูกาลนี้')}</h2>
      <p className="dx-lede">
        {best === worst
          ? t(`${best}${ordinal(best, 'en')} after every matchweek.`, `อยู่อันดับ ${best} ทุกนัด`)
          : t(`As high as ${best}${ordinal(best, 'en')}, as low as ${worst}${ordinal(worst, 'en')}. Choose a point to open that match.`, `สูงสุดอันดับ ${best} ต่ำสุดอันดับ ${worst} กดที่จุดเพื่อดูนัดนั้น`)}
      </p>
      <div className="dx-run" ref={ref}>
        <div className="dx-run-y" aria-hidden>
          {[1, 4, 10, 17, 20].map((r) => <span key={r} style={{ top: `${Y(r)}%` }}>{r}</span>)}
        </div>
        <div className="dx-run-plot">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            {[4, 17].map((r) => <line key={r} x1="0" x2="100" y1={Y(r + 0.5)} y2={Y(r + 0.5)} className="dx-run-cut" />)}
            <polyline pathLength={1} className="dx-run-line" points={data.run.map((r, i) => `${X(i)},${Y(r.rank)}`).join(' ')} />
          </svg>
          {data.run.map((r, i) => {
            const m = byWeek.get(r.wk);
            const pos = { left: `${X(i)}%`, top: `${Y(r.rank)}%`, '--k': i } as CSSProperties;
            const opp = m ? (clubOf(data.clubs, m.oppSlug) ? clubName(data.clubs[m.oppSlug!], lang, true) : m.opp) : '';
            const text = m?.res
              ? t(`Matchweek ${r.wk}: ${m.gf}–${m.ga} v ${opp}, ${r.rank}${ordinal(r.rank, 'en')}`, `นัดที่ ${r.wk}: ${m.gf}–${m.ga} พบ ${opp} อันดับ ${r.rank}`)
              : t(`Matchweek ${r.wk}: ${r.rank}${ordinal(r.rank, 'en')}`, `นัดที่ ${r.wk}: อันดับ ${r.rank}`);
            const cls = `dx-dot dx-dot-${m?.res ?? 'none'}`;
            const edge = i < n * 0.2 ? 'l' : i > n * 0.8 ? 'r' : 'c';
            const inner = <><span className="dx-dot-k" aria-hidden /><span className="dx-tip" data-edge={edge}>{text}</span></>;
            return m?.id && m.hasPage
              ? <MatchLink key={r.wk} id={m.id} className={cls} style={pos}>{inner}</MatchLink>
              : <span key={r.wk} className={cls} style={pos}>{inner}</span>;
          })}
        </div>
      </div>
      <ul className="dx-legend dx-legend-res">
        <li><i className="dx-dot-W" />{t('Won', 'ชนะ')}</li>
        <li><i className="dx-dot-D" />{t('Drew', 'เสมอ')}</li>
        <li><i className="dx-dot-L" />{t('Lost', 'แพ้')}</li>
      </ul>
    </section>
  );
}

function Matches({ data }: { data: ClubData }) {
  const { lang, t } = useT();
  const [comp, setComp] = useState('all');
  const [more, setMore] = useState(false);
  const played = useMemo(() => data.matches.filter((m) => m.res).reverse(), [data.matches]);
  const has = (f: (c: string) => boolean) => played.some((m) => f(m.comp));
  const group = (c: string) => (c === 'Premier League' ? 'pl' : /Champions|Europa|Conference|UEFA/.test(c) ? 'eu' : 'cup');
  const list = played.filter((m) => comp === 'all' || group(m.comp) === comp);
  const shown = more ? list : list.slice(0, 12);
  const ref = useFlip<HTMLUListElement>(`${comp}${more}`);
  return (
    <section>
      <div className="dx-sechead">
        <h2>{t('Results', 'ผลการแข่งขัน')}</h2>
        <Tabs
          label={t('Competition', 'รายการ')} value={comp} onChange={(v) => { setComp(v); setMore(false); }}
          options={[
            { v: 'all', label: t('All', 'ทั้งหมด') },
            { v: 'pl', label: t('League', 'ลีก') },
            { v: 'cup', label: t('Cups', 'บอลถ้วย'), off: !has((c) => group(c) === 'cup') },
            { v: 'eu', label: t('Europe', 'ยุโรป'), off: !has((c) => group(c) === 'eu') },
          ]}
        />
      </div>
      <ul className="dx-list" ref={ref}>
        {shown.map((m) => {
          const opp = clubOf(data.clubs, m.oppSlug);
          const inner = (
            <>
              <ResultMark r={m.res!} />
              <Crest slug={m.oppSlug} size={30} />
              <span className="dx-list-main">
                <b className="dx-trunc">{opp ? clubName(opp, lang, true) : m.opp}</b>
                <small>{compName(m.comp, lang)}, {m.venue === 'Home' ? t('home', 'เหย้า') : m.venue === 'Away' ? t('away', 'เยือน') : t('neutral', 'สนามกลาง')}</small>
              </span>
              <time dateTime={m.date}>{fmtDate(m.date, lang)}</time>
              <span className="dx-list-score">{m.gf}–{m.ga}{m.pens && <small>{t('pens', 'จุดโทษ')} {m.pens[0]}–{m.pens[1]}</small>}</span>
            </>
          );
          const key = `${m.date}-${m.opp}`;
          return (
            <li key={key} data-flip={key} className="dx-enter">
              {m.id && m.hasPage ? <MatchLink id={m.id} className="dx-list-a">{inner}</MatchLink> : <span className="dx-list-a">{inner}</span>}
            </li>
          );
        })}
      </ul>
      {list.length > 12 && (
        <button type="button" className="dx-btn" aria-expanded={more} onClick={() => setMore(!more)}>
          {more ? t('Show the last 12', 'แสดง 12 นัดหลัง') : t(`Show all ${list.length}`, `แสดงทั้งหมด ${list.length} นัด`)}
        </button>
      )}
    </section>
  );
}

type SquadSort = 'min' | 'gls' | 'ast';
function Squad({ data }: { data: ClubData }) {
  const { t } = useT();
  const [sort, setSort] = useState<SquadSort>('min');
  const list = useMemo(() => [...data.players].sort((a, b) => b[sort] - a[sort] || b.min - a.min).slice(0, 12), [data.players, sort]);
  const ref = useFlip<HTMLUListElement>(list);
  const max = Math.max(1, list[0]?.[sort] ?? 1);
  return (
    <section>
      <div className="dx-sechead">
        <h2>{t('Players', 'นักเตะ')}</h2>
        <Tabs
          label={t('Sort players by', 'เรียงนักเตะตาม')} value={sort} onChange={setSort}
          options={[{ v: 'min', label: t('Minutes', 'นาที') }, { v: 'gls', label: t('Goals', 'ประตู') }, { v: 'ast', label: t('Assists', 'แอสซิสต์') }]}
        />
      </div>
      <ul className="dx-list dx-squad" ref={ref}>
        {list.map((p) => (
          <li key={p.key} data-flip={p.key} style={{ '--v': p[sort] / max } as CSSProperties}>
            <PlayerLink club={data.slug} k={p.key} className="dx-list-a">
              <span className="dx-num">{p.num ?? '–'}</span>
              <span className="dx-list-main"><b className="dx-trunc">{p.name}</b><small>{p.pos}</small></span>
              <span className="dx-list-score">{p[sort].toLocaleString('en-GB')}</span>
              <i className="dx-squad-bar" aria-hidden />
            </PlayerLink>
          </li>
        ))}
      </ul>
      <p className="dx-note">{t('All competitions this season.', 'รวมทุกรายการในฤดูกาลนี้')}</p>
    </section>
  );
}

function Strips({ data }: { data: ClubData }) {
  const { lang, t } = useT();
  const ref = useSeen<HTMLUListElement>();
  if (!data.metrics.length) return null;
  const label: Record<string, string> = {
    goals: t('Goals', 'ประตูที่ยิง'), xg: 'xG', shots: t('Shots', 'ยิงทั้งหมด'),
    box: t('Touches in the box', 'สัมผัสบอลในกรอบเขตโทษ'), poss: t('Possession', 'ครองบอล'),
    ga: t('Goals conceded', 'ประตูที่เสีย'), xga: t('xG conceded', 'xG ที่เสีย'), shotsA: t('Shots conceded', 'โดนยิง'),
  };
  return (
    <section>
      <h2>{t('Against the rest of the league', 'เทียบกับทั้งลีก')}</h2>
      <p className="dx-lede">{t('Per match. Each mark is a club; further right is better.', 'ค่าเฉลี่ยต่อนัด แต่ละขีดคือหนึ่งสโมสร ยิ่งไปทางขวายิ่งดี')}</p>
      <ul className="dx-strips" ref={ref}>
        {data.metrics.map((m) => {
          const vs = Object.values(m.vals);
          const lo = Math.min(...vs), hi = Math.max(...vs);
          const at = (v: number) => { const x = hi === lo ? 0.5 : (v - lo) / (hi - lo); return m.low ? 1 - x : x; };
          const mine = m.vals[data.slug];
          if (mine == null) return null;
          const rank = vs.filter((v) => (m.low ? v < mine : v > mine)).length + 1;
          return (
            <li key={m.key}>
              <span className="dx-strip-l">{label[m.key] ?? m.key}</span>
              <span className="dx-strip-t" aria-hidden>
                {Object.entries(m.vals).filter(([s]) => s !== data.slug).map(([s, v]) => <i key={s} style={{ left: `${at(v) * 100}%` }} />)}
                <i className="dx-strip-me" style={{ '--x': at(mine) } as CSSProperties}><Crest slug={data.slug} size={26} /></i>
              </span>
              <b>{mine.toFixed(2)}{m.pct ? '%' : ''}</b>
              <small>{t(`${rank}${ordinal(rank, 'en')} of ${vs.length}`, `ที่ ${rank} จาก ${vs.length}`)}</small>
            </li>
          );
        })}
      </ul>
      {data.metricsUpdated && <p className="dx-note">{t('Premier League only. Opta, updated', 'เฉพาะพรีเมียร์ลีก ข้อมูล Opta อัปเดต')} {fmtDate(data.metricsUpdated, lang)}</p>}
    </section>
  );
}
