/* eslint-disable @next/next/no-img-element */
import { useState, type CSSProperties } from 'react';
import type { ManagerStint } from '@/lib/types';
import focusFile from '../../../../data/manager-photo-focus.json';
import manifest from '../../../../data/manager-photos.json';
import { useT } from '../../lib/client';

type Credit = { path: string; source: string; author: string; license: string; licenseUrl: string; changes: string };
/** Fractions of the square image; written by scripts/build/manager_photo_focus.py. */
type Focus = { x: number; y: number; h: number; b: number; px: number; cut: string };
const photos: Record<string, Credit> = manifest.photos;
const focus = focusFile as Record<string, Focus | undefined>;
/** A photo nobody has measured yet is framed as an ordinary head-and-shoulders crop. */
const USUAL: Focus = { x: 0.5, y: 0.4, h: 0.45, b: 1, px: 256, cut: 'lr' };

export const peopleOf = (s: ManagerStint) => [...s.name.split(' & '), ...(s.coName ? s.coName.split(' & ') : [])];
const initials = (name: string) => {
  const w = name.replace(/['’]/g, '').split(/[\s-]+/).filter(Boolean);
  return (w.length > 1 ? w[0][0] + w[w.length - 1][0] : name.slice(0, 2)).toUpperCase();
};

/** One person. The frame decides the size; the face always lands on the same spot inside it. */
function Person({ name, eager, quiet, shared }: { name: string; shared?: boolean; eager?: boolean; quiet?: boolean }) {
  const { t } = useT();
  const [broken, setBroken] = useState(false);
  const p = broken ? undefined : photos[name];
  if (p) {
    const f = focus[p.path] ?? USUAL;
    return (
      <span className="dx-face">
        <img
          src={p.path} alt={quiet ? '' : t(`Portrait of ${name}`, `ภาพ ${name}`)} width={256} height={256} decoding="async"
          loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} data-cut={f.cut || undefined} onError={() => setBroken(true)}
          style={{ '--fx': f.x, '--fy': f.y, '--fh': f.h, '--fb': f.b, '--px': f.px } as CSSProperties}
        />
      </span>
    );
  }
  // No photo: a training jacket with the initials on the chest, as coaching staff wear them.
  return (
    <span className="dx-face" {...(quiet ? { 'aria-hidden': true } : { role: 'img', 'aria-label': t(`No photo available for ${name}`, `ไม่มีภาพของ ${name}`) })}>
      <svg viewBox={shared ? '50 50 100 200' : '0 50 200 200'} preserveAspectRatio="xMidYMax" aria-hidden>
        <g transform="translate(14 36) scale(.86)">
        <path className="dx-face-neck" d="M80 128h40v44H80z" />
        <path className="dx-face-head" d="M100 42c-26 0-41 19-40 46 1 30 17 60 40 60s39-30 40-60c1-27-14-46-40-46Z" />
        <path className="dx-face-coat" d="M76 154c-6 9-14 13-28 17-24 7-37 21-41 46l-6 40h198l-6-40c-4-25-17-39-41-46-14-4-22-8-28-17l-24 16Z" />
        <path className="dx-face-seam" d="M76 154 100 178l24-24M100 178v80" />
        <text x={shared ? 127 : 146} y="222" textAnchor="middle">{initials(name)}</text>
        </g>
      </svg>
    </span>
  );
}

/** Portrait frame for a spell; joint managers share it. `quiet` when the name is written right beside it. */
export function Portrait({ stint, eager, quiet, className = '' }: { stint: ManagerStint; eager?: boolean; quiet?: boolean; className?: string }) {
  const people = peopleOf(stint);
  return <span className={`dx-portrait ${className}`} data-interim={stint.interim || undefined}>{people.map((n) => <Person key={n} name={n} shared={people.length > 1} eager={eager} quiet={quiet} />)}</span>;
}

function CreditLine({ p }: { p: Credit }) {
  const { t } = useT();
  return (
    <>
      <a href={p.source} target="_blank" rel="noreferrer">{p.author}</a>, <a href={p.licenseUrl} target="_blank" rel="noreferrer">{p.license}</a>, {p.changes.startsWith('Resized') ? t('resized with padding', 'ปรับขนาดและเพิ่มขอบ') : t('cropped and resized', 'ตัดและปรับขนาด')}, {t('background removed', 'ลบพื้นหลัง')}
    </>
  );
}

/** Source and licence of the photos in one spell. */
export function PhotoCredit({ stint }: { stint: ManagerStint }) {
  const { t } = useT();
  const has = peopleOf(stint).filter((n) => photos[n]);
  if (!has.length) return null;
  return <p className="dx-credit">{has.map((n) => <span key={n}>{has.length > 1 ? `${n}: ` : `${t('Photo', 'ภาพ')}: `}<CreditLine p={photos[n]} /></span>)}</p>;
}

/** Every photo used on the page, for the places where a credit would not fit beside the picture. */
export function PhotoCredits({ stints }: { stints: ManagerStint[] }) {
  const { t } = useT();
  const all = [...new Set(stints.flatMap(peopleOf))].filter((n) => photos[n]);
  if (!all.length) return null;
  return (
    <details className="dx-credits">
      <summary>{t(`Photo credits (${all.length})`, `ที่มาของภาพ (${all.length})`)}</summary>
      <ul>{all.map((n) => <li key={n}><b>{n}</b> <CreditLine p={photos[n]} /></li>)}</ul>
    </details>
  );
}
