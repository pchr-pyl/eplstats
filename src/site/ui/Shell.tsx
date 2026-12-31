'use client';
/* eslint-disable @next/next/no-img-element */

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { ExternalLink, Menu, MessageSquare, Moon, Sun } from 'lucide-react';
import { useI18n } from '@/i18n/I18nContext';
import { useTheme } from '@/components/ThemeProvider';
import { BASE, syncQuery, useT } from '../lib/client';
import { viewAt, type ClubView } from '../lib/routes';
import { SeasonProvider, SeasonSelect, seasonName, useSeason } from '../lib/season';
import { LEAGUES, clubName } from '../lib/theme';
import type { ClubInfo } from '../lib/types';
import { ClubLink, Crest } from './bits';
import { Feedback } from './Feedback';
import { SearchBox } from './kit';
import { Sheet } from './Sheet';

const LA_LIGA = 'https://laligastats.pages.dev';
const NAV: { href: string; en: string; th: string; fixed?: boolean }[] = [
  { href: '/', en: 'Table', th: 'ตาราง' },
  { href: '/recap2026/', en: 'Best of 2026', th: 'สรุปปี 2026' },
  { href: '/insights/', en: 'Insights', th: 'เจาะลึก' },
  { href: '/europe/', en: 'Europe', th: 'ยุโรป' },
  { href: '/clubs-compare/', en: 'Compare clubs', th: 'เทียบสโมสร' },
  { href: '/players-compare/', en: 'Compare players', th: 'เทียบนักเตะ' },
  { href: '/analyst/', en: 'Opta stats', th: 'สถิติ Opta' },
  { href: '/tactical-board/', en: 'Tactical board', th: 'กระดานแท็กติก' },
];

export function Shell({ clubs, seasons, fonts, children }: { clubs: ClubInfo[]; seasons: string[]; fonts: string; children: ReactNode }) {
  return (
    <SeasonProvider clubs={clubs} seasons={seasons}>
      <Suspense><QuerySync /></Suspense>
      <Frame fonts={fonts}>{children}</Frame>
    </SeasonProvider>
  );
}

/** Link clicks change the address without an event; this tells `useQuery` readers. */
function QuerySync() {
  const q = useSearchParams().toString();
  useEffect(syncQuery, [q]);
  return null;
}

