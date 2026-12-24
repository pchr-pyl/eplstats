import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getClubIndex, getManagers, getMatches, getSeasonRows } from '@/lib/data';
import { BASE_OG } from '@/lib/seo';
import { seasonShort } from '@/lib/stats';
import { ClubProvider } from '@/components/ClubProvider';
import { AppHeader } from '@/components/AppHeader';

export const dynamicParams = false;

type Rgb = [number, number, number];

function hexToRgb(hex: string): Rgb {
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return [218, 41, 28];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex([r, g, b]: Rgb): string {
  return `#${[r, g, b]
    .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
    .join('')}`;
}

function srgbToLinear(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function relLum(rgb: Rgb): number {
  return 0.2126 * srgbToLinear(rgb[0]) + 0.7152 * srgbToLinear(rgb[1]) + 0.0722 * srgbToLinear(rgb[2]);
}

function contrastRatio(a: Rgb, b: Rgb): number {
  const la = relLum(a);
  const lb = relLum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t, a[2] * (1 - t) + b[2] * t];
}

function clampContrast(hex: string, bgs: Rgb[], target: Rgb, minRatio = 4.6): string {
  const base = hexToRgb(hex);
  const ok = (rgb: Rgb) => bgs.every((bg) => contrastRatio(rgb, bg) >= minRatio);
  if (ok(base)) return rgbToHex(base);
  for (let i = 1; i <= 100; i += 1) {
    const candidate = mixRgb(base, target, i / 100);
    if (ok(candidate)) return rgbToHex(candidate);
  }
  return rgbToHex(target);
}

function inkForHex(hex: string): string {
  const rgb = hexToRgb(hex);
  const darkInk: Rgb = [17, 24, 39];
  const whiteInk: Rgb = [255, 255, 255];
  return contrastRatio(rgb, darkInk) >= contrastRatio(rgb, whiteInk) ? '#111827' : '#ffffff';
}

const LIGHT_SURFACE: Rgb = [255, 255, 255];
const LIGHT_BG_SEC: Rgb = [241, 242, 244];
const DARK_SURFACE: Rgb = [24, 19, 20];
const DARK_ELEV: Rgb = [32, 26, 28];
const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [255, 255, 255];

export function generateStaticParams() {
  return getClubIndex().map((c) => ({ club: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ club: string }>;
}): Promise<Metadata> {
  const { club } = await params;
  const entry = getClubIndex().find((c) => c.slug === club);
  if (!entry) return {};
  const title = `${entry.name} — Stats, xG, Wages & Managers`;
  const description = `${entry.name} Premier League analytics: season-by-season results, goals, xG/xGA, goalkeeping, squad wages, match logs and manager records since 2014.`;
  return {
    title: {
      default: title,
      template: '%s — EPL Stats',
    },
    description,
    alternates: { canonical: `/${club}/` },
    openGraph: { ...BASE_OG, title, description },
    icons: { icon: `/logos/${club}.png`, apple: `/logos/${club}.png` },
  };
}

export default async function ClubLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ club: string }>;
}) {
  const { club } = await params;
  const entry = getClubIndex().find((c) => c.slug === club);
  if (!entry) notFound();
  const stints = getManagers(club);
  const rows = getSeasonRows(club);
  const matches = getMatches(club);
  const hasManagers = stints.length > 0;

  const allRows = rows.filter((r) => r.competition === 'All Competitions');
  const sorted = [...allRows].sort((a, b) => a.season.localeCompare(b.season));
  const first = sorted[0]?.season ?? '';
  const last = sorted[sorted.length - 1]?.season ?? '';
  const seasonRange = first && last ? `${seasonShort(first)} – ${seasonShort(last)}` : '';

  const brandLight = entry.brandLight ?? entry.color;
  const brandDark = entry.brandDark ?? entry.color;
  const lightSoft = mixRgb(hexToRgb(brandLight), LIGHT_SURFACE, 0.9);
  const darkSoft = mixRgb(hexToRgb(brandDark), DARK_SURFACE, 0.8);
  const clubTextLight = clampContrast(brandLight, [LIGHT_SURFACE, LIGHT_BG_SEC, lightSoft], BLACK, 4.6);
  const clubTextDark = clampContrast(brandDark, [DARK_SURFACE, DARK_ELEV, darkSoft], WHITE, 4.6);
  const clubInkLight = inkForHex(brandLight);
  const clubInkDark = inkForHex(brandDark);

  return (
    <ClubProvider
      club={entry}
      clubs={getClubIndex()}
      hasManagers={hasManagers}
      rows={rows}
      matches={matches}
      stints={stints}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'SportsTeam',
            name: entry.name,
            sport: 'Soccer',
            url: `https://eplstats.pages.dev/${club}/`,
            logo: `https://eplstats.pages.dev/logos/${club}.png`,
            memberOf: {
              '@type': 'SportsLeague',
              name: 'Premier League',
            },
          }),
        }}
      />
      <div
        className="club-theme"
        style={
          {
            '--club-brand-light': brandLight,
            '--club-brand-dark': brandDark,
            '--club-text-light': clubTextLight,
            '--club-text-dark': clubTextDark,
            '--club-ink-light': clubInkLight,
            '--club-ink-dark': clubInkDark,
          } as React.CSSProperties
        }
        data-has-managers={hasManagers}
      >
        <div className="hero-glow relative flex min-h-screen flex-col bg-bg">
          <AppHeader seasonRange={seasonRange} />
          {children}
        </div>
      </div>
    </ClubProvider>
  );
}
