'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useT, writeQuery } from './client';
import type { ClubInfo, ClubMap } from './types';

const KEY = 'dx-season';
interface Ctx {
  season: string;
  latest: string;
  seasons: string[];
  setSeason: (s: string) => void;
  clubs: ClubInfo[];
  map: ClubMap;
}
const C = createContext<Ctx | null>(null);

/**
 * The season picked in the header. It is kept for the visit and written to the
 * address, so it survives navigation, reloads and shared links.
 */
export function SeasonProvider({ seasons, clubs, children }: { seasons: string[]; clubs: ClubInfo[]; children: ReactNode }) {
  const latest = seasons[seasons.length - 1];
  const [season, set] = useState(latest);
  const path = usePathname();

  // First visit and every page change: an address with ?season= wins, otherwise the
  // kept choice is added to the address.
  useEffect(() => {
    const id = setTimeout(() => {
      const at = new URLSearchParams(window.location.search), q = at.get('season');
      let kept: string | null = null;
      try {
        kept = sessionStorage.getItem(KEY);
      } catch {}
      const s = [q, kept].find((x) => x && seasons.includes(x)) ?? latest;
      set(s);
      keep(s);
      // an old ?match= link is about to move to the match page; writing now would cancel that
      if (!q && s !== latest && !at.has('match')) writeQuery({ season: s });
    }, 0);
    return () => clearTimeout(id);
  }, [path, seasons, latest]);

  useEffect(() => {
    const back = () => {
      const q = new URLSearchParams(window.location.search).get('season');
      const s = q && seasons.includes(q) ? q : latest;
      set(s);
      keep(s);
    };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, [seasons, latest]);

  const setSeason = useCallback((s: string) => {
    set(s);
    keep(s);
    writeQuery({ season: s === latest ? null : s });
  }, [latest]);
  const map = useMemo(() => Object.fromEntries(clubs.map((c) => [c.slug, c])) as ClubMap, [clubs]);
  const value = useMemo(() => ({ season, latest, seasons, setSeason, clubs, map }), [season, latest, seasons, setSeason, clubs, map]);
  return <C.Provider value={value}>{children}</C.Provider>;
}

export function useSeason(): Ctx {
  const c = useContext(C);
  if (!c) throw new Error('useSeason needs SeasonProvider');
  return c;
}

function keep(s: string) {
  try {
    sessionStorage.setItem(KEY, s);
  } catch {}
}

/** "2015-2016" as "2015/16". */
export const seasonName = (s: string) => `${s.slice(0, 4)}/${s.slice(7, 9)}`;

export function SeasonSelect({ value, onChange, options, label, className = '' }: {
  value: string; onChange: (s: string) => void; options: string[]; label?: string; className?: string;
}) {
  const { t } = useT();
  return (
    <select className={`dx-select ${className}`} aria-label={label ?? t('Season', 'ฤดูกาล')} value={value} onChange={(e) => onChange(e.target.value)}>
      {[...options].reverse().map((s) => <option key={s} value={s}>{seasonName(s)}</option>)}
    </select>
  );
}
