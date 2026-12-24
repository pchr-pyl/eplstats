'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { Sun, Moon, ArrowLeftRight, ArrowUpRight, ChevronDown, Newspaper, Users, ClipboardList, Globe, ChartColumn } from 'lucide-react';
import { useI18n } from '@/i18n/I18nContext';
import { useTheme } from './ThemeProvider';
import { useClubOptional } from './ClubProvider';
import { FeedbackTrigger } from './FeedbackButton';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const LA_LIGA_URL = 'https://laligastats.pages.dev';

const SUBNAV = [
  { sub: '', key: 'overview' },
  { sub: 'matches', key: 'matches' },
  { sub: 'season', key: 'season' },
  { sub: 'attack', key: 'attack' },
  { sub: 'defense', key: 'defense' },
  { sub: 'misc', key: 'misc' },
  { sub: 'squad', key: 'squad' },
  { sub: 'managers', key: 'managers' },
  { sub: 'compare', key: 'compare' },
] as const;

export function AppHeader({ seasonRange }: { seasonRange?: string }) {
  const { lang, setLang, t } = useI18n();
  const { theme, toggle } = useTheme();
  const pathname = usePathname();
  const ctx = useClubOptional();
  const club = ctx?.club ?? null;
  const clubs = ctx?.clubs ?? [];
  const hasManagers = ctx?.hasManagers ?? false;

  const title = club
    ? lang === 'th' && club.nameTh
      ? club.nameTh
      : club.name
    : t('app.title');
  const subtitle = `${t('app.subtitle')}${seasonRange ? ` · ${seasonRange}` : ''}`;

  const norm = (pathname ?? '').replace(/\/$/, '') || '/';
  const base = club ? `/${club.slug}` : '';
  const subpath = club && norm.startsWith(base)
    ? norm.slice(base.length).replace(/^\//, '')
    : '';

  const isActive = (sub: string) => {
    const target = `${base}/${sub}`.replace(/\/$/, '') || '/';
    return norm === target;
  };

  const isGlobalActive = (href: string) => {
    const clean = href.replace(/\/$/, '') || '/';
    return norm === clean;
  };

  const navPillBase = !club
    ? 'flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand min-[1440px]:px-2.5 min-[1440px]:text-[13px]'
    : 'flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand sm:text-sm';

  const globalLinks = [
    { href: '/', label: t('app.home'), icon: null, isLogo: true },
    { href: '/europe/', label: t('app.europe'), icon: Globe, isLogo: false },
    { href: '/insights/', label: t('app.insights'), icon: Newspaper, isLogo: false },
    { href: '/players-compare/', label: t('app.comparePlayers'), icon: Users, isLogo: false },
    { href: '/clubs-compare/', label: t('app.compareClubs'), icon: ArrowLeftRight, isLogo: false },
    { href: '/tactical-board/', label: t('app.tacticalBoard'), icon: ClipboardList, isLogo: false },
    { href: '/analyst/', label: t('app.analyst'), icon: ChartColumn, isLogo: false },
  ] as const;

  const renderGlobalNav = (desktopInline: boolean) => (
    <div className={desktopInline ? 'flex min-w-0 items-center gap-2' : 'flex w-full items-center gap-2'}>
      <div className={desktopInline ? 'relative min-w-0' : 'relative min-w-0 flex-1'}>
        <nav
          aria-label="Main navigation"
          className={`flex min-w-0 items-center gap-1 overflow-x-auto pb-0.5 pr-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
            desktopInline ? 'justify-center min-[1440px]:overflow-visible min-[1440px]:pb-0 min-[1440px]:pr-0' : 'justify-start'
          }`}
        >
          {globalLinks.map(({ href, label, icon: Icon, isLogo }) => {
            const active = isGlobalActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`${navPillBase} ${
                  active
                    ? 'border-brand/40 bg-brand-soft text-brand'
                    : 'border-border bg-bg-secondary text-primary hover:bg-brand-soft hover:text-brand'
                }`}
              >
                {isLogo ? (
                  <img
                    aria-hidden
                    src={`${BASE_PATH}/epl-logo.svg`}
                    width={16}
                    height={7}
                    alt=""
                    className="epl-logo inline-block shrink-0 object-contain"
                  />
                ) : Icon ? (
                  <Icon size={13} aria-hidden className="shrink-0" />
                ) : null}
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
        {!desktopInline && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-surface to-transparent"
          />
        )}
      </div>

      {!desktopInline && (
        <>
          <span aria-hidden className="h-4 w-px shrink-0 bg-border sm:hidden" />
          <LaLigaSwitchLink
            label={t('app.laLiga')}
            ariaLabel={t('app.laLigaSwitch')}
            className="inline-flex px-2.5 py-1.5 text-xs sm:hidden"
            iconSize={13}
          />
        </>
      )}
    </div>
  );

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-border bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div
            className={`flex items-center justify-between gap-2 py-2.5 sm:gap-3 ${
              !club ? 'min-[1440px]:flex-nowrap min-[1440px]:py-3' : 'min-[1440px]:py-3'
            }`}
          >
            {/* Left: Brand / Club Title */}
            <div className="flex min-w-0 shrink-0 flex-col gap-0.5 max-[1439px]:shrink">
              <div className="flex items-center gap-2">
                {club ? (
                  <img
                    aria-hidden
                    src={`${BASE_PATH}/logos/${club.slug}.png`}
                    width={20}
                    height={20}
                    alt=""
                    className="inline-block h-5 w-5 shrink-0 object-contain"
                  />
                ) : (
                  <img
                    aria-hidden
                    src={`${BASE_PATH}/epl-logo.svg`}
                    width={26}
                    height={11}
                    alt=""
                    className="epl-logo inline-block shrink-0 object-contain"
                  />
                )}
                <span className="truncate py-0.5 font-display text-lg font-bold leading-[1.35] tracking-tight text-primary sm:text-xl">
                  {title}
                </span>
              </div>
              <p className="hidden truncate text-xs text-muted min-[400px]:block">
                {subtitle}
              </p>
            </div>

            {/* Center: Single-row inline nav at >=1440px on non-club pages (fits comfortably in WebKit) */}
            {!club && (
              <div className="hidden min-w-0 flex-1 justify-center min-[1440px]:flex">
                {renderGlobalNav(true)}
              </div>
            )}

            {/* Right: League Switch + Club Switcher + Lang + Theme + Feedback */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <LaLigaSwitchLink
                label={t('app.laLiga')}
                ariaLabel={t('app.laLigaSwitch')}
                className="hidden h-9 px-2.5 text-xs sm:inline-flex"
                iconSize={13}
              />
              {club && clubs.length > 1 && (
                <ClubSwitcher
                  club={club}
                  clubs={clubs}
                  subpath={subpath}
                  label={t('app.clubSwitcher')}
                  lang={lang}
                />
              )}

              <div className="flex items-center rounded-full bg-bg-secondary p-0.5 sm:p-1">
                <button
                  type="button"
                  onClick={() => setLang('th')}
                  className={`rounded-full px-2 py-1 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:px-2.5 ${
                    lang === 'th'
                      ? 'bg-surface-elevated text-brand shadow-sm'
                      : 'text-secondary hover:text-primary'
                  }`}
                  aria-pressed={lang === 'th'}
                >
                  {t('lang.th')}
                </button>
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`rounded-full px-2 py-1 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:px-2.5 ${
                    lang === 'en'
                      ? 'bg-surface-elevated text-brand shadow-sm'
                      : 'text-secondary hover:text-primary'
                  }`}
                  aria-pressed={lang === 'en'}
                >
                  {t('lang.en')}
                </button>
              </div>

              <button
                type="button"
                onClick={toggle}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-bg-secondary text-primary transition-colors hover:bg-brand-soft hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
                aria-label={theme === 'dark' ? t('theme.light') : t('theme.dark')}
              >
                {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
              </button>

              <FeedbackTrigger />
            </div>
          </div>
        </div>
      </header>

      {/* Secondary nav rows scroll naturally so mobile sticky header stays compact (<=96px) */}
      <div className={`border-b border-border bg-surface ${!club ? 'min-[1440px]:hidden' : ''}`}>
        <div className="mx-auto max-w-[1440px] space-y-2 px-4 py-2 sm:px-6 lg:px-8">
          {renderGlobalNav(false)}

          {club && (
            <div className="relative">
              <nav
                aria-label="Club sections"
                className="flex items-center gap-1.5 overflow-x-auto pb-0.5 pr-7 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {SUBNAV.filter(({ key }) => key !== 'managers' || hasManagers).map(
                  ({ sub, key }) => {
                    const href = sub ? `${base}/${sub}/` : `${base}/`;
                    const active = isActive(sub);
                    return (
                      <Link
                        key={key}
                        href={href}
                        className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:px-4 sm:py-2 sm:text-sm ${
                          active
                            ? 'bg-brand-soft text-brand'
                            : 'border border-border bg-surface text-secondary hover:text-primary'
                        }`}
                        aria-current={active ? 'page' : undefined}
                      >
                        {t(`nav.${key}`)}
                      </Link>
                    );
                  },
                )}
              </nav>
              <span
                aria-hidden
                className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-surface to-transparent"
              />
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function LaLigaSwitchLink({
  label,
  ariaLabel,
  className,
  iconSize,
}: {
  label: string;
  ariaLabel: string;
  className: string;
  iconSize: number;
}) {
  return (
    <a
      href={LA_LIGA_URL}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`group shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-bg-secondary font-medium text-primary transition-colors hover:border-brand/40 hover:bg-brand-soft hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${className}`}
    >
      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-[#ff4b44]" />
      <span>{label}</span>
      <ArrowUpRight
        size={iconSize}
        aria-hidden
        className="shrink-0 text-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand"
      />
    </a>
  );
}

function ClubSwitcher({
  club,
  clubs,
  subpath,
  label,
  lang,
}: {
  club: { slug: string; name: string; nameTh?: string | null };
  clubs: { slug: string; name: string; nameTh?: string | null }[];
  subpath: string;
  label: string;
  lang: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const listboxId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const name = (c: { name: string; nameTh?: string | null }) =>
    lang === 'th' && c.nameTh ? c.nameTh : c.name;

  return (
    <div ref={ref} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 items-center gap-1.5 rounded-full border border-border bg-bg-secondary px-2.5 text-xs text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand sm:px-3 sm:text-sm"
      >
        <img
          aria-hidden
          src={`${BASE_PATH}/logos/${club.slug}.png`}
          width={16}
          height={16}
          alt=""
          className="inline-block h-4 w-4 object-contain"
        />
        <span className="hidden max-w-[120px] truncate sm:inline">{name(club)}</span>
        <ChevronDown size={14} aria-hidden className="shrink-0 text-muted" />
      </button>
      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={label}
          className="absolute right-0 z-50 mt-1 max-h-80 w-56 overflow-y-auto rounded-xl border border-border bg-surface py-1 shadow-lg"
        >
          {clubs.map((c) => (
            <li key={c.slug} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={c.slug === club.slug}
                onClick={() => {
                  setOpen(false);
                  triggerRef.current?.focus();
                  router.push(
                    `/${c.slug}/${subpath}`.replace(/\/$/, '') || `/${c.slug}/`
                  );
                }}
                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-bg-secondary focus-visible:bg-bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-brand ${
                  c.slug === club.slug ? 'font-semibold text-brand' : 'text-primary'
                }`}
              >
                <img
                  aria-hidden
                  src={`${BASE_PATH}/logos/${c.slug}.png`}
                  width={16}
                  height={16}
                  alt=""
                  className="inline-block h-4 w-4 object-contain"
                />
                <span className="truncate">{name(c)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
