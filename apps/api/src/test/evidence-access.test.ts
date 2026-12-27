// Evidence reads: byte ranges for <video> (iOS Safari), signed links, and who may follow them.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../shared/config';
import { logger } from '../shared/logger';
import { mediaUrl } from '../shared/media-url';
import { createTestDb } from './d1';
import { testSecrets } from './env';
import { fileIssue, makeEnv, makeUser, type TestUser } from './lifecycle-helpers';
import { call, FILES, upload } from './report-helpers';

vi.spyOn(logger, 'info').mockImplementation(() => {});
vi.spyOn(logger, 'error').mockImplementation(() => {});

let test: Awaited<ReturnType<typeof createTestDb>>;
let env: ReturnType<typeof makeEnv>;
let user: TestUser;
let key: string;
const size = FILES.mp4.length;
/** As the uploader, unless told otherwise. */
const get = (path: string, headers: Record<string, string> = {}, token: string | null = user.token) => call(env, token, 'GET', path, { headers });
const bytes = async (res: Response) => new Uint8Array(await res.arrayBuffer());

beforeAll(async () => {
  test = await createTestDb();
  env = makeEnv(test.db);
  user = await makeUser(env, 'STUDENT');
  key = (await upload(env, user.token, 'video/mp4', FILES.mp4)).storageKey;
});
afterAll(() => test.dispose());

