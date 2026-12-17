'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Sun, Moon, ArrowLeftRight, ArrowUpRight, ChevronDown, Newspaper, Users, ClipboardList, Globe, ChartColumn } from 'lucide-react';
import { useI18n } from '@/i18n/I18nContext';
import { useTheme } from './ThemeProvider';
import { useClubOptional } from './ClubProvider';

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
  const subtitle = club
    ? `${t('app.subtitle')}${seasonRange ? ` · ${seasonRange}` : ''}`
    : `${t('app.subtitle')}${seasonRange ? ` · ${seasonRange}` : ''}`;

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

  const navWrapClass = !club
    ? 'order-3 flex w-full items-center gap-2 min-[1440px]:order-2 min-[1440px]:w-auto'
    : 'order-3 flex w-full items-center gap-2';
  const navClass = !club
    ? 'flex min-w-0 flex-1 items-center justify-start gap-1.5 overflow-x-auto pb-0.5 min-[1440px]:flex-initial min-[1440px]:justify-center min-[1440px]:gap-1 min-[1440px]:pb-0'
    : 'flex min-w-0 flex-1 items-center justify-start gap-1.5 overflow-x-auto pb-0.5';
  const navPillBase = !club
    ? 'flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand sm:text-sm min-[1440px]:px-2.5'
    : 'flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand sm:text-sm';
  const rightClusterClass = !club
    ? 'order-2 flex items-center gap-2 min-[1440px]:order-3'
    : 'order-2 flex items-center gap-2';

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-surface/95 backdrop-blur-sm">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-center justify-between gap-3 py-3 sm:gap-4 min-[1440px]:gap-3">
          {/* Left: Brand / Club Title */}
          <div className="flex min-w-0 flex-col gap-0.5">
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
              <h1 className="truncate font-display text-lg font-bold leading-none tracking-tight text-primary sm:text-2xl">
                {title}
              </h1>
            </div>
            <p className="hidden min-[400px]:block truncate text-xs text-muted sm:text-sm">{subtitle}</p>
          </div>

          {/* Center: Global Navigation with clear labels */}
          <div className={navWrapClass}>
            <nav aria-label="Main navigation" className={navClass}>
              <Link
                href="/"
                className={`${navPillBase} ${
                  isGlobalActive('/')
                    ? 'border-brand/40 bg-brand-soft text-brand'
                    : 'border-border bg-bg-secondary text-primary hover:bg-brand-soft hover:text-brand'
                }`}
              >
                <img
                  aria-hidden
                  src={`${BASE_PATH}/epl-logo.svg`}
                  width={18}
                  height={8}
                  alt=""
                  className="epl-logo inline-block shrink-0 object-contain"
                />
                <span>{t('app.home')}</span>
              </Link>

              <Link
                href="/europe/"
                className={`${navPillBase} ${
                  isGlobalActive('/europe/')
                    ? 'border-brand/40 bg-brand-soft text-brand'
                    : 'border-border bg-bg-secondary text-primary hover:bg-brand-soft hover:text-brand'
                }`}
              >
                <Globe size={15} className="shrink-0" />
                <span>{t('app.europe')}</span>
              </Link>

              <Link
                href="/insights/"
                className={`${navPillBase} ${
                  isGlobalActive('/insights/')
                    ? 'border-brand/40 bg-brand-soft text-brand'
                    : 'border-border bg-bg-secondary text-primary hover:bg-brand-soft hover:text-brand'
                }`}
              >
                <Newspaper size={15} className="shrink-0" />
                <span>{t('app.insights')}</span>
              </Link>

              <Link
                href="/players-compare/"
                className={`${navPillBase} ${
                  isGlobalActive('/players-compare/')
                    ? 'border-brand/40 bg-brand-soft text-brand'
                    : 'border-border bg-bg-secondary text-primary hover:bg-brand-soft hover:text-brand'
                }`}
              >
                <Users size={15} className="shrink-0" />
                <span>{t('app.comparePlayers')}</span>
              </Link>

              <Link
                href="/clubs-compare/"
                className={`${navPillBase} ${
                  isGlobalActive('/clubs-compare/')
                    ? 'border-brand/40 bg-brand-soft text-brand'
                    : 'border-border bg-bg-secondary text-primary hover:bg-brand-soft hover:text-brand'
                }`}
              >
                <ArrowLeftRight size={15} className="shrink-0" />
                <span>{t('app.compareClubs')}</span>
              </Link>

              <Link
                href="/tactical-board/"
                className={`${navPillBase} ${
                  isGlobalActive('/tactical-board/')
                    ? 'border-brand/40 bg-brand-soft text-brand'
                    : 'border-border bg-bg-secondary text-primary hover:bg-brand-soft hover:text-brand'
                }`}
              >
                <ClipboardList size={15} className="shrink-0" />
                <span>{t('app.tacticalBoard')}</span>
              </Link>

              <Link
                href="/analyst/"
                className={`${navPillBase} ${
                  isGlobalActive('/analyst/')
                    ? 'border-brand/40 bg-brand-soft text-brand'
                    : 'border-border bg-bg-secondary text-primary hover:bg-brand-soft hover:text-brand'
                }`}
              >
                <ChartColumn size={15} className="shrink-0" />
                <span>{t('app.analyst')}</span>
              </Link>
            </nav>

            <span aria-hidden className="h-4 w-px shrink-0 bg-border sm:hidden" />
            <LaLigaSwitchLink
              label={t('app.laLiga')}
              ariaLabel={t('app.laLigaSwitch')}
              className="inline-flex px-2.5 py-1.5 text-xs sm:hidden"
              iconSize={13}
            />
          </div>

          {/* Right: League Switch + Club Switcher + Lang + Theme */}
          <div className={rightClusterClass}>
            <LaLigaSwitchLink
              label={t('app.laLiga')}
              ariaLabel={t('app.laLigaSwitch')}
              className="hidden h-9 px-3 text-sm sm:inline-flex"
              iconSize={14}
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

            <div className="flex items-center rounded-full bg-bg-secondary p-1">
              <button
                type="button"
                onClick={() => setLang('th')}
                className={`rounded-full px-3 py-1 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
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
                className={`rounded-full px-3 py-1 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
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
              className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-bg-secondary text-primary transition-colors hover:bg-brand-soft hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
              aria-label={theme === 'dark' ? t('theme.light') : t('theme.dark')}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </div>

        {club && (
          <nav className="flex items-center gap-2 overflow-x-auto pb-3">
            {SUBNAV.filter(({ key }) => key !== 'managers' || hasManagers).map(
              ({ sub, key }) => {
                const href = sub ? `${base}/${sub}/` : `${base}/`;
                const active = isActive(sub);
                return (
                  <Link
                    key={key}
                    href={href}
                    className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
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
        )}
      </div>
    </header>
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
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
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
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 items-center gap-1.5 rounded-full border border-border bg-bg-secondary px-3 text-sm text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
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
        <ChevronDown size={14} className="shrink-0 text-muted" />
      </button>
      {open && (
        <ul
          role="listbox"
          className="absolute right-0 z-50 mt-1 max-h-80 w-56 overflow-y-auto rounded-xl border border-border bg-surface py-1 shadow-lg"
        >
          {clubs.map((c) => (
            <li key={c.slug}>
              <button
                type="button"
                role="option"
                aria-selected={c.slug === club.slug}
                onClick={() => {
                  setOpen(false);
                  router.push(
                    `/${c.slug}/${subpath}`.replace(/\/$/, '') || `/${c.slug}/`
                  );
                }}
                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-bg-secondary ${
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
