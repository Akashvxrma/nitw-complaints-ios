import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({ isNative: true }));
const phone = vi.hoisted(() => ({ name: 'ios' }));
const plugin = vi.hoisted(() => ({ initialize: vi.fn(), login: vi.fn(), logout: vi.fn() }));
vi.mock('./platform', () => platform);
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => phone.name } }));
vi.mock('@capgo/capacitor-social-login', () => ({ SocialLogin: plugin }));

let google: typeof import('./google');
beforeEach(async () => {
  platform.isNative = true;
  phone.name = 'ios';
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'web-id');
  vi.stubEnv('VITE_GOOGLE_IOS_CLIENT_ID', 'ios-id');
  plugin.initialize.mockReset().mockResolvedValue(undefined);
  plugin.login.mockReset().mockResolvedValue({ provider: 'google', result: { responseType: 'online', idToken: 'token' } });
  plugin.logout.mockReset().mockResolvedValue(undefined);
  vi.resetModules();
  google = await import('./google');
});
afterEach(() => vi.unstubAllEnvs());

describe('nativeGoogleIdToken', () => {
  it('asks for a token whose audience is the web client, and sets the plugin up once', async () => {
    await expect(google.nativeGoogleIdToken()).resolves.toBe('token');
    await google.nativeGoogleIdToken();
    expect(plugin.initialize).toHaveBeenCalledOnce();
    expect(plugin.initialize).toHaveBeenCalledWith({ google: expect.objectContaining({ webClientId: 'web-id', iOSClientId: 'ios-id', iOSServerClientId: 'web-id' }) });
    expect(plugin.login).toHaveBeenCalledWith({ provider: 'google', options: { forcePrompt: true } });
  });
  it('gives null when the person closes the sheet', async () => {
    plugin.login.mockRejectedValue(Object.assign(new Error('The user canceled the sign-in flow.'), { code: 'USER_CANCELLED' }));
    await expect(google.nativeGoogleIdToken()).resolves.toBeNull();
  });
  it('says so when it fails or brings no token, and can be tried again', async () => {
    plugin.initialize.mockRejectedValueOnce(new Error('not ready'));
    await expect(google.nativeGoogleIdToken()).rejects.toThrow('Google sign-in did not work');
    plugin.login.mockResolvedValueOnce({ provider: 'google', result: { responseType: 'online', idToken: null } });
    await expect(google.nativeGoogleIdToken()).rejects.toThrow('did not confirm');
    await expect(google.nativeGoogleIdToken()).resolves.toBe('token');
  });
  it('needs the iOS client only on iOS, and is never ready in a browser', () => {
    vi.stubEnv('VITE_GOOGLE_IOS_CLIENT_ID', '');
    expect(google.nativeGoogleReady()).toBe(false);
    phone.name = 'android';
    expect(google.nativeGoogleReady()).toBe(true);
    platform.isNative = false;
    expect(google.nativeGoogleReady()).toBe(false);
  });
});

describe('nativeGoogleSignOut', () => {
  it('never fails, and does nothing in a browser', async () => {
    plugin.logout.mockRejectedValue(new Error('no session'));
    await expect(google.nativeGoogleSignOut()).resolves.toBeUndefined();
    expect(plugin.logout).toHaveBeenCalledOnce();
    platform.isNative = false;
    await google.nativeGoogleSignOut();
    expect(plugin.logout).toHaveBeenCalledOnce();
  });
});
