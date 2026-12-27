// Blocker 5: role and resolver-scope assignment, in-app (/api/admin/users) and by the grant-role bootstrap.
import type { D1Database } from '@cloudflare/workers-types';
import type { AdminUser } from '@complaints/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bootstrapStatements, grantArgsSchema, parseFlags } from '../../scripts/grant-role-sql';
import { inline, recordingD1 } from '../../scripts/sql-render';
import { upsertUser } from '../features/auth/repository';
import { emailHash } from '../shared/escrow';
import { createTestDb } from './d1';
import { testSecrets } from './env';
import { makeEnv, makeUser, row, type TestUser } from './lifecycle-helpers';
import { call, type Env } from './report-helpers';

let test: Awaited<ReturnType<typeof createTestDb>>;
let env: Env;
let admin: TestUser;
let resolver: TestUser;
let student: TestUser;
beforeAll(async () => {
  test = await createTestDb();
  env = makeEnv(test.db);
  [admin, resolver, student] = await Promise.all([makeUser(env, 'ADMIN'), makeUser(env, 'RESOLVER', { hostels: ['K18'], categories: ['WATER_SUPPLY'] }), makeUser(env, 'STUDENT')]);
});
afterAll(() => test.dispose());

const patchRole = (token: string, id: string, json: unknown) => call(env, token, 'PATCH', `/api/admin/users/${id}/role`, { json });
const grants = (db: D1Database, userId: string) => db.prepare('SELECT * FROM role_grants WHERE user_id = ? ORDER BY created_at').bind(userId).all();
const scope = { role: 'RESOLVER', assignedHostels: ['MEGA', 'K18', 'MEGA'], assignedCategories: ['ELECTRICAL'], note: 'new desk' };

describe('/api/admin/users (RBAC)', () => {
  it('refuses everyone but ADMIN', async () => {
    expect((await call(env, null, 'GET', '/api/admin/users?q=Test')).status).toBe(401);
    for (const user of [student, resolver]) {
      expect((await call(env, user.token, 'GET', '/api/admin/users?q=Test')).status).toBe(403);
      expect((await patchRole(user.token, student.id, scope)).status).toBe(403);
    }
    expect((await row(test.db, 'SELECT role FROM users WHERE id = ?', student.id))).toEqual({ role: 'STUDENT' });
  });

  it('searches names (LIKE escaped) and full addresses by keyed hash only', async () => {
    const res = await call(env, admin.token, 'GET', `/api/admin/users?q=${encodeURIComponent(student.name)}`);
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    expect(((await res.json()) as { users: AdminUser[] }).users.map((u) => u.id)).toEqual([student.id]);
    const wildcard = (await (await call(env, admin.token, 'GET', '/api/admin/users?q=%25%25')).json()) as { users: AdminUser[] };
    expect(wildcard.users).toEqual([]);
    const hash = await emailHash('jdoe@nitw.ac.in', testSecrets.ESCROW_ENCRYPTION_KEY);
    await upsertUser(test.db, { emailDomain: 'nitw.ac.in', emailHash: hash, displayName: 'J Doe', role: 'STAFF' });
    const found = (await (await call(env, admin.token, 'GET', '/api/admin/users?q=JDOE@nitw.ac.in')).json()) as { users: AdminUser[] };
    expect(found.users).toHaveLength(1);
    expect(JSON.stringify(found)).not.toMatch(/jdoe|email_hash/i);
  });

  it('assigns resolver scopes cleanly and records an append-only grant', async () => {
    const res = await patchRole(admin.token, student.id, scope);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { user: AdminUser }).user).toMatchObject({ role: 'RESOLVER', assignedHostels: ['MEGA', 'K18'], assignedCategories: ['ELECTRICAL'] });
    const [grant] = (await grants(test.db, student.id)).results as Record<string, unknown>[];
    expect(grant).toMatchObject({ actor_user_id: admin.id, from_role: 'STUDENT', to_role: 'RESOLVER', note: 'new desk' });
    await expect(test.db.prepare('DELETE FROM role_grants').run()).rejects.toThrow(/append-only/);
    await expect(test.db.prepare("UPDATE role_grants SET to_role = 'STUDENT'").run()).rejects.toThrow(/append-only/);

    // Back to a non-scoped role clears the scope.
    await patchRole(admin.token, student.id, { role: 'STUDENT' });
    expect(await row(test.db, 'SELECT role, assigned_hostels AS z, assigned_categories AS c FROM users WHERE id = ?', student.id)).toEqual({ role: 'STUDENT', z: '[]', c: '[]' });
  });

  it('validates scopes and refuses any change to your own role, and unknown users', async () => {
    expect((await patchRole(admin.token, student.id, { role: 'RESOLVER' })).status).toBe(422);
    expect((await patchRole(admin.token, student.id, { role: 'STUDENT', assignedHostels: ['MEGA'] })).status).toBe(422);
    expect((await patchRole(admin.token, student.id, { ...scope, assignedHostels: ['NOPE'] })).status).toBe(422);
    expect((await patchRole(admin.token, admin.id, { role: 'STUDENT' })).status).toBe(409);
    expect((await patchRole(admin.token, admin.id, { role: 'ADMIN', note: 'again' })).status).toBe(409);
    expect((await patchRole(admin.token, crypto.randomUUID(), { role: 'STUDENT' })).status).toBe(404);
    expect((await patchRole(admin.token, 'not-a-uuid', { role: 'STUDENT' })).status).toBe(422);
  });
});

