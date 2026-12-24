import { Env, json, str } from './_shared';

const TYPES = new Set(['bug', 'idea', 'other']);
const IMG_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};
const MAX_IMG_BYTES = 5 * 1024 * 1024;

// Lightweight per-IP rate limit (5 feedback submissions per hour) via edge Cache.
const RATE_MAX = 5;
const RATE_WINDOW_SEC = 60 * 60;
const edgeCache = () => (caches as unknown as { default: Cache }).default;
const rateKey = (request: Request) =>
  new Request(
    `https://feedback-guard.internal/${encodeURIComponent(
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
        headers: { 'Cache-Control': `max-age=${RATE_WINDOW_SEC}` },
      }),
    );
  } catch {
    /* cache unavailable (e.g. local dev) */
  }
}

/** Detect PNG, JPEG, WebP, or GIF from magic bytes (never trust client MIME alone). */
function detectImageMime(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // GIF: GIF87a or GIF89a
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return 'image/gif';
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const count = await rateCount(request);
  if (count >= RATE_MAX) {
    return json({ error: 'too many requests — please try again later' }, 429);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ error: 'multipart form required' }, 400);
  }

  const message = str(form.get('message'));
  if (!message) return json({ error: 'message required' }, 400);

  const type = TYPES.has(String(form.get('type'))) ? String(form.get('type')) : 'other';
  const contact = str(form.get('contact'), 200);
  const page = str(form.get('page'), 300);
  const ua = str(request.headers.get('user-agent'), 300);

  let imageKey: string | null = null;
  const image = form.get('image');
  if (image && typeof image === 'object' && 'arrayBuffer' in image) {
    const file = image as File;
    if (file.size > MAX_IMG_BYTES) return json({ error: 'image too large' }, 400);
    const buf = await file.arrayBuffer();
    const detected = detectImageMime(new Uint8Array(buf));
    if (!detected || !IMG_EXT[detected]) {
      return json({ error: 'invalid image format (PNG, JPEG, WebP, or GIF only)' }, 400);
    }
    imageKey = `fb-${crypto.randomUUID()}.${IMG_EXT[detected]}`;
    await env.IMG.put(imageKey, buf, {
      metadata: { contentType: detected },
    });
  }

  try {
    await env.DB.prepare(
      'INSERT INTO feedback (type, message, contact, page, ua, image) VALUES (?, ?, ?, ?, ?, ?)',
    )
      .bind(type, message, contact, page, ua, imageKey)
      .run();
  } catch {
    if (imageKey) {
      await env.IMG.delete(imageKey).catch(() => {});
    }
    return json({ error: 'failed to save feedback' }, 500);
  }

  await bumpRate(request, count);
  return json({ ok: true }, 201);
};
