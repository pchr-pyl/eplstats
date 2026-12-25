'use client';
/* eslint-disable @next/next/no-img-element */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useI18n } from '@/i18n/I18nContext';
import { useTheme } from '@/components/ThemeProvider';
import { BASE, useT } from '../_lib/client';
import { LEAGUES, clubName, type LeagueId } from '../_lib/theme';
import type { Club } from '../_lib/types';
import { ClubLink, Crest } from './bits';

export function Shell({ clubs, fonts, children }: { clubs: Club[]; fonts: string; children: ReactNode }) {
  const { lang, t } = useT();
  const { setLang } = useI18n();
  const { theme, toggle } = useTheme();
  const path = usePathname() ?? '';
  const [league, setLeague] = useState<LeagueId>('epl');
  const strip = useRef<HTMLElement>(null);
  const current = /\/demo\/club\/([^/]+)/.exec(path)?.[1] ?? null;

  useEffect(() => {
    const nav = strip.current;
    const el = nav?.querySelector<HTMLElement>('[aria-current]');
    if (nav && el) nav.scrollLeft = el.offsetLeft - nav.clientWidth / 2 + el.clientWidth / 2;
  }, [current]);

  return (
    <div className={`dx ${fonts}`} data-league={league}>
      <header className="dx-top">
        <div className="dx-bar">
          <Link href="/demo/" className="dx-brand">
            <img src={`${BASE}${LEAGUES.epl.logo}`} width={42} height={18} alt="" />
            <span>{LEAGUES.epl.brand}</span>
          </Link>
          <nav className="dx-nav" aria-label={t('Demo sections', 'เมนูเดโม')}>
            <Link href="/demo/#results">{t('Results', 'ผลบอล')}</Link>
            <Link href="/demo/#table">{t('Table', 'ตาราง')}</Link>
            <Link href="/demo/#leaders">{t('Leaders', 'ดาวเด่น')}</Link>
          </nav>
          <div className="dx-tools">
            <button type="button" className="dx-tool" onClick={() => setLang(lang === 'th' ? 'en' : 'th')} aria-label={t('เปลี่ยนเป็นภาษาไทย', 'Switch to English')}>
              {t('ไทย', 'EN')}
            </button>
            <button type="button" className="dx-tool" onClick={toggle} aria-label={theme === 'dark' ? t('Use light theme', 'ใช้ธีมสว่าง') : t('Use dark theme', 'ใช้ธีมมืด')}>
              {theme === 'dark' ? <Sun size={17} aria-hidden /> : <Moon size={17} aria-hidden />}
            </button>
          </div>
        </div>
        <nav ref={strip} className="dx-strip" aria-label={t('Clubs', 'สโมสร')}>
          {clubs.map((c) => (
            <ClubLink key={c.slug} slug={c.slug} aria-label={clubName(c, lang)} {...(current === c.slug ? { 'aria-current': 'page' as const } : {})}>
              <Crest slug={c.slug} size={26} />
            </ClubLink>
          ))}
        </nav>
      </header>
      <main>{children}</main>
      <footer className="dx-foot">
        <p>
          {t(
            'This is a design demo. It reads the same data as the current site and updates with it.',
            'หน้านี้เป็นเดโมดีไซน์ใหม่ ใช้ข้อมูลชุดเดียวกับเว็บปัจจุบันและอัปเดตไปพร้อมกัน',
          )}{' '}
          <Link href="/">{t('Open the current site', 'เปิดเว็บปัจจุบัน')}</Link>
        </p>
        <p className="dx-foot-src">
          {t('Data: fbref, Opta (The Analyst), WhoScored, FotMob. Kick-off times are Bangkok time.', 'ข้อมูล: fbref, Opta (The Analyst), WhoScored, FotMob เวลาแข่งเป็นเวลาไทย')}
        </p>
        <button type="button" className="dx-btn" aria-pressed={league === 'laliga'} onClick={() => setLeague(league === 'epl' ? 'laliga' : 'epl')}>
          {league === 'epl' ? t('Preview the La Liga colours', 'ลองดูชุดสีลาลีกา') : t('Back to Premier League colours', 'กลับเป็นชุดสีพรีเมียร์ลีก')}
        </button>
      </footer>
    </div>
  );
}