function Frame({ fonts, children }: { fonts: string; children: ReactNode }) {
  const { lang, t } = useT();
  const { setLang } = useI18n();
  const { theme, toggle } = useTheme();
  const { season, setSeason, seasons, clubs } = useSeason();
  const path = usePathname() ?? '';
  const [menu, setMenu] = useState(false);
  const [say, setSay] = useState(false);
  const strip = useRef<HTMLElement>(null);
  const router = useRouter();
  const [seg = ''] = path.split('/').filter(Boolean);
  const current = clubs.some((c) => c.slug === seg) ? seg : null;
  const view = current ? viewAt(path) : undefined;
  const now = clubs.filter((c) => c.seasons.includes(season) || c.slug === current);

  useEffect(() => {
    const nav = strip.current;
    const el = nav?.querySelector<HTMLElement>('[aria-current]');
    if (nav && el) nav.scrollLeft = el.offsetLeft - nav.clientWidth / 2 + el.clientWidth / 2;
  }, [current, season]);

  // Addresses shared from the earlier design opened a match over the page with ?match=.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('match');
    if (id && /^(?:[0-9a-f]{8}|fotmob-\d+)$/.test(id)) router.replace(`/match/?id=${id}`);
  }, [path, router]);

  const here = (href: string) => (href === '/' ? path === '/' : path.startsWith(href.slice(0, -1)));
  const links = NAV.map((n) => (
    <Link key={n.href} href={n.href} aria-current={here(n.href) ? 'page' : undefined} onClick={() => setMenu(false)}>{t(n.en, n.th)}</Link>
  ));
  const langBtn = (
    <button type="button" className="dx-tool" onClick={() => setLang(lang === 'th' ? 'en' : 'th')} aria-label={t('เปลี่ยนเป็นภาษาไทย', 'Switch to English')}>{t('ไทย', 'EN')}</button>
  );

  return (
    <div className={`dx ${fonts}`} data-league="epl">
      <a href="#main-content" className="dx-skip">{t('Skip to main content', 'ข้ามไปเนื้อหาหลัก')}</a>
      <header className="dx-top">
        <div className="dx-bar">
          <Link href="/" className="dx-brand" aria-label={LEAGUES.epl.brand}>
            <img src={`${BASE}${LEAGUES.epl.logo}`} width={42} height={18} alt="" />
            <span>{LEAGUES.epl.brand}</span>
          </Link>
          <nav className="dx-nav" aria-label={t('Main', 'เมนูหลัก')}>{links}</nav>
          <div className="dx-tools">
            <SeasonSelect value={season} onChange={setSeason} options={seasons} className="dx-select-top" />
            {langBtn}
            <button type="button" className="dx-tool" onClick={toggle} aria-label={theme === 'dark' ? t('Use light theme', 'ใช้ธีมสว่าง') : t('Use dark theme', 'ใช้ธีมมืด')}>
              {theme === 'dark' ? <Sun size={17} aria-hidden /> : <Moon size={17} aria-hidden />}
            </button>
            <button type="button" className="dx-tool" onClick={() => setMenu(true)} aria-label={t('Open menu', 'เปิดเมนู')} aria-haspopup="dialog"><Menu size={19} aria-hidden /></button>
          </div>
        </div>
        <nav ref={strip} className="dx-strip" aria-label={t(`Clubs in ${seasonName(season)}`, `สโมสรฤดูกาล ${seasonName(season)}`)}>
          {now.map((c) => (
            <ClubLink key={c.slug} slug={c.slug} view={view} title={clubName(c, lang)} aria-label={clubName(c, lang)} {...(current === c.slug ? { 'aria-current': 'page' as const } : {})}>
              <Crest slug={c.slug} size={26} />
            </ClubLink>
          ))}
        </nav>
      </header>
      <main id="main-content" tabIndex={-1}>{children}</main>
      <footer className="dx-foot">
        <p>
          {t(
            `EPL Stats covers ${clubs.length} clubs and ${seasons.length} Premier League seasons, from ${seasonName(seasons[0])} to ${seasonName(seasons[seasons.length - 1])}. Wages are estimates.`,
            `EPL Stats มีข้อมูล ${clubs.length} สโมสร ${seasons.length} ฤดูกาลของพรีเมียร์ลีก ตั้งแต่ ${seasonName(seasons[0])} ถึง ${seasonName(seasons[seasons.length - 1])} ค่าเหนื่อยเป็นตัวเลขประมาณการ`,
          )}
        </p>
        <p className="dx-foot-src">
          {t('Data: fbref, Understat, Capology, Opta (The Analyst), WhoScored, FotMob. Kick-off times are Bangkok time.', 'ข้อมูล: fbref, Understat, Capology, Opta (The Analyst), WhoScored, FotMob เวลาแข่งเป็นเวลาไทย')}
        </p>
        <div className="dx-foot-b">
          <button type="button" className="dx-btn" onClick={() => setSay(true)}><MessageSquare size={17} aria-hidden />{t('Send feedback', 'แจ้งปัญหาหรือเสนอแนะ')}</button>
        </div>
      </footer>
      <Sheet side open={menu} onClose={() => setMenu(false)} title={t('Menu', 'เมนู')}>
        <nav className="dx-menu" aria-label={t('All pages', 'ทุกหน้า')}>
          {links}
          <a href={LA_LIGA} target="_blank" rel="noreferrer">{t('La Liga stats', 'สถิติลาลีกา')} <ExternalLink size={15} aria-hidden /></a>
          <button type="button" onClick={() => { setMenu(false); setSay(true); }}>{t('Send feedback', 'แจ้งปัญหาหรือเสนอแนะ')}</button>
        </nav>
        <AllClubs view={view} onPick={() => setMenu(false)} />
      </Sheet>
      <Feedback open={say} onClose={() => setSay(false)} />
    </div>
  );
}

/** Every Premier League era club; picking one outside the chosen season moves to its latest season. */
export function AllClubs({ view, onPick }: { view?: ClubView; onPick?: () => void }) {
  const { lang, t } = useT();
  const { clubs, season } = useSeason();
  const [q, setQ] = useState('');
  const s = q.trim().toLowerCase();
  const hit = clubs.filter((c) => !s || [c.name, c.short, c.th, c.slug].some((x) => x.toLowerCase().includes(s)));
  const now = hit.filter((c) => c.seasons.includes(season)), past = hit.filter((c) => !c.seasons.includes(season));
  const list = (cs: ClubInfo[]) => (
    <ul className="dx-clubgrid">
      {cs.map((c) => (
        <li key={c.slug}>
          <ClubLink slug={c.slug} view={view} season={c.seasons.includes(season) ? undefined : c.seasons.at(-1)} onClick={onPick}>
            <Crest slug={c.slug} size={30} />
            <span><b>{clubName(c, lang, true)}</b><small>{t(`${c.seasons.length} ${c.seasons.length > 1 ? 'seasons' : 'season'}`, `${c.seasons.length} ฤดูกาล`)}{c.seasons.includes(season) ? '' : t(`, last in ${seasonName(c.seasons.at(-1)!)}`, ` ล่าสุด ${seasonName(c.seasons.at(-1)!)}`)}</small></span>
          </ClubLink>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="dx-allclubs">
      <SearchBox value={q} onChange={setQ} label={t('Find a club', 'ค้นหาสโมสร')} />
      {now.length > 0 && <><h3>{t(`In the league in ${seasonName(season)}`, `ในลีกฤดูกาล ${seasonName(season)}`)}</h3>{list(now)}</>}
      {past.length > 0 && <><h3>{t('Other Premier League clubs', 'สโมสรอื่นที่เคยเล่นพรีเมียร์ลีก')}</h3>{list(past)}</>}
      {!hit.length && <p className="dx-none">{t('No club with that name.', 'ไม่พบสโมสรชื่อนี้')}</p>}
    </div>
  );
}
