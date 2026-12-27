import { ForbiddenError, USER_ROLES, type UserRole } from '@complaints/shared';
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { app } from '../app';
import { optionalAuth, requireAuth, requireRole } from '../shared/auth';
import { onError } from '../shared/errors';
import { logger } from '../shared/logger';
import { config } from '../shared/middleware';
import type { AppEnv } from '../shared/types';
import { inStaffScope, type Viewer } from '../shared/viewer';
import { post } from './auth-helpers';
import { createTestDb } from './d1';
import { testSecrets } from './env';

vi.spyOn(logger, 'info').mockImplementation(() => {});
vi.spyOn(logger, 'error').mockImplementation(() => {});

let test: Awaited<ReturnType<typeof createTestDb>>;
const env = () => ({ DB: test.db, ENVIRONMENT: 'development', ALLOWED_ORIGINS: 'http://localhost:5173', DEV_AUTH_BYPASS: 'true', ...testSecrets });

const works = (hostel: string, category: string) =>
  createMiddleware<AppEnv & { Variables: { user: Viewer } }>(async (c, next) => {
    if (!inStaffScope(c.get('user'), hostel, category)) throw new ForbiddenError();
    await next();
  });
const guarded = new Hono<AppEnv>()
  .use(config, optionalAuth)
  .get('/fix/k18/water', requireAuth, works('K18', 'WATER_SUPPLY'), (c) => c.json({ ok: true }, 200))
  .get('/fix/mega/water', requireAuth, works('MEGA', 'WATER_SUPPLY'), (c) => c.json({ ok: true }, 200))
  .get('/fix/k18/wifi', requireAuth, works('K18', 'WIFI_NETWORK'), (c) => c.json({ ok: true }, 200))
  .get('/admin', requireAuth, requireRole('ADMIN'), (c) => c.json({ ok: true }, 200))
  .get('/run', requireAuth, requireRole('WARDEN', 'ADMIN'), (c) => c.json({ ok: true }, 200));
guarded.onError(onError);

const tokens: Partial<Record<UserRole, string>> = {};
const status = async (path: string, role?: UserRole) =>
  (await guarded.request(path, role ? { headers: { Authorization: `Bearer ${tokens[role]}` } } : {}, env())).status;

beforeAll(async () => {
  test = await createTestDb();
  for (const role of USER_ROLES) {
    const res = await app.request(post('/api/auth/dev-login', { json: { role } }), {}, env());
    tokens[role] = ((await res.json()) as { accessToken: string }).accessToken;
  }
});
afterAll(() => test.dispose());

describe('staff scope', () => {
  it('passes a resolver inside the assigned (hostel, category)', async () => {
    expect(await status('/fix/k18/water', 'RESOLVER')).toBe(200);
  });

  it.each(['/fix/mega/water', '/fix/k18/wifi'])('rejects a resolver outside scope: %s', async (path) => {
    expect(await status(path, 'RESOLVER')).toBe(403);
  });

  it('gives a warden every category of their hostel and nothing in the other', async () => {
    expect(await status('/fix/k18/water', 'WARDEN')).toBe(200);
    expect(await status('/fix/k18/wifi', 'WARDEN')).toBe(200);
    expect(await status('/fix/mega/water', 'WARDEN')).toBe(403);
  });

  it('lets admins bypass scope and blocks residents and unassigned staff', async () => {
    expect(await status('/fix/mega/water', 'ADMIN')).toBe(200);
    expect(await status('/fix/k18/water', 'STUDENT')).toBe(403);
    expect(await status('/fix/k18/water', 'STAFF')).toBe(403);
    expect(await status('/fix/k18/water')).toBe(401);
  });

  it('comes from the database, not the token', async () => {
    const setRole = (role: string) => test.db.prepare("UPDATE users SET role = ? WHERE email_hash = (SELECT email_hash FROM users WHERE role IN ('ADMIN', 'STAFF') AND display_name LIKE '%dmin%')").bind(role).run();
    expect((await setRole('STAFF')).meta.changes).toBe(1);
    expect(await status('/admin', 'ADMIN')).toBe(403);
    await setRole('ADMIN');
    expect(await status('/admin', 'ADMIN')).toBe(200);
  });
});

describe('requireRole', () => {
  it.each([
    ['ADMIN', 200],
    ['WARDEN', 403],
    ['RESOLVER', 403],
    ['STAFF', 403],
    ['STUDENT', 403],
  ] as const)('%s -> %i', async (role, expected) => {
    expect(await status('/admin', role)).toBe(expected);
  });
});
