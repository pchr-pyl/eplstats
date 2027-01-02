import verified from '../../../data/match-highlights.json';

/**
 * Verified highlight videos, keyed by match id (`{ "ab12cd34": "https://www.youtube.com/watch?v=..." }`).
 * data/match-highlights.json is maintained by hand; no build or refresh script writes it.
 */
const VERIFIED: Record<string, string> = verified;

const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com']);

/** True only for an https address of a single YouTube video. */
export function isYouTubeVideo(value: unknown): value is string {
  if (typeof value !== 'string' || !URL.canParse(value)) return false;
  const u = new URL(value);
  if (u.protocol !== 'https:' || u.port || u.username || u.password) return false;
  if (u.hostname === 'youtu.be') return /^\/[\w-]+\/?$/.test(u.pathname);
  if (!HOSTS.has(u.hostname)) return false;
  return u.pathname === '/watch' ? /^[\w-]+$/.test(u.searchParams.get('v') ?? '') : /^\/(?:shorts|live)\/[\w-]+\/?$/.test(u.pathname);
}

/** The verified video for a match, or null when there is none or the entry is not a YouTube video. */
export function verifiedHighlight(id: string): string | null {
  const url = Object.hasOwn(VERIFIED, id) ? VERIFIED[id] : null;
  return isYouTubeVideo(url) ? url : null;
}

export function highlightSearch(words: string[]): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent([...words, 'highlights'].join(' '))}`;
}
