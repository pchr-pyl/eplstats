'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useI18n } from '@/i18n/I18nContext';
import { bkkKickoff } from '@/lib/format';
import type { LeagueMwData, LeagueSeasonData, SeasonMatchlogs } from '@/lib/types';
import type {
  ClubFile, Game, GamesFile, MatchFile, PlayerFile, PlayerLogFile, PlayerShotFile,
} from './types';

export const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** Inline two-language copy, `t('English', 'ไทย')`. */
export function useT() {
  const { lang } = useI18n();
  const t = useCallback((en: string, th: string) => (lang === 'th' ? th : en), [lang]);
  return { lang, t };
}

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';

/** Moves keyed children from their previous position to the new one after a re-order. */
export function useFlip<T extends HTMLElement>(dep: unknown) {
  const ref = useRef<T>(null);
  const pos = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const next = new Map<string, number>();
    const still = reducedMotion();
    const base = root.getBoundingClientRect().top;
    for (const el of root.querySelectorAll<HTMLElement>('[data-flip]')) {
      const key = el.dataset.flip!;
      // offset from the container, minus any transform still running
      const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
      const seen = el.getBoundingClientRect().top - base;
      const top = seen - m.m42;
      next.set(key, top);
      const old = pos.current.get(key);
      if (old == null || still) continue;
      const from = old - top + m.m42;
      if (Math.abs(old - top) < 1) continue;
      el.getAnimations().forEach((a) => a.id === 'flip' && a.cancel());
      el.animate([{ transform: `translateY(${from}px)` }, { transform: 'none' }], {
        duration: 420, easing: EASE, id: 'flip',
      });
    }
    pos.current = next;
  }, [dep]);
  return ref;
}

/** Adds data-seen once the element scrolls into view (drives bar and line entrances). */
export function useSeen<T extends Element>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          el.setAttribute('data-seen', '');
          io.disconnect();
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return ref;
}

/* ---------- data files ---------- */

