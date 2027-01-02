// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const nativeFetch = vi.hoisted(() => vi.fn());
const getInfo = vi.hoisted(() => vi.fn());
vi.mock('./platform', () => ({ isNative: true }));
vi.mock('./http', () => ({ nativeFetch }));
vi.mock('@capacitor/app', () => ({ App: { getInfo } }));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'android' } }));
import { announceUpdate, neededUpdate } from './update';

const URL_ = 'https://hostel.example.org/download';
const publish = (android: unknown) => nativeFetch.mockResolvedValue(Response.json({ android }));

beforeEach(() => {
  vi.stubEnv('VITE_PUBLIC_WEB_URL', 'https://hostel.example.org');
  nativeFetch.mockReset();
  getInfo.mockReset().mockResolvedValue({ version: '1.9.0' });
  document.body.innerHTML = '';
});
afterEach(() => vi.unstubAllEnvs());

describe('neededUpdate', () => {
  it.each([['1.10.0', true], ['2.0.0', true], ['1.9.1', true], ['1.9.0', false], ['1.8.9', false], ['0.10.10', false]])('with a minimum of %s: %s', async (minimum, needed) => {
    publish({ minimum, url: URL_ });
    expect(await neededUpdate()).toEqual(needed ? { minimum, url: URL_ } : null);
    expect(nativeFetch.mock.calls[0]![0]).toBe('https://hostel.example.org/app.json');
  });
  it.each([[undefined], [null], [{ minimum: '2.0', url: URL_ }], [{ minimum: '2.0.0' }], [{ minimum: '2.0.0', url: 'javascript:alert(1)' }], [{ minimum: '2.0.0', url: 'http://hostel.example.org' }]])('says nothing for %j', async (entry) => {
    publish(entry);
    expect(await neededUpdate()).toBeNull();
  });
  it('says nothing offline, without the file, or without a website', async () => {
    nativeFetch.mockRejectedValueOnce(new TypeError('offline'));
    expect(await neededUpdate()).toBeNull();
    nativeFetch.mockResolvedValueOnce(new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }));
    expect(await neededUpdate()).toBeNull();
    vi.stubEnv('VITE_PUBLIC_WEB_URL', '');
    nativeFetch.mockClear();
    expect(await neededUpdate()).toBeNull();
    expect(nativeFetch).not.toHaveBeenCalled();
  });
});

describe('announceUpdate', () => {
  it('links to the new version, and can be put off', async () => {
    publish({ minimum: '2.0.0', url: URL_ });
    await announceUpdate();
    const dialog = document.querySelector('dialog')!;
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector('a')!.href).toBe(URL_);
    dialog.querySelector('button')!.click();
    expect(document.querySelector('dialog')).toBeNull();
  });
  it('stays quiet when the app is new enough', async () => {
    publish({ minimum: '1.0.0', url: URL_ });
    await announceUpdate();
    expect(document.querySelector('dialog')).toBeNull();
  });
});
