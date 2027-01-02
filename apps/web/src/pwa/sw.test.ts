import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import source from './sw.js?raw';

type Handler = (event: { request: unknown; respondWith: (r: Promise<unknown>) => void; waitUntil: (r: Promise<unknown>) => void }) => void;
const request = { method: 'GET', mode: 'no-cors', url: 'https://app.test/models/hostels/k18.glb' };

/** Runs the worker source against fakes and returns what it answers a GET with. */
function respond(network: Promise<unknown>, cached: unknown, put = vi.fn(async () => {}), req: unknown = request) {
  const handlers: Record<string, Handler> = {};
  const self = { location: { origin: 'https://app.test' }, addEventListener: (type: string, h: Handler) => (handlers[type] = h) };
  const caches = { open: async () => ({ match: async () => cached, put }), match: async () => cached };
  new Function('self', 'caches', 'fetch', source)(self, caches, () => network);
  let answer: Promise<unknown> = Promise.resolve('not handled');
  handlers.fetch?.({ request: req, respondWith: (r) => (answer = r), waitUntil: (r) => void background.push(r) });
  return answer;
}

const background: Promise<unknown>[] = [];
const reply = (patch: object = {}) => ({ status: 200, type: 'basic', headers: new Headers(), clone: () => 'copy', ...patch });
const fresh = reply();

beforeEach(() => {
  vi.useFakeTimers();
  background.length = 0;
});
afterEach(() => vi.useRealTimers());

/** Runs install or activate against named caches, and returns what they hold afterwards. */
async function lifecycle(type: 'install' | 'activate', stores: Record<string, string[]>, answer: (path: string) => unknown = () => fresh) {
  const handlers: Record<string, (event: { waitUntil: (r: Promise<unknown>) => void }) => void> = {};
  const self = { location: { origin: 'https://app.test' }, skipWaiting: vi.fn(), clients: { claim: vi.fn() }, addEventListener: (name: string, h: never) => (handlers[name] = h) };
  const caches = {
    keys: async () => Object.keys(stores),
    delete: async (name: string) => delete stores[name],
    open: async (name: string) => ({
      put: async (path: string) => void (stores[name] ??= []).push(path),
      keys: async () => stores[name]!.map((path) => ({ url: `https://app.test${path}` })),
      delete: async ({ url }: { url: string }) => void (stores[name] = stores[name]!.filter((path) => !url.endsWith(path))),
    }),
  };
  const built = source.replace('__VERSION__', 'new').replace("['__PRECACHE__']", JSON.stringify(['/', '/assets/a.js']));
  new Function('self', 'caches', 'fetch', built)(self, caches, async (path: string) => answer(path));
  let done: Promise<unknown> = Promise.resolve();
  handlers[type]!({ waitUntil: (r) => (done = r) });
  await done;
  return { stores, self };
}

describe('service worker releases', () => {
  const page = () => ({ ok: true, headers: new Headers({ 'Content-Type': 'text/html' }) });
  const script = () => ({ ok: true, headers: new Headers({ 'Content-Type': 'text/javascript' }) });

  it('keeps the whole app, and takes over at once', async () => {
    const { stores, self } = await lifecycle('install', {}, (path) => (path === '/' ? page() : script()));
    expect(stores['nitw-hostel-new']!.sort()).toEqual(['/', '/assets/a.js']);
    expect(self.skipWaiting).toHaveBeenCalled();
  });

  it('does not install while a script still answers with the page', async () => {
    await expect(lifecycle('install', {}, page)).rejects.toThrow('/assets/a.js');
  });

  it('keeps only the built files of the release before, for pages still open on it', async () => {
    const { stores } = await lifecycle('activate', { 'nitw-hostel-1': ['/assets/x.js'], 'nitw-hostel-2': ['/', '/assets/y.js', '/models/k18.glb'], 'nitw-hostel-new': ['/'], other: ['/z'] });
    expect(stores).toEqual({ 'nitw-hostel-2': ['/assets/y.js'], 'nitw-hostel-new': ['/'], other: ['/z'] });
  });
});