const store = new Map<string, Promise<unknown>>();
export function load<T>(url: string): Promise<T> {
  let p = store.get(url) as Promise<T> | undefined;
  if (!p) {
    p = fetch(BASE + url).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`, { cause: r.status });
      return r.json() as Promise<T>;
    });
    p.catch(() => store.delete(url));
    store.set(url, p);
  }
  return p;
}
const basics = new Map<string, MatchFile>();
/** A match with a report has its own file; the others (result only) share 16 files, see basicMatches in data.ts. */
export async function loadMatch(id: string): Promise<MatchFile> {
  const known = basics.get(id);
  if (known) return known;
  try {
    return await load<MatchFile>(`/data/match/${id}.json`);
  } catch (e) {
    if (!(e instanceof Error) || e.cause !== 404 || !/^[0-9a-f]{8}$/.test(id)) throw e;
    const m = (await load<Record<string, MatchFile>>(`/data/app/basic-${id[0]}.json`))[id];
    if (!m) throw e;
    basics.set(id, m);
    return m;
  }
}
export const loadPlayers = (club: string) => load<PlayerFile>(`/data/app/players-${club}.json`);

const siteFile = <T,>(name: string) => load<T>(`/data/app/${name}.json`);
export const loadClub = (slug: string) => siteFile<ClubFile>(`club-${slug}`);
const games = new Map<string, Promise<Game[]>>();
export function loadGames(slug: string): Promise<Game[]> {
  let p = games.get(slug);
  if (!p) {
    p = siteFile<GamesFile>(`games-${slug}`).then((f) =>
      f.rows.map((r) => Object.fromEntries(f.cols.map((c, i) => [c, r[i]])) as unknown as Game));
    p.catch(() => games.delete(slug));
    games.set(slug, p);
  }
  return p;
}
export const loadLog = (season: string) => siteFile<PlayerLogFile>(`plog-${season}`);
export const loadShots = (season: string) => siteFile<PlayerShotFile>(`pshots-${season}`);
export const loadSite = siteFile;
export const loadLeague = (season: string) => load<LeagueSeasonData>(`/data/league/${season}.json`);
export const loadWeeks = (season: string) => load<LeagueMwData>(`/data/league-mw/${season}.json`);
/** Published per-season club file; key is `slug|season`. */
export const clubSeason = <T,>(kind: 'squad' | 'players' | 'matchlogs') => async (key: string): Promise<T> => {
  const [slug, season] = key.split('|');
  // many older squads were never published; the club file says which exist
  if (kind !== 'matchlogs' && !(await loadClub(slug)).has[kind].includes(season)) return null as T;
  return load<T>(`/data/${slug}/${kind}-${season}.json`);
};
export const loadMatchlogs = clubSeason<SeasonMatchlogs>('matchlogs');

/** Several files at once; the result keeps the order of the keys. */
export function useFiles<T>(keys: string[], get: (key: string) => Promise<T>): (T | null | undefined)[] {
  const [res, setRes] = useState<Record<string, T | null>>({});
  const id = keys.join(',');
  useEffect(() => {
    let live = true;
    for (const k of id ? id.split(',') : [])
      get(k).then((d) => live && setRes((r) => (r[k] === d ? r : { ...r, [k]: d })), () => live && setRes((r) => ({ ...r, [k]: null })));
    return () => {
      live = false;
    };
  }, [id, get]);
  return keys.map((k) => res[k]);
}

export type Loaded<T> = { state: 'loading' } | { state: 'error' } | { state: 'ok'; data: T };

/** Resolves a file; `retry` starts a new request after a failure. */
export function useFile<T>(key: string | null, get: (key: string) => Promise<T>): [Loaded<T>, () => void] {
  const [res, setRes] = useState<{ key: string | null; v: Loaded<T> }>({ key: null, v: { state: 'loading' } });
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!key) return;
    let live = true;
    get(key).then(
      (data) => live && setRes({ key, v: { state: 'ok', data } }),
      () => live && setRes({ key, v: { state: 'error' } }),
    );
    return () => {
      live = false;
    };
  }, [key, get, n]);
  const retry = useCallback(() => {
    setRes({ key: null, v: { state: 'loading' } });
    setN((x) => x + 1);
  }, []);
  if (!key) return [{ state: 'error' }, retry];
  return [res.key === key ? res.v : { state: 'loading' }, retry];
}

/* ---------- address bar state ---------- */

const EV = 'dx-url';
const sub = (cb: () => void) => {
  window.addEventListener('popstate', cb);
  window.addEventListener(EV, cb);
  return () => {
    window.removeEventListener('popstate', cb);
    window.removeEventListener(EV, cb);
  };
};
/** Re-reads the address after a link changed it. */
export const syncQuery = () => void window.dispatchEvent(new Event(EV));
export function writeQuery(patch: Record<string, string | null>, push = false) {
  const u = new URL(window.location.href);
  for (const [k, v] of Object.entries(patch)) {
    if (v == null || v === '') u.searchParams.delete(k);
    else u.searchParams.set(k, v);
  }
  if (u.href === window.location.href) return;
  window.history[push ? 'pushState' : 'replaceState'](null, '', u);
  window.dispatchEvent(new Event(EV));
}
/** One query parameter as state. The first render uses the default, so the static page matches. */
export function useQuery(key: string, fallback = ''): [string, (v: string, push?: boolean) => void] {
  const v = useSyncExternalStore(sub, () => new URLSearchParams(window.location.search).get(key) ?? fallback, () => fallback);
  const set = useCallback((x: string, push = false) => writeQuery({ [key]: x === fallback ? null : x }, push), [key, fallback]);
  return [v, set];
}

/** Opens the right section for a #name from an address shared before the redesign. */
export function useOldHash(map: Record<string, Record<string, string>>) {
  useEffect(() => {
    const to = map[window.location.hash.slice(1)];
    if (!to) return;
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    writeQuery(to);
  }, [map]);
}

/* ---------- dates ---------- */

const loc = (lang: string) => (lang === 'th' ? 'th-TH-u-ca-gregory' : 'en-GB');

export function fmtDate(iso: string, lang: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) {
  return new Intl.DateTimeFormat(loc(lang), { ...opts, timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
}

/** Kick-off in Bangkok time, like the rest of the site; the date rolls over when needed. */
export function kickoff(date: string, time: string | null): { date: string; time: string | null } {
  const b = bkkKickoff(date, time);
  if (!b) return { date, time: null };
  // Bangkok is always ahead of London, so an earlier clock time means the next day.
  const london = (time ?? '').trim().padStart(5, '0').slice(0, 5);
  if (b.time >= london) return { date, time: b.time };
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return { date: d.toISOString().slice(0, 10), time: b.time };
}
