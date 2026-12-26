/**
 * The one place that decides which crest image a club gets.
 * Clubs in the registry have /logos/{slug}.png. Opponents from outside it are
 * looked up by the name the data uses; without a match the caller shows a plain ring.
 */
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** Opponent name -> image path under /public. Empty until the shared mapping is published. */
const OPPONENTS: Record<string, string> = {};

export function crestSrc(slug: string | null | undefined, name?: string | null): string | null {
  if (slug) return `${BASE}/logos/${slug}.png`;
  const path = name ? OPPONENTS[name] : undefined;
  return path ? `${BASE}${path}` : null;
}
