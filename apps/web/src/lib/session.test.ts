import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAuthFetch, sessionStore, setSession, signOutPending } from './session';
import { readWatchlist, watch } from './watchlist';

const user = { id: 'u1', displayName: 'Dev', role: 'STUDENT' as const, assignedHostels: [], assignedCategories: [], residence: null };
const BASE = 'http://api.test';
const json = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  setSession(null);
  vi.unstubAllGlobals();
});

describe('in-memory token', () => {
  it('is attached as a bearer header and never written to storage', async () => {
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', { setItem });
    vi.stubGlobal('sessionStorage', { setItem });
    setSession({ accessToken: 'tok-1', user });
    const fetchImpl = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(async () => json(200));
    await createAuthFetch(BASE, fetchImpl).authFetch(`${BASE}/api/feed`);
    expect(new Headers(fetchImpl.mock.calls[0]?.[1]?.headers).get('Authorization')).toBe('Bearer tok-1');
    expect(setItem).not.toHaveBeenCalled();
  });
});

describe('401 handling', () => {
  it('refreshes once for concurrent 401s, then retries each request once', async () => {
    setSession({ accessToken: 'expired', user });
    let refreshes = 0;
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/api/auth/refresh')) {
        refreshes += 1;
        expect(init?.credentials).toBe('include');
        return json(200, { accessToken: 'fresh', user });
      }
      return new Headers(init?.headers).get('Authorization') === 'Bearer fresh' ? json(200, { ok: true }) : json(401);
    });
    const { authFetch } = createAuthFetch(BASE, fetchImpl);
    const results = await Promise.all([authFetch(`${BASE}/api/a`), authFetch(`${BASE}/api/b`), authFetch(`${BASE}/api/c`)]);
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(refreshes).toBe(1);
    expect(fetchImpl).toHaveBeenCalledTimes(7); // 3 originals + 1 refresh + 3 retries
    expect(sessionStore.get().token).toBe('fresh');
  });

  it('gives up after a failed refresh and asks for sign-in', async () => {
    setSession({ accessToken: 'expired', user });
    const fetchImpl = vi.fn(async () => json(401));
    const res = await createAuthFetch(BASE, fetchImpl).authFetch(`${BASE}/api/feed`);
    expect(res.status).toBe(401);
    expect(fetchImpl).toHaveBeenCalledTimes(2); // original + refresh, no retry loop
    expect(sessionStore.get()).toMatchObject({ token: null, user: null, authRequired: true });
  });

  it('treats a 204 refresh (no cookie) as signed out', async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => (String(input).endsWith('/refresh') ? new Response(null, { status: 204 }) : json(401)));
    const { authFetch, refresh } = createAuthFetch(BASE, fetchImpl);
    expect(await refresh()).toBe(false);
    expect((await authFetch(`${BASE}/api/feed`)).status).toBe(401);
    expect(sessionStore.get()).toMatchObject({ ready: true, user: null, authRequired: true });
  });

  it.each([500, 503, 429])('stays signed in when the refresh answers %s', async (status) => {
    setSession({ accessToken: 'expired', user });
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => json(String(input).endsWith('/refresh') ? status : 401));
    await expect(createAuthFetch(BASE, fetchImpl).authFetch(`${BASE}/api/feed`)).rejects.toMatchObject({ status });
    expect(sessionStore.get()).toMatchObject({ user, authRequired: false });
  });

  it('finishes a sign-out the server never heard of, instead of restoring the session', async () => {
    const stored = new Map<string, string>();
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v), removeItem: (k: string) => stored.delete(k) } });
    signOutPending.set();
    let online = false;
    const fetchImpl = vi.fn<(input: RequestInfo | URL) => Promise<Response>>(async () => {
      if (!online) throw new TypeError('Failed to fetch');
      return json(200, { accessToken: 'fresh', user });
    });
    const { refresh } = createAuthFetch(BASE, fetchImpl);
    await expect(refresh()).rejects.toThrow('Failed to fetch');
    online = true;
    await expect(refresh()).resolves.toBe(false);
    expect(fetchImpl.mock.calls.map(([url]) => String(url))).toEqual([`${BASE}/api/auth/logout`, `${BASE}/api/auth/logout`]);
    expect(sessionStore.get().user).toBeNull();
    expect(signOutPending.get()).toBe(false);
  });

  it('never repeats a request in the name of someone who signed in meanwhile', async () => {
    setSession({ accessToken: 'expired', user });
    const other = { ...user, id: 'u2' };
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => (String(input).endsWith('/refresh') ? json(200, { accessToken: 'theirs', user: other }) : json(401)));
    const { authFetch, refresh } = createAuthFetch(BASE, fetchImpl);
    expect((await authFetch(`${BASE}/api/issues`, { method: 'POST' })).status).toBe(401);
    expect(fetchImpl).toHaveBeenCalledTimes(2); // original + refresh
    expect(sessionStore.get()).toMatchObject({ user: other, authRequired: false });

    // The same while it waits for a refresh already on its way.
    setSession({ accessToken: 'expired', user });
    const refreshing = refresh();
    await expect(authFetch(`${BASE}/api/issues`, { method: 'POST' })).rejects.toMatchObject({ status: 401 });
    await refreshing;
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('gives every request a time limit, and keeps the one it came with', async () => {
    const fetchImpl = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(async () => json(200));
    const { authFetch } = createAuthFetch(BASE, fetchImpl);
    const { signal } = new AbortController();
    await authFetch(`${BASE}/api/feed`);
    await authFetch(`${BASE}/api/feed`, { signal });
    expect(fetchImpl.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
    expect(fetchImpl.mock.calls[1]?.[1]?.signal).toBe(signal);
  });

  it('does not refresh on a 401 from an auth endpoint', async () => {
    const fetchImpl = vi.fn(async () => json(401));
    await createAuthFetch(BASE, fetchImpl).authFetch(`${BASE}/api/auth/google`, { method: 'POST' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sessionStore.get().authRequired).toBe(false);
  });
});

describe('anonymous watchlist (audit R16)', () => {
  const stored = new Map<string, string>();
  const stubStorage = () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => stored.get(k) ?? null,
        setItem: (k: string, v: string) => stored.set(k, v),
        removeItem: (k: string) => stored.delete(k),
      },
    });
    watch({ publicId: 'NITW-MEGA-000001', title: 'Anonymous report', kind: 'reported' });
  };
  /** An API call whose token has expired, followed by a refresh answering `status`. */
  const expire = async (status: number) => {
    setSession({ accessToken: 'expired', user });
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      if (!String(input).endsWith('/refresh')) return json(401);
      return status === 204 ? new Response(null, { status }) : json(status, { accessToken: 'fresh', user });
    });
    await createAuthFetch(BASE, fetchImpl).authFetch(`${BASE}/api/my-reports`).catch(() => undefined);
  };

  it.each([401, 204, 403])('is cleared when the expired session cannot be refreshed (%s)', async (status) => {
    stubStorage();
    expect(readWatchlist()).toHaveLength(1);
    await expire(status);
    expect(readWatchlist()).toEqual([]);
  });

  it.each([200, 500])('is kept when the refresh says %s (signed in again, or only a server fault)', async (status) => {
    stubStorage();
    await expire(status);
    expect(readWatchlist()).toHaveLength(1);
  });
});