describe('pnpm admin:grant-role', () => {
  const key = testSecrets.ESCROW_ENCRYPTION_KEY;
  const parse = (argv: string[]) => grantArgsSchema.safeParse(parseFlags(argv));

  it('validates arguments', () => {
    expect(parse(['--email', 'x@gmail.com', '--role', 'ADMIN']).success).toBe(false);
    expect(parse(['--email', 'a@nitw.ac.in', '--role', 'ROOT']).success).toBe(false);
    expect(parse(['--email', 'a@nitw.ac.in', '--role', 'RESOLVER']).success).toBe(false);
    expect(parse(['--email', 'a@nitw.ac.in', '--role', 'RESOLVER', '--hostels', 'K18', '--categories', 'WATER_SUPPLY', '--env', 'production']).data)
      .toMatchObject({ env: 'production', assignment: { assignedHostels: ['K18'], assignedCategories: ['WATER_SUPPLY'] } });
  });

  it('bootstraps the first admin before their first sign-in; sign-in then keeps the role', async () => {
    const args = parse(['--email', ' First.Admin@NITW.ac.in ', '--role', 'ADMIN']).data!;
    const hash = await emailHash('first.admin@nitw.ac.in', key);
    await test.db.batch(bootstrapStatements(test.db, args, hash, Date.now()));
    await test.db.batch(bootstrapStatements(test.db, args, hash, Date.now())); // re-run: no duplicate account
    const signedIn = await upsertUser(test.db, { emailDomain: 'nitw.ac.in', emailHash: await emailHash('first.admin@nitw.ac.in', key), displayName: 'First Admin', role: 'STAFF' });
    expect(signedIn).toMatchObject({ role: 'ADMIN', displayName: 'First Admin' });
    const audit = (await grants(test.db, signedIn.id)).results as Record<string, unknown>[];
    expect(audit).toHaveLength(2);
    expect(audit[0]).toMatchObject({ actor_user_id: null, from_role: 'STAFF', to_role: 'ADMIN' });
  });

  it('renders the same grant as SQL for the remote path, with only validated literals', async () => {
    const args = parse(['--email', 'res@student.nitw.ac.in', '--role', 'RESOLVER', '--hostels', 'MEGA', '--categories', 'WATER_SUPPLY']).data!;
    const hash = await emailHash(args.email, key);
    const { db } = recordingD1();
    const sql = (bootstrapStatements(db, args, hash, Date.now()) as unknown as { sql: string; params: [] }[]).map((s) => `${inline(s.sql, s.params)};`);
    expect(sql.join('\n')).not.toContain('res@student');
    for (const statement of sql) await test.db.prepare(statement).run();
    expect(await row(test.db, 'SELECT role, assigned_hostels AS z FROM users WHERE email_hash = ?', hash)).toEqual({ role: 'RESOLVER', z: '["MEGA"]' });
  });
});
