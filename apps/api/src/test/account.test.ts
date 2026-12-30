// Deleting an account: the name goes everywhere, the hostel's record stays, and neither rule nor suspension is escaped.
import { FORMER_RESIDENT, type IssueDetail, type SessionResponse } from '@complaints/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { app } from '../app';
import { CLOSED_HASH_DAYS, forgetClosedAccounts } from '../features/account/repository';
import { logger } from '../shared/logger';
import { googleSigner, post, refreshCookie } from './auth-helpers';
import { fileIssue, makeUser, row, type TestUser } from './lifecycle-helpers';
import { all } from './part5-helpers';
import { corroborate, detail, setup6, type World6 } from './part6-helpers';
import { call, signIn as devSignIn } from './report-helpers';

vi.spyOn(logger, 'info').mockImplementation(() => {});
vi.spyOn(logger, 'error').mockImplementation(() => {});

let w: World6;
let sign: Awaited<ReturnType<typeof googleSigner>>;
beforeAll(async () => {
  w = await setup6();
  sign = await googleSigner();
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await w.test.dispose();
});

const remove = (token: string | null) => call(w.env, token, 'DELETE', '/api/account');
const signIn = async (name: string, email: string) => {
  const res = await app.request(post('/api/auth/google', { json: { idToken: await sign({ email, hd: 'student.nitw.ac.in', name }), turnstileToken: 'human' } }), {}, w.env);
  return { ...((await res.json()) as SessionResponse), cookie: refreshCookie(res) };
};
const register = (token: string, placeId: string) => call(w.env, token, 'POST', '/api/residence', { json: { placeId } });

describe('DELETE /api/account', () => {
  it('ends the session and the room, and takes the name off everything they wrote', async () => {
    const email = 'leaver@student.nitw.ac.in';
    const me = await signIn('Meera Leaver', email);
    expect((await register(me.accessToken, 'K18-A-05-R1')).status).toBe(201);
    const leaver: TestUser = { id: me.user.id, token: me.accessToken, name: 'Meera Leaver', room: 'K18-A-05-R1' };
    const mine = await fileIssue(w.env, leaver);
    const other = await fileIssue(w.env, await w.student());
    expect((await corroborate(w, leaver, other)).status).toBe(201);
    expect(JSON.stringify(await detail(w, mine, w.admin.token))).toContain('Meera Leaver');

    expect((await remove(me.accessToken)).status).toBe(200);

    for (const id of [mine, other]) {
      const after: IssueDetail = await detail(w, id, w.admin.token);
      expect(JSON.stringify(after)).not.toContain('Meera');
      expect(JSON.stringify(after)).toContain(FORMER_RESIDENT);
    }
    expect((await call(w.env, me.accessToken, 'GET', '/api/auth/me')).status).toBe(401);
    expect((await app.request(post('/api/auth/refresh', { cookie: me.cookie }), {}, w.env)).status).toBe(401);
    expect(await row(w.test.db, 'SELECT 1 FROM residences WHERE user_id = ?', me.user.id)).toBeFalsy();
    expect(await all(w.test.db, 'SELECT id FROM notifications WHERE user_id = ?', me.user.id)).toEqual([]);
    const search = await call(w.env, w.admin.token, 'GET', `/api/admin/users?q=${encodeURIComponent('Former')}`);
    expect(await search.text()).not.toContain(me.user.id);

    // Signing in again is the same account: the one registration it had stays used.
    const back = await signIn('Meera Leaver', email);
    expect(back.user).toMatchObject({ id: me.user.id, residence: null, movedOut: true });
    const again = await register(back.accessToken, 'K18-A-05-R2');
    expect(again.status).toBe(403);
    expect(await again.text()).toContain('ROOM_CHANGE_USED');
  });

  it('is refused signed out and to people who act for the hostel, but not to someone suspended', async () => {
    expect((await remove(null)).status).toBe(401);
    for (const role of ['RESOLVER', 'WARDEN', 'ADMIN'] as const) expect((await remove((await makeUser(w.env, role)).token)).status, role).toBe(409);
    const suspended = await w.student();
    await w.test.db.prepare('UPDATE users SET is_suspended_until = ? WHERE id = ?').bind(Date.now() + 1e9, suspended.id).run();
    expect((await remove(suspended.token)).status).toBe(200);
  });

  it('gives the sample resident of a demonstration a room again', async () => {
    const first = await devSignIn(w.env, 'STUDENT', true);
    expect((await remove(first.accessToken)).status).toBe(200);
    const again = (await (await call(w.env, (await devSignIn(w.env, 'STUDENT', true)).accessToken, 'GET', '/api/auth/me')).json()) as SessionResponse;
    expect(again.user.residence).toMatchObject({ placeId: 'K18-B-08-R20' });
  });

  it('forgets the address after a year, unless a suspension still runs', async () => {
    const [plain, suspended] = [await w.student(), await w.student()];
    for (const user of [plain, suspended]) expect((await remove(user.token)).status).toBe(200);
    const later = Date.now() + (CLOSED_HASH_DAYS + 1) * 86_400_000;
    await w.test.db.prepare('UPDATE users SET is_suspended_until = ? WHERE id = ?').bind(later + 1000, suspended.id).run();
    expect(await forgetClosedAccounts(w.test.db)).toBe(0);
    await forgetClosedAccounts(w.test.db, later);
    const hash = async (id: string) => (await row<{ h: string }>(w.test.db, 'SELECT email_hash AS h FROM users WHERE id = ?', id))!.h;
    expect(await hash(plain.id)).toBe(`closed:${plain.id}`);
    expect(await hash(suspended.id)).not.toMatch(/^closed:/);
  });
});
