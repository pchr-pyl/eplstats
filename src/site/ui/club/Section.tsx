'use client';
/// <reference types="react/canary" />

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ViewTransition, createContext, useContext, useEffect, useMemo, useRef, type ComponentType, type ReactNode } from 'react';
import { fmtDate, kickoff, loadLeague, useFile, useT } from '../../lib/client';
import { toRow } from '../../lib/league';
import { CLUB_VIEWS, clubPath, viewAt, type ClubView } from '../../lib/routes';
import { seasonName, useSeason } from '../../lib/season';
import { clubName, clubVars } from '../../lib/theme';
import type { ClubData, Row, Zone } from '../../lib/types';
import { Crest, Roll, Words } from '../bits';
import { NotThen, ordinal, useClubNav } from './shared';

/** `data` is the ready-made file of the season in progress; `there` says the club played in the chosen season. */
export interface ViewProps { slug: string; data: ClubData | null; there: boolean }
const Ctx = createContext<ViewProps | null>(null);

/** Around every club page: the hero and the section bar stay while the section changes. */
export function ClubFrame({ slug, data, children }: { slug: string; data: ClubData | null; children: ReactNode }) {
  const { lang, t } = useT();
  const { season, latest, map, clubs } = useSeason();
  const at = viewAt(usePathname() ?? '');
  const view = CLUB_VIEWS.find((v) => v.k === at)!;
  const club = map[slug];
  const there = clubs.find((c) => c.slug === slug)?.seasons.includes(season) ?? false;
  const now = season === latest ? data : null;
  const go = useClubNav(slug);
  const box = useRef<HTMLDivElement>(null);
  const props = useMemo(() => ({ slug, data: now, there }), [slug, now, there]);
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>('[aria-current]');
    if (box.current && el) box.current.scrollLeft = el.offsetLeft - box.current.clientWidth / 2 + el.clientWidth / 2;
  }, [view]);
  return (
    <div style={clubVars(club.color)}>
      <Hero slug={slug} data={now} there={there} small={view.k !== 'season'} />
      <nav className="dx-subnav" aria-label={t(`${club.name} sections`, `หัวข้อของ ${club.th}`)}>
        <div ref={box}>
          {CLUB_VIEWS.map((v) => (
            <Link
              key={v.k} href={clubPath(slug, v.k)} aria-current={v.k === view.k ? 'page' : undefined}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
                e.preventDefault();
                const bar = e.currentTarget.closest('.dx-subnav'), top = bar?.previousElementSibling as HTMLElement | null;
                if (bar && top && bar.getBoundingClientRect().top <= 50) window.scrollTo({ top: top.offsetTop + top.offsetHeight - 48 });
                go(v.k, false);
              }}
            >
              {t(v.en, v.th)}
            </Link>
          ))}
        </div>
      </nav>
      <Ctx.Provider value={props}>{children}</Ctx.Provider>
      <p className="dx-sr" role="status">{`${clubName(club, lang)}, ${t(view.en, view.th)}, ${seasonName(season)}`}</p>
    </div>
  );
}

/** Turns a section body into a page part that reads the club from the frame. */
export function section(k: ClubView, Body: ComponentType<ViewProps>) {
  const bound = CLUB_VIEWS.find((v) => v.k === k)?.bound;
  return function Section() {
    const p = useContext(Ctx);
    const { season } = useSeason();
    if (!p) return null;
    return (
      <div key={bound ? season : k} className="dx-viewin">
        {bound && !p.there ? <NotThen slug={p.slug} /> : <Body {...p} />}
      </div>
    );
  };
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
