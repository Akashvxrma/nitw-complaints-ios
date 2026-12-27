// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const scripts = vi.hoisted(() => ({ TURNSTILE_SITE_KEY: 'key' as string | undefined, TURNSTILE_SRC: 'src', loadScript: vi.fn(async () => {}) }));
vi.mock('../../auth/scripts', () => scripts);
import { botCheckRuns, getTurnstileToken } from './turnstile';

type Options = { callback: (token: string) => void; 'error-callback': (code: string) => boolean };
const widget = (act: (options: Options) => void) => {
  window.turnstile = { render: (_el, options) => (queueMicrotask(() => act(options as Options)), 'id'), reset: vi.fn(), remove: vi.fn() };
};
const at = (protocol: string) => vi.stubGlobal('location', { protocol });

beforeEach(() => void (scripts.TURNSTILE_SITE_KEY = 'key'));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('getTurnstileToken', () => {
  it('runs on an http(s) page, Android’s included', async () => {
    at('https:');
    widget((options) => options.callback('token'));
    await expect(getTurnstileToken()).resolves.toBe('token');
  });
  it('refuses with a reason on iOS’s own scheme, without loading the widget', async () => {
    at('capacitor:');
    expect(botCheckRuns()).toBe(false);
    await expect(getTurnstileToken()).rejects.toThrow('cannot run in this app');
    expect(scripts.loadScript).not.toHaveBeenCalled();
  });
  it('is skipped only when no site key is configured', async () => {
    at('capacitor:');
    scripts.TURNSTILE_SITE_KEY = undefined;
    expect(botCheckRuns()).toBe(true);
    await expect(getTurnstileToken()).resolves.toBeUndefined();
  });
  it('fails at once when the address is not on the widget’s list', async () => {
    at('https:');
    widget((options) => options['error-callback']('110200'));
    await expect(getTurnstileToken()).rejects.toThrow('not set up for this address');
  });
});
