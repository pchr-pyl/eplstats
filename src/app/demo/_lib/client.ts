'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useI18n } from '@/i18n/I18nContext';
import { bkkKickoff } from '@/lib/format';
import type { MatchFile, PlayerFile } from './types';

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
function load<T>(url: string): Promise<T> {
  let p = store.get(url) as Promise<T> | undefined;
  if (!p) {
    p = fetch(BASE + url).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<T>;
    });
    p.catch(() => store.delete(url));
    store.set(url, p);
  }
  return p;
}
export const loadMatch = (id: string) => load<MatchFile>(`/data/match/${id}.json`);
export const loadPlayers = (club: string) => load<PlayerFile>(`/demo/data/players-${club}.json`);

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
