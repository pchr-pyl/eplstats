'use client';
/// <reference types="react/canary" />

import { ViewTransition, type ReactNode } from 'react';
import { LINEUP } from './views';
import { fmtDate, kickoff, loadLeague, useFile, useQuery, useT } from '../../_lib/client';
import { toRow } from '../../_lib/league';
import { seasonName, useSeason } from '../../_lib/season';
import { clubName, clubVars } from '../../_lib/theme';
import type { ClubData, Row, Zone } from '../../_lib/types';
import { Crest, Roll, Words } from '../bits';
import { ordinal } from './shared';
import { NotThen } from './shared';

/** One club: the hero, the section bar, and the chosen section. */
export function Club({ slug, data }: { slug: string; data: ClubData | null }) {
  const { lang, t } = useT();
  const { season, latest, map, clubs } = useSeason();
  const [raw, setView] = useQuery('view', 'season');
  const view = LINEUP.find((v) => v.k === raw) ?? LINEUP[0];
  const club = map[slug];
  const there = clubs.find((c) => c.slug === slug)?.seasons.includes(season) ?? false;
  const now = season === latest ? data : null;
  const Body = view.body;
  return (
    <div style={clubVars(club.color)}>
      <Hero slug={slug} data={now} there={there} small={view.k !== 'season'} />
      <nav className="dx-subnav" aria-label={t(`${club.name} sections`, `หัวข้อของ ${club.th}`)}>
        <div>
          {LINEUP.map((v) => (
            <a
              key={v.k} href={v.k === 'season' ? '?' : `?view=${v.k}`} aria-current={v.k === view.k ? 'true' : undefined}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
                e.preventDefault();
                setView(v.k, true);
                const bar = e.currentTarget.closest('.dx-subnav');
                if (bar && bar.getBoundingClientRect().top <= 50) window.scrollTo({ top: (bar.previousElementSibling as HTMLElement).offsetTop + (bar.previousElementSibling as HTMLElement).offsetHeight - 48 });
              }}
            >
              {t(v.en, v.th)}
            </a>
          ))}
        </div>
      </nav>
      <div key={`${view.k}${view.bound ? season : ''}`} className="dx-viewin">
        {view.bound && !there ? <NotThen slug={slug} /> : <Body slug={slug} data={now} there={there} />}
      </div>
      <p className="dx-sr" role="status">{`${clubName(club, lang)}, ${t(view.en, view.th)}, ${seasonName(season)}`}</p>
    </div>
  );
}

function Hero({ slug, data, there, small }: { slug: string; data: ClubData | null; there: boolean; small: boolean }) {
  const { lang, t } = useT();
  const { season, map, clubs } = useSeason();
  const club = map[slug];
  const [file] = useFile(there && !data ? season : null, loadLeague);
  let row: Row | null = data?.row ?? null, rank = data?.rank ?? 0, zone: Zone = data?.zone ?? null;
  if (!row && file.state === 'ok') {
    const i = file.data.views.all.findIndex((r) => r.slug === slug);
    if (i >= 0) { row = toRow(file.data.views.all[i]); rank = i + 1; zone = file.data.zones[slug] ?? null; }
  }
  const all = clubs.find((c) => c.slug === slug)?.seasons ?? [];
  const next = data?.matches.find((m) => !m.res);
  const nk = next ? kickoff(next.date, next.time) : null;
  const fact = (l: string, v: ReactNode) => <div><dt>{l}</dt><dd>{v}</dd></div>;
  const gd = row ? row.gf - row.ga : 0;
  return (
    <section className="dx-clubhero" data-small={small || undefined}>
      <ViewTransition name={`crest-${slug}`} share="dx-morph" default="none">
        <span className="dx-clubhero-crest"><Crest slug={slug} size={420} /></span>
      </ViewTransition>
      <div className="dx-wrap dx-clubhero-in">
        <h1><Words text={clubName(club, lang)} /></h1>
        {there ? (
          <>
            <p className="dx-clubhero-rank">
              {lang === 'th' && <small>อันดับ</small>}
              {row ? <><Roll value={rank} /><sup>{ordinal(rank, lang)}</sup></> : <span>–</span>}
              <small className="dx-clubhero-s">{seasonName(season)}{zone === 'rel' && file.state === 'ok' ? t(', relegated', ' ตกชั้น') : ''}</small>
            </p>
            {!small && (
              <dl className="dx-facts">
                {fact(t('Points', 'คะแนน'), row ? row.pts : '–')}
                {fact(t('Won, drawn, lost', 'ชนะ เสมอ แพ้'), row ? `${row.w}–${row.d}–${row.l}` : '–')}
                {fact(t('Goals', 'ประตูได้เสีย'), row ? `${row.gf}:${row.ga}` : '–')}
                {fact(t('Goal difference', 'ผลต่าง'), row ? (gd > 0 ? `+${gd}` : gd) : '–')}
              </dl>
            )}
            {!small && next && nk && (
              <p className="dx-nextup">
                <span>{t('Next', 'นัดต่อไป')}</span>
                <Crest slug={next.oppSlug} name={next.opp} size={26} />
                <b>{next.oppSlug && map[next.oppSlug] ? clubName(map[next.oppSlug], lang, true) : next.opp}</b>
                <span>{next.venue === 'Home' ? t('at home', 'เหย้า') : next.venue === 'Away' ? t('away', 'เยือน') : t('neutral ground', 'สนามกลาง')}</span>
                <span>{fmtDate(nk.date, lang, { weekday: 'short', day: 'numeric', month: 'short' })}{nk.time ? ` ${nk.time}` : ''}</span>
              </p>
            )}
          </>
        ) : (
          <p className="dx-clubhero-out">{t(`${all.length} Premier League seasons, last in ${seasonName(all[all.length - 1])}`, `เล่นพรีเมียร์ลีก ${all.length} ฤดูกาล ครั้งล่าสุด ${seasonName(all[all.length - 1])}`)}</p>
        )}
      </div>
    </section>
  );
}
