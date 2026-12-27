import { ANONYMOUS_AUTHOR, PUBLIC_ID_PATTERN } from '@complaints/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { decryptIdentity } from '../shared/escrow';
import { logger } from '../shared/logger';
import { createTestDb } from './d1';
import { makeUser } from './lifecycle-helpers';
import { testSecrets } from './env';
import { call, FILES, MEGA_WASHROOM, report, signIn, upload, WASHROOM } from './report-helpers';

vi.spyOn(logger, 'info').mockImplementation(() => {});
vi.spyOn(logger, 'error').mockImplementation(() => {});

let test: Awaited<ReturnType<typeof createTestDb>>;
let student: Awaited<ReturnType<typeof signIn>>;
let mate: Awaited<ReturnType<typeof signIn>>;
const env = () => ({ DB: test.db, ENVIRONMENT: 'development', ALLOWED_ORIGINS: 'http://localhost:5173', DEV_AUTH_BYPASS: 'true', ...testSecrets });
const file = (as: string, json: unknown, e: Record<string, unknown> = env()) => call(e, as, 'POST', '/api/issues', { json });
const row = <T>(sql: string, ...args: unknown[]) => test.db.prepare(sql).bind(...args).first<T>();
/** Another resident, in the shape `signIn` gives. */
const resident = async (room?: string) => {
  const user = await makeUser(env(), 'STUDENT', { room });
  return { accessToken: user.token, user: { id: user.id } };
};
const created = async (res: Response) => {
  expect(res.status).toBe(201);
  return (await res.json()) as { publicId: string; evidence: string[] };
};

beforeAll(async () => {
  test = await createTestDb();
  student = await signIn(env(), 'STUDENT', true);
  mate = await resident();
});
afterAll(() => test.dispose());

