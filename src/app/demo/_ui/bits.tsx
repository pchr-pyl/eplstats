'use client';
/* eslint-disable @next/next/no-img-element */

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, startTransition, useId, type CSSProperties, type ReactNode } from 'react';
import { load, loadMatch, loadPlayers, useT } from '../_lib/client';
import { crestSrc } from '../_lib/crests';
import { clubName, clubVars } from '../_lib/theme';
import type { Club, ClubMap } from '../_lib/types';

export function Crest({ slug, name, size = 24, className = '' }: { slug: string | null; /** for a club outside the registry */ name?: string | null; size?: number; className?: string }) {
  const src = crestSrc(slug, name);
  if (!src) return <span className={`dx-nocrest ${className}`} style={{ width: size, height: size }} aria-hidden />;
  return (
    <img
      src={src} width={size} height={size} alt="" aria-hidden
      className={`dx-crest ${className}`} style={{ width: size, height: size }}
    />
  );
}

/** Breaks only between words; Thai would otherwise wrap inside a club name. */
export const Words = ({ text }: { text: string }) =>
  text.split(' ').map((w, i) => <Fragment key={i}>{i > 0 && ' '}<span className="dx-nw">{w}</span></Fragment>);

export function ClubLabel({ club, size = 24, short = true }: { club: Club | undefined; size?: number; short?: boolean }) {
  const { lang } = useT();
  return (
    <span className="dx-clublabel">
      <Crest slug={club?.slug ?? null} size={size} />
      <span className="dx-trunc">{clubName(club, lang, short)}</span>
    </span>
  );
}

const matchHref = (id: string) => `/demo/match/?id=${id}`;
const playerHref = (club: string, key: string, season?: string) => `/demo/player/?club=${club}&p=${key}${season ? `&season=${season}` : ''}`;

/**
 * Link to a data-backed view. The file is requested on hover/focus/press and the
 * navigation waits for it (briefly), so the shared elements can morph in one step.
 */
function DataLink({ href, warm, children, ...rest }: {
  href: string; warm: () => Promise<unknown>; children: ReactNode; className?: string; style?: CSSProperties; title?: string; 'aria-label'?: string;
}) {
  const router = useRouter();
  const pre = () => void warm().catch(() => {});
  return (
    <Link
      href={href}
      {...rest}
      onPointerEnter={pre} onFocus={pre} onPointerDown={pre}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
        e.preventDefault();
        const go = () => startTransition(() => router.push(href));
        void Promise.race([warm().catch(() => {}), new Promise((r) => setTimeout(r, 500))]).then(go);
      }}
    >
      {children}
    </Link>
  );
}
/** Opens a match from something that is not a link, such as a chart. */
export function useOpenMatch() {
  const router = useRouter();
  return (id: string) => void Promise.race([loadMatch(id).catch(() => {}), new Promise((r) => setTimeout(r, 500))]).then(() => startTransition(() => router.push(matchHref(id))));
}
type LinkRest = { children: ReactNode; className?: string; style?: CSSProperties; title?: string; 'aria-label'?: string; 'aria-current'?: 'page' };
export const MatchLink = ({ id, ...rest }: { id: string } & LinkRest) => (
  <DataLink href={matchHref(id)} warm={() => loadMatch(id)} {...rest} />
);
/** Current-season players come from one file per club; earlier seasons from the season files. */
export const PlayerLink = ({ club, k, season, ...rest }: { club: string; k: string; season?: string } & LinkRest) => (
  <DataLink href={playerHref(club, k, season)} warm={() => (season ? load(`/data/${club}/players-${season}.json`) : loadPlayers(club))} {...rest} />
);
export const ClubLink = ({ slug, view, season, onClick, ...rest }: { slug: string; view?: string; season?: string; onClick?: () => void } & LinkRest) => {
  const q = [view ? `view=${view}` : '', season ? `season=${season}` : ''].filter(Boolean).join('&');
  return <Link href={`/demo/club/${slug}/${q ? `?${q}` : ''}`} onClick={onClick} {...rest} />;
};

/** Segmented control: the pill slides under the active option. */
export function Tabs<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { v: T; label: ReactNode; off?: boolean }[]; onChange: (v: T) => void;
}) {
  const i = Math.max(0, options.findIndex((o) => o.v === value));
  return (
    <div className="dx-tabs" role="group" aria-label={label} style={{ '--n': options.length, '--i': i } as CSSProperties}>
      <span className="dx-tabs-pill" aria-hidden />
      {options.map((o) => (
        <button key={o.v} type="button" aria-pressed={o.v === value} disabled={o.off} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Scoreboard number: digits roll in; the plain value is what assistive tech reads. */
export function Roll({ value, className = '' }: { value: string | number; className?: string }) {
  const s = String(value);
  return (
    <span className={`dx-roll ${className}`}>
      <span className="dx-sr">{s}</span>
      <span aria-hidden key={s} className="dx-roll-in">
        {[...s].map((ch, i) => (
          <span key={i} style={{ '--k': i } as CSSProperties}>{ch}</span>
        ))}
      </span>
    </span>
  );
}

/** The back of a shirt: name and number printed on the club colour. */
export function Shirt({ color, name, num, className = '' }: { color: string; name: string; num: number | null; className?: string }) {
  const id = useId();
  const last = shirtName(name);
  return (
    <svg viewBox="0 0 200 210" className={`dx-shirt ${className}`} style={clubVars(color)} aria-hidden>
      <defs>
        <clipPath id={id}>
          <path d="M72 8 C82 22 118 22 128 8 L160 20 L196 66 L166 88 L154 74 L154 204 L46 204 L46 74 L34 88 L4 66 L40 20 Z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        <rect width="200" height="210" fill="var(--c)" />
        <path d="M46 74 L40 20 M154 74 L160 20" stroke="var(--ci)" strokeOpacity=".22" strokeWidth="2" fill="none" />
        <path d="M72 8 C82 22 118 22 128 8" stroke="var(--ci)" strokeOpacity=".55" strokeWidth="7" fill="none" />
        <path d="M4 66 L34 88 M196 66 L166 88" stroke="var(--ci)" strokeOpacity=".55" strokeWidth="7" />
      </g>
      <text
        x="100" y="62" textAnchor="middle" className="dx-shirt-name" fill="var(--ci)"
        {...(last.length > 9 ? { textLength: 98, lengthAdjust: 'spacingAndGlyphs' as const } : {})}
      >
        {last}
      </text>
      <text x="100" y="164" textAnchor="middle" className="dx-shirt-num" fill="var(--ci)">{num ?? ''}</text>
    </svg>
  );
}
export const shirtName = (name: string) => {
  const p = name.trim().split(/\s+/);
  return p.length > 1 ? p.slice(1).join(' ') : p[0];
};

export function ResultMark({ r }: { r: string }) {
  const { t } = useT();
  const label = r === 'W' ? t('Won', 'ชนะ') : r === 'D' ? t('Drew', 'เสมอ') : t('Lost', 'แพ้');
  return <span className={`dx-res dx-res-${r}`} title={label}><span className="dx-sr">{label}</span><span aria-hidden>{r === 'W' ? t('W', 'ช') : r === 'D' ? t('D', 'ส') : t('L', 'พ')}</span></span>;
}

export function Notice({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="dx-notice" role="status">
      <strong>{title}</strong>
      {body && <p>{body}</p>}
      {action}
    </div>
  );
}

export const clubOf = (clubs: ClubMap, slug: string | null | undefined) => (slug ? clubs[slug] : undefined);