describe('service worker fetch', () => {
  it('prefers the network', async () => {
    await expect(respond(Promise.resolve(fresh), 'stale')).resolves.toBe(fresh);
  });

  it('serves the cached copy only after 4 s of silence', async () => {
    let settled: unknown = 'pending';
    void respond(new Promise(() => {}), 'stale').then((value) => (settled = value));
    await vi.advanceTimersByTimeAsync(3999);
    expect(settled).toBe('pending');
    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toBe('stale');
  });

  it('serves the cached copy as soon as the network fails', async () => {
    await expect(respond(Promise.reject(new Error('offline')), 'stale')).resolves.toBe('stale');
  });

  it('keeps waiting on a slow network when nothing is cached', async () => {
    const slow = new Promise((resolve) => setTimeout(() => resolve(fresh), 9000));
    const answer = respond(slow, undefined);
    await vi.advanceTimersByTimeAsync(9000);
    await expect(answer).resolves.toBe(fresh);
  });

  it('leaves no timer behind once it has answered', async () => {
    await respond(Promise.resolve(fresh), 'stale');
    await respond(Promise.reject(new Error('offline')), 'stale');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('returns a good response while the cache write is slow, and when it fails', async () => {
    await expect(respond(Promise.resolve(fresh), undefined, vi.fn(() => new Promise<void>(() => {})))).resolves.toBe(fresh);
    background.length = 0;
    await expect(respond(Promise.resolve(fresh), undefined, vi.fn(() => Promise.reject(new Error('QuotaExceededError'))))).resolves.toBe(fresh);
    await expect(Promise.all(background)).resolves.toBeDefined(); // no unhandled rejection
  });

  it('still refreshes the cache when the network answers after the cached copy was served', async () => {
    const put = vi.fn(async () => {});
    const late = new Promise((resolve) => setTimeout(() => resolve(fresh), 6000));
    const answer = respond(late, 'stale', put);
    await vi.advanceTimersByTimeAsync(4000);
    await expect(answer).resolves.toBe('stale');
    expect(put).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2000);
    expect(put).toHaveBeenCalledWith(request, 'copy');
  });

  it('serves a built file from the cache without asking the network, and never keeps a page in its place', async () => {
    const network = Promise.resolve(fresh);
    const asset = { ...request, url: 'https://app.test/assets/index-abc123.js' };
    await expect(respond(network, 'cached', undefined, asset)).resolves.toBe('cached');
    const put = vi.fn(async () => {});
    const page = reply({ headers: new Headers({ 'Content-Type': 'text/html' }) });
    await respond(Promise.resolve(page), undefined, put, asset);
    await Promise.all(background);
    expect(put).not.toHaveBeenCalled();
  });

  it.each([
    ['a partial response', reply({ status: 206 }), request],
    ['an error page', reply({ status: 500 }), request],
    ['an opaque response', reply({ type: 'opaque' }), request],
    ['a non-HTML page load', reply({ headers: new Headers({ 'Content-Type': 'application/json' }) }), { ...request, mode: 'navigate' }],
  ])('never caches %s', async (_name, response, req) => {
    const put = vi.fn(async () => {});
    await expect(respond(Promise.resolve(response), undefined, put, req)).resolves.toBe(response);
    await Promise.all(background);
    expect(put).not.toHaveBeenCalled();
  });

  it.each(['https://app.test/api/feed?hostel=K18', 'https://app.test/api/evidence/k?u=1&exp=2&sig=3', 'https://api.test/api/evidence/k?u=1&exp=2&sig=3'])('leaves %s to the browser and keeps no copy', async (url) => {
    const put = vi.fn(async () => {});
    await expect(respond(Promise.resolve(fresh), 'stale', put, { ...request, url })).resolves.toBe('not handled');
    expect(background).toHaveLength(0);
    expect(put).not.toHaveBeenCalled();
  });

  it('stores any HTML page load as the shell', async () => {
    const put = vi.fn(async () => {});
    const page = reply({ headers: new Headers({ 'Content-Type': 'text/html; charset=utf-8' }) });
    await respond(Promise.resolve(page), undefined, put, { ...request, mode: 'navigate', url: 'https://app.test/report' });
    await Promise.all(background);
    expect(put).toHaveBeenCalledWith('/', 'copy');
  });
});