describe('POST /api/issues', () => {
  it('requires sign-in', async () => {
    expect((await call(env(), null, 'POST', '/api/issues', { json: report() })).status).toBe(401);
  });

  it('rejects a place that is not in the registry', async () => {
    const res = await file(student.accessToken, report({ placeId: 'K18-A-03-W99' }));
    expect(res.status).toBe(422);
    expect(await res.text()).toContain('Unknown place');
  });

  it('takes shared places of the own hostel and the own room only', async () => {
    const own = await resident('K18-A-02-R4');
    expect((await file(own.accessToken, report({ placeId: MEGA_WASHROOM }))).status).toBe(403);
    expect((await file(own.accessToken, report({ placeId: 'K18-A-02-R5' }))).status).toBe(403);
    expect((await file(own.accessToken, report({ placeId: 'K18-A-02-R4' }))).status).toBe(201);
    const anonymous = await file(own.accessToken, report({ placeId: 'K18-A-02-R4', isPseudonymous: true }));
    expect(anonymous.status).toBe(422);
    expect(await anonymous.text()).toContain('cannot be anonymous');
  });

  it('refuses a closed place, and says why', async () => {
    const admin = await makeUser(env(), 'ADMIN');
    const cooler = 'K18-A-02-W1';
    const close = (active: boolean) => call(env(), admin.token, 'PATCH', `/api/admin/places/${cooler}`, { json: { label: null, beds: null, active } });
    expect((await close(false)).status).toBe(200);
    const res = await file(student.accessToken, report({ placeId: cooler }));
    expect(res.status).toBe(409);
    expect(await res.text()).toContain('closed');
    expect((await close(true)).status).toBe(200);
    expect((await file(student.accessToken, report({ placeId: cooler }))).status).toBe(201);
  });

  it('is for residents with a room', async () => {
    const roomless = await signIn(env(), 'STUDENT');
    const res = await file(roomless.accessToken, report());
    expect(res.status).toBe(403);
    expect(await res.text()).toContain('ROOM_REQUIRED');
    for (const role of ['STAFF', 'RESOLVER', 'WARDEN', 'ADMIN'] as const) {
      expect((await file((await signIn(env(), role)).accessToken, report())).status, role).toBe(403);
    }
  });

  it.each([
    ['a floor the building does not have', { placeId: 'K18-A-55-W1' }],
    ['a location sent by the client', { hostelCode: 'MEGA' }],
    ['a photo-required category without media', { category: 'WATER_SUPPLY' }],
    ['OTHER with short details', { category: 'OTHER', description: 'too short', media: [] }],
    ['someone else’s or a missing upload', { media: [{ storageKey: `${crypto.randomUUID()}.webp` }] }],
  ])('rejects %s', async (_name, overrides) => {
    expect((await file(student.accessToken, report(overrides))).status).toBe(422);
  });

  it('creates the issue, report, BEFORE evidence and CREATED history together', async () => {
    const { storageKey } = await upload(env(), student.accessToken, 'image/webp', FILES.webp);
    const body = report({ category: 'WATER_SUPPLY', spotNote: 'Second stall', media: [{ storageKey, width: 800, height: 600 }] });
    expect((await file(mate.accessToken, body)).status).toBe(422); // not the uploader
    const { publicId, evidence } = await created(await file(student.accessToken, body));
    expect(publicId).toMatch(PUBLIC_ID_PATTERN);
    expect(publicId).toContain('-K18-');
    expect(evidence).toHaveLength(1);
    expect(evidence[0]).toMatch(new RegExp(`^/api/evidence/${storageKey}\\?u=${student.user.id}&exp=\\d+&sig=`));
    const joined = await row<Record<string, unknown>>(
      `SELECT i.status, i.creator_user_id, i.place_id, i.hostel_code, i.block, i.floor, i.place_kind, i.spot_note, i.upvote_count, i.detail_count, r.kind, e.phase, e.media_type, h.event_type, h.to_status
       FROM issues i JOIN issue_reports r ON r.issue_id = i.id JOIN evidence_media e ON e.issue_id = i.id
       JOIN status_history h ON h.issue_id = i.id WHERE i.public_id = ?`,
      publicId,
    );
    expect(joined).toEqual({
      status: 'Open', creator_user_id: student.user.id, place_id: WASHROOM, hostel_code: 'K18', block: 'A', floor: 3,
      place_kind: 'WASHROOM', spot_note: 'Second stall', upvote_count: 1, detail_count: 0,
      kind: 'initial_report', phase: 'BEFORE', media_type: 'image/webp', event_type: 'CREATED', to_status: 'Open',
    });
    // Replaying the same draft returns the first issue; the upload cannot back a second one.
    expect((await created(await file(student.accessToken, body))).publicId).toBe(publicId);
    expect((await file(student.accessToken, { ...body, draftId: crypto.randomUUID() })).status).toBe(422);
  });

  it('escrows a pseudonymous reporter and other residents’ reads reveal no identity', async () => {
    const { publicId } = await created(await file(mate.accessToken, report({ isPseudonymous: true, title: 'Hidden reporter' })));
    const issue = await row<{ creator_user_id: string | null; reporter_hmac: string; id: string }>('SELECT * FROM issues WHERE public_id = ?', publicId);
    expect(issue!.creator_user_id).toBeNull();
    const escrow = await row<{ encrypted_user_id: string }>('SELECT * FROM reporter_identity_escrow WHERE reporter_hmac = ?', issue!.reporter_hmac);
    await expect(decryptIdentity(escrow!.encrypted_user_id, issue!.reporter_hmac, testSecrets.ESCROW_ENCRYPTION_KEY)).resolves.toBe(mate.user.id);
    // Bookkeeping rows use other pseudonyms, so they cannot be joined to the reporter.
    expect(await row('SELECT key FROM rate_limit_hits WHERE instr(key, ?) > 0', issue!.reporter_hmac)).toBeNull();
    const history = await row<{ actor_label: string; actor_role: string | null }>('SELECT * FROM status_history WHERE issue_id = ?', issue!.id);
    expect(history).toMatchObject({ actor_label: ANONYMOUS_AUTHOR, actor_role: null });

    const feed = await (await call(env(), student.accessToken, 'GET', '/api/feed?sort=new')).text();
    expect(feed).toContain(publicId);
    for (const secret of [mate.user.id, issue!.reporter_hmac, 'creatorUserId', 'creator_user_id']) expect(feed).not.toContain(secret);
  });

  it('demands a Turnstile token outside the dev bypass', async () => {
    const strict = { ...env(), ENVIRONMENT: 'staging', DEV_AUTH_BYPASS: 'false' };
    expect((await file(student.accessToken, report(), strict)).status).toBe(403);
  });

  it('allows 10 new issues per user per 24h, then 429', async () => {
    const busy = await resident();
    for (let i = 0; i < 10; i++) expect((await file(busy.accessToken, report())).status).toBe(201);
    const res = await file(busy.accessToken, report());
    expect(res.status).toBe(429);
    expect(await res.text()).toContain('RATE_LIMITED');
    // The window slides: once the first hits are a day old, filing works again.
    await test.db.prepare('UPDATE rate_limit_hits SET at = at - ?').bind(24 * 3600 * 1000).run();
    expect((await file(busy.accessToken, report())).status).toBe(201);
  });
});