describe('GET /api/evidence/:key byte ranges', () => {
  it('advertises ranges on a full 200', async () => {
    const res = await get(`/api/evidence/${key}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('Accept-Ranges')).toBe('bytes');
    expect(res.headers.get('Content-Length')).toBe(String(size));
  });

  it.each([
    ['bytes=0-1', 0, 2],
    ['bytes=4-11', 4, 8],
    ['bytes=-10', size - 10, 10],
    [`bytes=${size - 2}-`, size - 2, 2],
    [`bytes=10-${size + 500}`, 10, size - 10],
  ])('%s -> 206 with the exact slice', async (range, offset, length) => {
    const res = await get(`/api/evidence/${key}`, { Range: range });
    expect(res.status).toBe(206);
    expect(res.headers.get('Content-Range')).toBe(`bytes ${offset}-${offset + length - 1}/${size}`);
    expect(res.headers.get('Content-Length')).toBe(String(length));
    expect([...(await bytes(res))]).toEqual([...FILES.mp4.slice(offset, offset + length)]);
  });

  it('answers 416 for a range past the end, and ignores malformed or multi-ranges', async () => {
    const res = await get(`/api/evidence/${key}`, { Range: `bytes=${size}-` });
    expect(res.status).toBe(416);
    expect(res.headers.get('Content-Range')).toBe(`bytes */${size}`);
    expect((await get(`/api/evidence/${key}`, { Range: 'bytes=0-1,4-5' })).status).toBe(200);
    expect((await get(`/api/evidence/${key}`, { Range: 'items=0-1' })).status).toBe(200);
  });
});

describe('GET /api/evidence/:key revalidation', () => {
  const path = () => `/api/evidence/${key}`;

  it('answers 304 without a body when the ETag still matches', async () => {
    const etag = (await get(path())).headers.get('ETag')!;
    for (const header of [etag, `W/${etag}`, `"other", ${etag}`, '*']) {
      const res = await get(path(), { 'If-None-Match': header, Range: 'bytes=0-1' });
      expect(res.status).toBe(304);
      expect(res.headers.get('ETag')).toBe(etag);
      expect(res.headers.get('Cache-Control')).toBe('private, max-age=900');
      expect((await bytes(res)).length).toBe(0);
    }
    expect((await get(path(), { 'If-None-Match': '"other"' })).status).toBe(200);
    expect((await get(path(), { 'If-None-Match': '"other"', Range: 'bytes=0-1' })).status).toBe(206);
  });

  it('checks access, takedown and scan copies first', async () => {
    const any = { 'If-None-Match': '*' };
    expect((await get(path(), any, null)).status).toBe(401);
    const rejected = (await upload(env, user.token, 'image/webp', FILES.webp)).storageKey;
    const publicId = await fileIssue(env, user, { title: 'Taken down', media: [{ storageKey: rejected }] });
    expect((await get(`/api/evidence/${rejected}`, any)).status).toBe(304);
    await test.db.prepare("UPDATE issues SET moderation_state = 'rejected' WHERE public_id = ?").bind(publicId).run();
    expect((await get(`/api/evidence/${rejected}`, any)).status).toBe(404);
    const scan = `${crypto.randomUUID()}.webp`;
    await testSecrets.MEDIA_BUCKET.put(scan, FILES.webp, { customMetadata: { phase: 'AI_SCAN' } });
    expect((await get(`/api/evidence/${scan}`, any)).status).toBe(404);
  });
});

describe('signed links', () => {
  const link = (as = user, storageKey = key, now?: number) => mediaUrl(loadConfig(env), as.id, storageKey, now);

  it('replace the sign-in for the one person they were made for', async () => {
    expect((await get(`/api/evidence/${key}`, {}, null)).status).toBe(401);
    expect((await get(`/api/evidence/${key}`)).status).toBe(200);
    const signed = await link();
    expect(signed).toMatch(/\?u=[0-9a-f-]{36}&exp=\d+&sig=[A-Za-z0-9_-]{43}$/);
    expect((await get(signed, {}, null)).status).toBe(200);
    const ranged = await get(signed, { Range: 'bytes=0-1' }, null);
    expect(ranged.status).toBe(206);
    expect(ranged.headers.get('Cache-Control')).toBe('private, max-age=900');
  });

  it('are refused with 403 when forged, expired, over-long, moved or handed to someone else', async () => {
    const signed = await link();
    const sig = signed.split('sig=')[1]!;
    const forged = signed.replace(`sig=${sig}`, `sig=${(sig[0] === 'A' ? 'B' : 'A') + sig.slice(1)}`);
    const expired = await link(user, key, Date.now() - 3600_000);
    const tooLong = await link(user, key, Date.now() + 24 * 3600_000);
    const other = (await upload(env, user.token, 'image/webp', FILES.webp)).storageKey;
    const moved = signed.replace(key, other);
    const someoneElse = signed.replace(user.id, (await makeUser(env, 'STUDENT')).id);
    for (const path of [forged, expired, tooLong, moved, someoneElse, `/api/evidence/${key}?exp=1&sig=x`, `/api/evidence/${key}?sig=${sig}`, `/api/evidence/${key}?u=${user.id}`]) {
      expect((await get(path)).status, path).toBe(403);
    }
  });

  it('are minted on complaint reads and load without a token, for the hostel only', async () => {
    const { storageKey } = await upload(env, user.token, 'image/webp', FILES.webp);
    const publicId = await fileIssue(env, user, { category: 'WASHROOM', title: 'Broken tile', media: [{ storageKey }] });
    const [neighbour, stranger] = [await makeUser(env, 'STUDENT'), await makeUser(env, 'STUDENT', { room: 'MEGA-A-01-R1' })];
    const detail = (await (await call(env, neighbour.token, 'GET', `/api/issues/${publicId}`)).json()) as { evidence: { url: string; phase: string }[] };
    expect(detail.evidence[0]!.phase).toBe('BEFORE');
    const { url } = detail.evidence[0]!;
    expect((await get(url, {}, null)).status).toBe(200); // the <img> case: no Authorization header
    expect((await get(`/api/evidence/${storageKey}`, {}, stranger.token)).status).toBe(404);
    expect((await get(await link(stranger, storageKey), {}, null)).status).toBe(404);
    // The neighbour moves to the other hostel: a link still in date stops working at once.
    await test.db.prepare("UPDATE residences SET place_id = 'MEGA-A-01-R2' WHERE user_id = ?").bind(neighbour.id).run();
    expect((await get(url, {}, null)).status).toBe(404);
  });

  it('never open a draft upload to anyone but its uploader', async () => {
    for (const token of [(await makeUser(env, 'STUDENT')).token, (await makeUser(env, 'ADMIN')).token]) expect((await get(`/api/evidence/${key}`, {}, token)).status).toBe(404);
  });
});
