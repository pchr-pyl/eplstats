import opponents from '../../../data/opponent-crests.json';

/**
 * The one place that decides which crest image a club gets.
 * Clubs in the registry have /logos/{slug}.png. Opponents from outside it are
 * looked up by the name the data uses; without a match the caller shows a plain ring.
 */
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** Every opponent name used in the data -> file name in /public/logos, without the extension. */
const OPPONENTS: Record<string, string> = opponents;

export function crestSrc(slug: string | null | undefined, name?: string | null): string | null {
  const file = slug || (name ? OPPONENTS[name] : undefined);
  return file ? `${BASE}/logos/${file}.png` : null;
}
