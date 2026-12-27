import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({ on: true }));
const nativeFetch = vi.hoisted(() => vi.fn(async () => new Response(null, { status: 204 })));
vi.mock('../native/platform', () => ({ get isNative() { return native.on; } }));
vi.mock('../native/http', () => ({ nativeFetch }));

const load = (env: { url?: string; dev?: string; prod?: boolean }) => {
  vi.resetModules();
  vi.stubEnv('PROD', env.prod ?? true);
  vi.stubEnv('VITE_API_URL', env.url);
  vi.stubEnv('VITE_DEV_SIGN_IN', env.dev);
  return import('./api-client');
};
beforeEach(() => {
  native.on = true;
  vi.stubGlobal('location', { origin: 'https://localhost' });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('uses the address of the page only on the website', async () => {
  await expect(load({})).rejects.toThrow('VITE_API_URL is missing');
  native.on = false;
  expect((await load({})).apiBaseUrl).toBe('https://localhost');
});

it('needs https in the app, except in a build with dev sign-in', async () => {
  const url = 'http://10.0.2.2:8787';
  await expect(load({ url })).rejects.toThrow('https');
  await expect(load({ url, dev: 'false' })).rejects.toThrow('https');
  expect((await load({ url, dev: 'true' })).apiBaseUrl).toBe(url);
});

it("calls the API through the phone's HTTP stack in the app", async () => {
  const { api } = await load({ url: 'https://api.test' });
  await api.api.auth.logout.$post();
  expect(nativeFetch).toHaveBeenCalledExactlyOnceWith('https://api.test/api/auth/logout', expect.objectContaining({ method: 'POST' }));
});
