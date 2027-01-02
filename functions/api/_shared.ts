// Shared helpers for Pages Functions. Files prefixed with _ are not routed.

export interface Env {
  DB: D1Database;
  IMG: KVNamespace;
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
  ADMIN_SECRET?: string;
  VISITOR_SALT?: string;
}

// Admin auth fails CLOSED: there are no default credentials. Set ADMIN_EMAIL,
// ADMIN_PASSWORD and ADMIN_SECRET (a random value different from the password)
// as Pages secrets, otherwise login is disabled (503) and every token is rejected.
const adminEmail = (env: Env) => env.ADMIN_EMAIL ?? '';
const adminPassword = (env: Env) => env.ADMIN_PASSWORD ?? '';
const signingSecret = (env: Env) => env.ADMIN_SECRET ?? '';

export function authConfigured(env: Env): boolean {
  const email = adminEmail(env);
  const password = adminPassword(env);
  const secret = signingSecret(env);
  return !!email && !!password && secret.length >= 16 && secret !== password;
}

export const API_SECURITY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
};

export function json(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { ...API_SECURITY_HEADERS },
  });
}

/** Compare via SHA-256 digests so timing does not leak length or prefix matches. */
async function safeEqual(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([sha256Hex(a), sha256Hex(b)]);
  let diff = 0;
  for (let i = 0; i < ha.length; i += 1) diff |= ha.charCodeAt(i) ^ hb.charCodeAt(i);
  return diff === 0;
}

export async function checkCredentials(
  env: Env,
  email: string,
  password: string,
): Promise<boolean> {
  if (!authConfigured(env)) return false;
  const [okEmail, okPassword] = await Promise.all([
    safeEqual(email, adminEmail(env)),
    safeEqual(password, adminPassword(env)),
  ]);
  return okEmail && okPassword;
}

// Best-effort brute-force guard: failed attempts per IP, kept in the edge Cache
// (per data centre, not global, and it needs no D1 migration). It slows guessing
// down; the real protection is a strong ADMIN_PASSWORD.
const LOGIN_MAX_FAILS = 5;
const LOGIN_WINDOW_SEC = 15 * 60;
const edgeCache = () => (caches as unknown as { default: Cache }).default;
const loginKey = (request: Request) =>
  new Request(
    `https://login-guard.internal/${encodeURIComponent(
      request.headers.get('cf-connecting-ip') ?? 'unknown',
    )}`,
  );

async function loginFails(request: Request): Promise<number> {
  try {
    const hit = await edgeCache().match(loginKey(request));
    return hit ? Number(await hit.text()) || 0 : 0;
  } catch {
    return 0;
  }
}

export async function loginBlocked(request: Request): Promise<boolean> {
  return (await loginFails(request)) >= LOGIN_MAX_FAILS;
}

export async function recordLoginFailure(request: Request): Promise<void> {
  try {
    await edgeCache().put(
      loginKey(request),
      new Response(String((await loginFails(request)) + 1), {
        headers: { 'Cache-Control': `max-age=${LOGIN_WINDOW_SEC}` },
      }),
    );
  } catch {
    /* cache unavailable (e.g. local dev) - skip rate limiting */
  }
}

export async function clearLoginFailures(request: Request): Promise<void> {
  try {
    await edgeCache().delete(loginKey(request));
  } catch {
    /* ignore */
  }
}

async function hmacHex(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export async function makeToken(env: Env): Promise<string> {
  const exp = String(Date.now() + TOKEN_TTL_MS);
  return `${exp}.${await hmacHex(signingSecret(env), exp)}`;
}

export async function checkAuth(request: Request, env: Env): Promise<boolean> {
  if (!authConfigured(env)) return false;
  const header = request.headers.get('authorization') ?? '';
  const token = header.replace(/^Bearer\s+/i, '');
  const [exp, sig] = token.split('.');
  if (!exp || !sig || !/^\d+$/.test(exp)) return false;
  if (Number(exp) < Date.now()) return false;
  const expected = await hmacHex(signingSecret(env), exp);
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1)
    diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const text = await request.text();
    if (!text) return null;
    const data = JSON.parse(text);
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function str(v: unknown, max = 4000): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s ? s.slice(0, max) : null;
}

/** Check whether an Origin or Referer URL belongs to this deployment. */
export function isAllowedOrigin(request: Request): boolean {
  const raw = request.headers.get('origin') ?? request.headers.get('referer');
  if (!raw) return false;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol === 'https:') {
    if (host === 'eplstats.pages.dev') return true;
    if (host.endsWith('.eplstats.pages.dev') && host.length > '.eplstats.pages.dev'.length) {
      return true;
    }
    return false;
  }
  // Allow localhost/127.0.0.1 only when the request itself targets localhost (local dev).
  const reqHost = new URL(request.url).hostname.toLowerCase();
  const isLocalReq = reqHost === 'localhost' || reqHost === '127.0.0.1';
  if (isLocalReq && (host === 'localhost' || host === '127.0.0.1')) {
    return true;
  }
  return false;
}

// Per-isolate fallback salt when neither VISITOR_SALT nor ADMIN_SECRET is set
// (e.g. local dev without secrets), avoiding a hardcoded static fallback.
let fallbackVisitorSalt: string | null = null;

/**
 * Salt for the daily visitor hash — never the raw IP.
 * Prefers a dedicated VISITOR_SALT secret; otherwise derives a domain-separated
 * salt from ADMIN_SECRET via HMAC-SHA256 so ADMIN_SECRET is never concatenated
 * directly into public hash inputs.
 */
export async function visitorSalt(env: Env): Promise<string> {
  if (env.VISITOR_SALT) return env.VISITOR_SALT;
  if (env.ADMIN_SECRET) {
    return hmacHex(env.ADMIN_SECRET, 'eplstats-visitor-salt-v1');
  }
  if (!fallbackVisitorSalt) {
    fallbackVisitorSalt = crypto.randomUUID();
  }
  return fallbackVisitorSalt;
}

/** YYYY-MM-DD in UTC+7 (site timezone). */
export function thaiDate(ms = Date.now()): string {
  return new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);
}

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
export { sha256Hex };
