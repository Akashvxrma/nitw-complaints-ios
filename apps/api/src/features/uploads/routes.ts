import { MAX_VIDEO_BYTES, presignRequestSchema, UnauthorizedError, ValidationError } from '@complaints/shared';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { createMiddleware } from 'hono/factory';
import { validator } from 'hono/validator';
import { requireAuth } from '../../shared/auth';
import { MEDIA_URL_TTL_S, verifyEvidenceSignature } from '../../shared/media-url';
import { userLimit } from '../../shared/rate-limit';
import type { AppEnv } from '../../shared/types';
import { parseInput } from '../../shared/validate';
import { loadViewer, type Viewer } from '../../shared/viewer';
import { contentRange } from './range';
import { presignUpload, readEvidence, storeUpload } from './service';

// Ten reports of three photos, plus retries.
const uploadRule = { limit: 60, windowS: 3600 };
const presignLimit = userLimit('presign', uploadRule);
const putLimit = userLimit('upload', uploadRule);
/** R2's free 10 GB is shared by everyone: one account must not be able to fill it in a day or two. */
export const UPLOADS_PER_DAY = 60;
const dailyPutLimit = userLimit('upload-day', { limit: UPLOADS_PER_DAY, windowS: 24 * 3600 });
const tooLarge = () => {
  throw new ValidationError('File is too large');
};

/**
 * Who is reading: the person a signed link was minted for (`?u=&exp=&sig=`, 15 min, bound to this key), or a bearer
 * token. A link that is present but bad is a 403, never a fallback. Either way the person is loaded from the database
 * and the file is checked against the hostel they live in or work for now.
 */
const evidenceViewer = createMiddleware<AppEnv & { Variables: { user: Viewer } }>(async (c, next) => {
  const { u, exp, sig } = c.req.query();
  const linked = u !== undefined || exp !== undefined || sig !== undefined;
  if (linked) await verifyEvidenceSignature(c.get('config'), c.req.param('key') ?? '', u ?? '', exp ?? '', sig ?? '');
  const id = linked ? u : c.get('userId');
  const user = id ? await loadViewer(c.get('config').DB, id) : null;
  if (!user) throw new UnauthorizedError();
  c.set('user', user);
  await next();
});

export const uploadRoutes = new Hono<AppEnv>()
  .post(
    '/api/uploads/presign',
    requireAuth,
    presignLimit,
    validator('json', (value) => parseInput(presignRequestSchema, value)),
    async (c) => c.json(await presignUpload(c.get('config'), c.get('user'), c.req.valid('json')), 200),
  )
  .put('/api/uploads/object', requireAuth, putLimit, dailyPutLimit, bodyLimit({ maxSize: MAX_VIDEO_BYTES, onError: tooLarge }), async (c) => {
    const stored = await storeUpload(c.get('config'), c.get('user').id, c.req.header('X-Upload-Token'), await c.req.arrayBuffer());
    return c.json(stored, 201);
  })
  .get('/api/evidence/:key', evidenceViewer, async (c) => {
    const config = c.get('config');
    const read = await readEvidence(config, c.get('user'), c.req.param('key'), { range: c.req.header('Range'), ifNoneMatch: c.req.header('If-None-Match') });
    const headers = new Headers({
      'Accept-Ranges': 'bytes',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'X-Content-Type-Options': 'nosniff',
      // Never in a shared cache, and no longer than the link that fetched it.
      'Cache-Control': `private, max-age=${MEDIA_URL_TTL_S}`,
    });
    if (read.kind === 'unsatisfiable') {
      headers.set('Content-Range', `bytes */${read.size}`);
      return new Response(null, { status: 416, headers });
    }
    if (read.kind === 'not-modified') {
      headers.set('ETag', read.etag);
      return new Response(null, { status: 304, headers });
    }
    const { object, range } = read;
    headers.set('Content-Type', object.httpMetadata?.contentType ?? 'application/octet-stream');
    headers.set('ETag', object.httpEtag);
    headers.set('Content-Length', String(range ? range.length : object.size));
    if (range) headers.set('Content-Range', contentRange(range, object.size));
    return new Response(object.body as unknown as ReadableStream, { status: range ? 206 : 200, headers });
  });
