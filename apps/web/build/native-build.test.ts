import { describe, expect, it } from 'vitest';
import { checkNativeEnv, nativeBuildInfo } from './native-build.ts';

const demo = { VITE_API_URL: 'http://10.0.2.2:8787', VITE_DEV_SIGN_IN: 'true' };
const release = {
  VITE_API_URL: 'https://api.example.org',
  VITE_PUBLIC_WEB_URL: 'https://hostel.example.org',
  VITE_GOOGLE_CLIENT_ID: '123-abc.apps.googleusercontent.com',
  VITE_TURNSTILE_SITE_KEY: '0x4AAAAAAAabcdefghijklmn',
};

describe('app build settings', () => {
  it('needs an API address, over https unless it is a demonstration', () => {
    expect(() => checkNativeEnv({})).toThrow('needs VITE_API_URL');
    expect(() => checkNativeEnv({ ...release, VITE_API_URL: 'http://10.0.2.2:8787' })).toThrow('https');
    expect(() => checkNativeEnv({ ...release, VITE_API_URL: 'https://api.example.org/api' })).toThrow('no path');
    expect(() => checkNativeEnv(demo)).not.toThrow();
    expect(() => checkNativeEnv({ ...release, VITE_DEV_SIGN_IN: 'true' })).toThrow('sample accounts');
  });

  it('needs everything a real user does, and names all that is missing at once', () => {
    expect(() => checkNativeEnv(release)).not.toThrow();
    expect(() => checkNativeEnv({ VITE_API_URL: release.VITE_API_URL })).toThrow(/VITE_PUBLIC_WEB_URL[^]*VITE_GOOGLE_CLIENT_ID[^]*VITE_TURNSTILE_SITE_KEY/);
  });

  it.each([
    ['VITE_PUBLIC_WEB_URL', 'http://hostel.example.org'],
    ['VITE_GOOGLE_CLIENT_ID', 'GOCSPX-secret'],
    ['VITE_TURNSTILE_SITE_KEY', '1x00000000000000000000AA'],
  ])('refuses a wrong %s', (key, value) => {
    expect(() => checkNativeEnv({ ...release, [key]: value })).toThrow(key);
  });

  it('says inside the app which kind it is', () => {
    expect(JSON.parse(nativeBuildInfo(demo))).toMatchObject({ demo: true });
    expect(JSON.parse(nativeBuildInfo(release))).toEqual({ demo: false, api: release.VITE_API_URL });
  });
});
