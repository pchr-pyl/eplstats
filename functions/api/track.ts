import {
  API_SECURITY_HEADERS,
  Env,
  isAllowedOrigin,
  json,
  readJson,
  sha256Hex,
  str,
  thaiDate,
  visitorSalt,
} from './_shared';

const BOT_RE = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit/i;

// Lightweight per-IP rate limit (60 pageview beacons per minute) via edge Cache.
const TRACK_RATE_MAX = 60;
const TRACK_RATE_WINDOW_SEC = 60;
const edgeCache = () => (caches as unknown as { default: Cache }).default;
const rateKey = (request: Request) =>
  new Request(
    `https://track-guard.internal/${encodeURIComponent(
      request.headers.get('cf-connecting-ip') ?? 'unknown',
    )}`,
  );

async function rateCount(request: Request): Promise<number> {
  try {
    const hit = await edgeCache().match(rateKey(request));
    return hit ? Number(await hit.text()) || 0 : 0;
  } catch {
    return 0;
  }
}

async function bumpRate(request: Request, current: number): Promise<void> {
  try {
    await edgeCache().put(
      rateKey(request),
      new Response(String(current + 1), {
        headers: { 'Cache-Control': `max-age=${TRACK_RATE_WINDOW_SEC}` },
      }),
    );
  } catch {
    /* cache unavailable (e.g. local dev) */
  }
}

function deviceOf(ua: string): string {
  if (BOT_RE.test(ua)) return 'bot';
  if (/ipad|tablet/i.test(ua) || (/android/i.test(ua) && !/mobi/i.test(ua))) return 'tablet';
  if (/mobi|iphone|android/i.test(ua)) return 'mobile';
  return 'desktop';
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
  if (!isAllowedOrigin(request)) {
    return json({ error: 'forbidden origin' }, 403);
  }

  const count = await rateCount(request);
  if (count >= TRACK_RATE_MAX) {
    return json({ error: 'too many requests' }, 429);
  }

  const body = await readJson(request);
  const path = str(body?.path, 300);
  if (!path || path.startsWith('/api') || path.startsWith('/admin'))
    return new Response(null, { status: 204, headers: { ...API_SECURITY_HEADERS } });

  const club = str(body?.club, 60);
  const referrer = str(body?.referrer, 500);
  const ua = request.headers.get('user-agent') ?? '';
  const device = deviceOf(ua);
  const country = str(
    (request as unknown as { cf?: { country?: string } }).cf?.country,
    2,
  );
  const lang = body?.lang === 'th' || body?.lang === 'en' ? (body.lang as string) : null;
  const theme = body?.theme === 'light' || body?.theme === 'dark' ? (body.theme as string) : null;

  const ip = request.headers.get('cf-connecting-ip') ?? '';
  const salt = await visitorSalt(env);
  const hash = await sha256Hex(`${thaiDate()}|${ip}|${ua}|${salt}`);
  const visitor = hash.slice(0, 16);

  waitUntil(
    Promise.all([
      bumpRate(request, count),
      env.DB.prepare(
        'INSERT INTO pageviews (path, club, referrer, visitor, device, country, lang, theme) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      )
        .bind(path, club, referrer, visitor, device, country, lang, theme)
        .run()
        .catch(() => {}),
    ]),
  );
  return new Response(null, { status: 204, headers: { ...API_SECURITY_HEADERS } });
};
