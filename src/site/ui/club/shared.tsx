'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { compInGroup } from '@/lib/stats';
import type { CompGroup, MatchRow } from '@/lib/types';
import { fmtDate, loadClub, loadGames, useFile, useT } from '../../lib/client';
import { hasDetail } from '../../lib/league';
import { clubPath, type ClubView } from '../../lib/routes';
import { seasonName, useSeason } from '../../lib/season';
import { clubName } from '../../lib/theme';
import type { ClubFile, Game } from '../../lib/types';
import { ClubLabel, Crest, MatchLink, Notice, Tabs } from '../bits';
import { SearchBox, Skeleton } from '../kit';

export function ordinal(n: number, lang: string) {
  if (lang === 'th') return '';
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return s[(v - 20) % 10] ?? s[v] ?? s[0];
}
/** Opens another section of the club; the season, competition and totals choice go along. */
export function useClubNav(slug: string) {
  const router = useRouter();
  return useCallback((view: ClubView, scroll = true) => {
    const from = new URLSearchParams(window.location.search), keep = new URLSearchParams();
    for (const k of ['season', 'comp', 'per']) if (from.get(k)) keep.set(k, from.get(k)!);
    const q = keep.toString();
    router.push(`${clubPath(slug, view)}${q ? `?${q}` : ''}`, { scroll });
  }, [router, slug]);
}
export const AWAY = 'var(--ink-2)';

const TH_COMP: Record<string, string> = {
  'Premier League': 'พรีเมียร์ลีก', 'Champions League': 'แชมเปียนส์ลีก', 'Europa League': 'ยูโรปาลีก',
  'Conference League': 'คอนเฟอเรนซ์ลีก', 'FA Cup': 'เอฟเอ คัพ', 'EFL Cup': 'อีเอฟแอล คัพ',
  'Community Shield': 'คอมมิวนิตี้ ชิลด์', 'UEFA Super Cup': 'ยูฟ่า ซูเปอร์คัพ', 'All Competitions': 'ทุกรายการ', Europe: 'ยุโรป',
};
export const compName = (c: string, lang: string) => (lang === 'th' ? TH_COMP[c] ?? c : c);
export const groupName = (g: CompGroup, t: (en: string, th: string) => string) =>
  ({ all: t('All competitions', 'ทุกรายการ'), 'premier-league': t('Premier League', 'พรีเมียร์ลีก'), 'fa-cup': t('FA Cup', 'เอฟเอ คัพ'), 'efl-cup': t('EFL Cup', 'ลีกคัพ'), europe: t('Europe', 'ยุโรป') })[g];

/** Waits for a file and hands it on; shows loading and failure the same way everywhere. */
export function With<T>({ k, get, children, h }: { k: string; get: (key: string) => Promise<T>; children: (d: T) => ReactNode; h?: number }) {
  const { t } = useT();
  const [f, retry] = useFile(k, get);
  if (f.state === 'loading') return <Skeleton h={h} />;
  if (f.state === 'error')
    return <Notice title={t('This data could not be loaded', 'โหลดข้อมูลส่วนนี้ไม่ได้')} body={t('Check your connection and try again.', 'ตรวจสอบการเชื่อมต่อแล้วลองใหม่')} action={<button type="button" className="dx-btn dx-btn-solid" onClick={retry}>{t('Try again', 'ลองใหม่')}</button>} />;
  return <>{children(f.data)}</>;
}
export const WithGames = ({ slug, children }: { slug: string; children: (g: Game[]) => ReactNode }) => <With k={slug} get={loadGames}>{children}</With>;
export const WithClub = ({ slug, children }: { slug: string; children: (c: ClubFile) => ReactNode }) => <With k={slug} get={loadClub}>{children}</With>;

export const isPlayed = (m: Game) => (m.result === 'W' || m.result === 'D' || m.result === 'L') && m.gf != null && m.ga != null;
export const inSeason = (g: Game[], season: string, group: CompGroup) =>
  g.filter((m) => m.season === season && compInGroup(m.competition, group)).sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''));
export const rows = (g: Game[]) => g as unknown as MatchRow[];

export interface Tally {
  mp: number; w: number; d: number; l: number; pts: number; gf: number; ga: number; cs: number; fts: number;
  xg: number | null; xga: number | null; xgN: number; xgProvider: string | null; xgGf: number; xgGa: number; poss: number | null; possN: number;
}
export function tally(list: Game[]): Tally {
  const g = list.filter(isPlayed);
  const c = (r: string) => g.filter((m) => m.result === r).length;
  const sum = (l: Game[], f: (m: Game) => number | null) => l.reduce((a, m) => a + (f(m) ?? 0), 0);
  const xRows = g.filter((m) => m.xg != null && m.xga != null);
  const xgProvider = xRows.some((m) => (m.xgSource ?? 'Understat') === 'Understat')
    ? 'Understat' : xRows.some((m) => m.xgSource === 'FotMob') ? 'FotMob' : null;
  const x = xRows.filter((m) => (m.xgSource ?? 'Understat') === xgProvider);
  const p = g.filter((m) => m.possession != null);
  const w = c('W'), d = c('D');
  return {
    mp: g.length, w, d, l: c('L'), pts: w * 3 + d, gf: sum(g, (m) => m.gf), ga: sum(g, (m) => m.ga),
    cs: g.filter((m) => m.ga === 0).length, fts: g.filter((m) => m.gf === 0).length,
    xg: x.length ? sum(x, (m) => m.xg) : null, xga: x.length ? sum(x, (m) => m.xga) : null, xgN: x.length,
    xgProvider: x.length ? xgProvider : null,
    xgGf: sum(x, (m) => m.gf), xgGa: sum(x, (m) => m.ga),
    poss: p.length ? sum(p, (m) => m.possession) / p.length : null, possN: p.length,
  };
}

