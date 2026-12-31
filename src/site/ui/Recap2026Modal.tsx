'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import { useT } from '../lib/client';
import { useSeason } from '../lib/season';
import { clubName, clubVars } from '../lib/theme';
import { Crest } from './bits';

const DISMISS_KEY = 'dx-recap2026-dismissed';

/** Tasteful Best of 2026 homepage modal; remembers dismissal in sessionStorage. */
export function Recap2026Modal() {
  const { lang, t } = useT();
  const { map } = useSeason();
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        if (new URLSearchParams(window.location.search).has('match')) return;
        if (sessionStorage.getItem(DISMISS_KEY) === '1') return;
      } catch {
        // storage unavailable; show modal once
      }
      setOpen(true);
    }, 120);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const dismiss = useCallback(() => {
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // storage unavailable
    }
    setOpen(false);
  }, []);

  const teasers = [
    {
      club: 'arsenal',
      label: t('Calendar-year leaders', 'แชมป์ตารางปี 2026'),
      who: clubName(map.arsenal, lang, true) || 'Arsenal',
      value: '81',
      meta: t('pts · 2.19 PPG (37 MP)', 'แต้ม · 2.19 แต้ม/นัด (37 นัด)'),
    },
    {
      club: 'man-city',
      label: t('Top scorer 2026', 'ดาวซัลโวปี 2026'),
      who: 'Erling Haaland',
      value: '24',
      meta: t('PL goals in 2026', 'ประตูในลีกปี 2026'),
    },
    {
      club: 'man-utd',
      label: t('Most G+A 2026', 'ส่วนร่วมประตูมากสุด'),
      who: 'Bruno Fernandes',
      value: '31',
      meta: t('12 goals · 19 assists', '12 ประตู · 19 แอสซิสต์'),
    },
  ];

  return (
    <dialog
      ref={dialogRef}
      className="dx-sheet dx-r26-modal"
      aria-labelledby={titleId}
      onClose={dismiss}
      onClick={(e) => {
        if (e.target === dialogRef.current) dismiss();
      }}
    >
      {open && (
        <div className="dx-r26-modal-in">
          <div className="dx-r26-modal-head">
            <span className="dx-r26-kicker">
              <Sparkles size={14} aria-hidden />
              {t('2026 Year in Review', 'สรุปผลงานปี 2026')}
            </span>
            <button
              type="button"
              className="dx-r26-modal-x"
              onClick={dismiss}
              aria-label={t('Close', 'ปิด')}
            >
              <X size={20} aria-hidden />
            </button>
            <h2 id={titleId}>{t('Best of 2026', 'ที่สุดของพรีเมียร์ลีก 2026')}</h2>
            <p>
              {t(
                '1 Jan – 31 Dec 2026 · 374 Premier League matches across 2025/26 and 2026/27: attacking kings, 23-club table, xG swings, comebacks, streaks, Top-5 mini-league, hat-tricks & upsets.',
                '1 ม.ค. – 31 ธ.ค. 2026 · 374 นัดพรีเมียร์ลีกข้าม 2 ฤดูกาล: ราชาเกมรุก ตาราง 23 ทีม ผลงาน xG คัมแบ็ก สถิติต่อเนื่อง มินิลีกท็อป 5 แฮตทริก และแมตช์พลิกล็อก',
              )}
            </p>
          </div>
          <div className="dx-r26-modal-body">
            <ul className="dx-r26-teasers">
              {teasers.map((item) => (
                <li key={item.who} style={clubVars(map[item.club]?.color ?? '#777777')}>
                  <Crest slug={item.club} size={32} />
                  <span className="dx-r26-teaser-txt">
                    <small>{item.label}</small>
                    <b>{item.who}</b>
                    <span>{item.meta}</span>
                  </span>
                  <em>{item.value}</em>
                </li>
              ))}
            </ul>
            <div className="dx-r26-modal-act">
              <Link href="/recap2026/" className="dx-btn dx-btn-solid dx-r26-cta" onClick={dismiss}>
                <span>{t('Explore Best of 2026', 'ดูสรุปสถิติปี 2026')}</span>
                <ArrowRight size={17} aria-hidden />
              </Link>
              <button type="button" className="dx-btn" onClick={dismiss}>
                {t('Stay on table', 'ดูตารางต่อ')}
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}

/** Persistent, unobtrusive homepage strip so visitors can open /recap2026 anytime. */
export function Recap2026Banner() {
  const { t } = useT();
  return (
    <aside className="dx-r26-strip" aria-label={t('Best of 2026 recap', 'สรุปสถิติปี 2026')}>
      <div className="dx-wrap dx-r26-strip-in">
        <span className="dx-r26-badge">2026</span>
        <p>
          <b>{t('Best of 2026:', 'ที่สุดของปี 2026:')}</b>{' '}
          {t(
            'Arsenal 81 pts · Haaland 24 goals · Fernandes 31 G+A · xG swings, comebacks, streaks & all 8 hat-tricks',
            'อาร์เซนอล 81 แต้ม · ฮาลันด์ 24 ประตู · แฟร์นันด์ส 31 G+A · ผลงาน xG คัมแบ็ก สถิติต่อเนื่อง และแฮตทริกครบ 8 ครั้ง',
          )}
        </p>
        <Link href="/recap2026/" className="dx-r26-strip-link">
          <span>{t('Open 2026 recap', 'ดูสรุปปี 2026')}</span>
          <ArrowRight size={16} aria-hidden />
        </Link>
      </div>
    </aside>
  );
}