/** Opponent with its crest when it is a Premier League era club. */
export function Opponent({ m }: { m: Pick<Game, 'oppSlug' | 'opponent'> }) {
  const { map } = useSeason();
  const c = m.oppSlug ? map[m.oppSlug] : undefined;
  return c ? <ClubLabel club={c} size={22} /> : <span className="dx-clublabel"><Crest slug={null} name={m.opponent} size={22} /><span className="dx-trunc">{m.opponent ?? '—'}</span></span>;
}
export function useOppName() {
  const { lang } = useT();
  const { map } = useSeason();
  return (m: Pick<Game, 'oppSlug' | 'opponent'>) => (m.oppSlug && map[m.oppSlug] ? clubName(map[m.oppSlug], lang, true) : m.opponent ?? '—');
}
export const VENUE = (v: string | null, t: (en: string, th: string) => string) =>
  v === 'Home' ? t('Home', 'เหย้า') : v === 'Away' ? t('Away', 'เยือน') : v === 'Neutral' ? t('Neutral', 'สนามกลาง') : '—';
export const gameLink = (m: Game, children: ReactNode, cls?: string) =>
  m.id && hasDetail(m.season) ? <MatchLink id={m.id} className={cls}>{children}</MatchLink> : <span className={cls}>{children}</span>;

export interface GameFilter { venue: 'all' | 'Home' | 'Away'; result: 'all' | 'W' | 'D' | 'L'; q: string }
export function useGameFilter() {
  const [f, set] = useState<GameFilter>({ venue: 'all', result: 'all', q: '' });
  const on = f.venue !== 'all' || f.result !== 'all' || !!f.q.trim();
  return { f, set, on, clear: () => set({ venue: 'all', result: 'all', q: '' }) };
}
export function GameFilters({ state, shown, total, children }: { state: ReturnType<typeof useGameFilter>; shown: number; total: number; children?: ReactNode }) {
  const { t } = useT();
  const { f, set, on, clear } = state;
  return (
    <div className="dx-ctrls">
      {children}
      <Tabs label={t('Venue', 'สนาม')} value={f.venue} onChange={(venue) => set({ ...f, venue })} options={[{ v: 'all', label: t('All venues', 'ทุกสนาม') }, { v: 'Home', label: t('Home', 'เหย้า') }, { v: 'Away', label: t('Away', 'เยือน') }]} />
      <Tabs label={t('Result', 'ผล')} value={f.result} onChange={(result) => set({ ...f, result })} options={[{ v: 'all', label: t('All results', 'ทุกผล') }, { v: 'W', label: t('Won', 'ชนะ') }, { v: 'D', label: t('Drew', 'เสมอ') }, { v: 'L', label: t('Lost', 'แพ้') }]} />
      <SearchBox value={f.q} onChange={(q) => set({ ...f, q })} label={t('Find an opponent', 'ค้นหาคู่แข่ง')} />
      {on && <button type="button" className="dx-btn" onClick={clear}>{t('Clear filters', 'ล้างตัวกรอง')}</button>}
      <span className="dx-count" role="status">{on ? t(`${shown} of ${total} matches`, `${shown} จาก ${total} นัด`) : t(`${total} matches`, `${total} นัด`)}</span>
    </div>
  );
}
export const passes = (f: GameFilter, m: { venue: string | null; result: string | null; names: string[] }) => {
  const q = f.q.trim().toLowerCase();
  return (f.venue === 'all' || m.venue === f.venue) && (f.result === 'all' || m.result === f.result) && (!q || m.names.some((n) => n.toLowerCase().includes(q)));
};

/** Message for a club that was not in the league in the chosen season. */
export function NotThen({ slug }: { slug: string }) {
  const { lang, t } = useT();
  const { season, setSeason, map, clubs } = useSeason();
  const c = clubs.find((x) => x.slug === slug)!;
  const near = [...c.seasons].sort((a, b) => Math.abs(+a.slice(0, 4) - +season.slice(0, 4)) - Math.abs(+b.slice(0, 4) - +season.slice(0, 4)));
  return (
    <div className="dx-wrap dx-stack">
      <section>
        <h2>{t(`Not in the Premier League in ${seasonName(season)}`, `ฤดูกาล ${seasonName(season)} ไม่ได้เล่นพรีเมียร์ลีก`)}</h2>
        <p className="dx-lede">{t(`This site covers Premier League seasons only. ${clubName(map[slug], lang)} has ${c.seasons.length}. Choose one:`, `เว็บนี้มีเฉพาะฤดูกาลที่เล่นพรีเมียร์ลีก ${clubName(map[slug], lang)} มี ${c.seasons.length} ฤดูกาล เลือกได้เลย`)}</p>
        <div className="dx-seasonset">
          {[...c.seasons].reverse().map((s) => <button key={s} type="button" className={`dx-btn ${s === near[0] ? 'dx-btn-solid' : ''}`} onClick={() => setSeason(s)}>{seasonName(s)}</button>)}
        </div>
      </section>
    </div>
  );
}
export function useNames() {
  const { map } = useSeason();
  return useMemo(() => (m: Pick<Game, 'oppSlug' | 'opponent'>) => {
    const c = m.oppSlug ? map[m.oppSlug] : undefined;
    return c ? [c.name, c.short, c.th, m.opponent ?? ''] : [m.opponent ?? ''];
  }, [map]);
}
export const day = (d: string, lang: string) => fmtDate(d, lang, { day: 'numeric', month: 'short', year: '2-digit' });
