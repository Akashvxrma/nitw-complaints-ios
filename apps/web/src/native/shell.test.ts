// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({ isNative: true }));
const app = vi.hoisted(() => ({ exitApp: vi.fn(), addListener: vi.fn(), getLaunchUrl: vi.fn() }));
const hide = vi.hoisted(() => vi.fn());
vi.mock('./platform', () => platform);
vi.mock('@capacitor/app', () => ({ App: app }));
vi.mock('@capacitor/splash-screen', () => ({ SplashScreen: { hide } }));
vi.mock('@capacitor/keyboard', () => ({ Keyboard: { addListener: vi.fn() } }));
import { onBack, onNewTabLink, openLink, startShell } from './shell';

const REPORT = 'nitwcomplaints://i/NITW-K18-ABC123';
const history = { back: vi.fn(), push: vi.fn(), canGoBack: vi.fn(() => true), location: { href: '/' } };
const router = { history } as unknown as Parameters<typeof startShell>[0];

beforeEach(() => {
  vi.clearAllMocks();
  history.canGoBack.mockReturnValue(true);
  history.location.href = '/';
  app.getLaunchUrl.mockResolvedValue(undefined);
  platform.isNative = true;
  sessionStorage.clear();
  document.body.innerHTML = '';
});
afterEach(() => vi.useRealTimers());

describe('Back', () => {
  it('closes the open menu before anything else', () => {
    document.body.innerHTML = '<nav class="menu" data-open="true"></nav>';
    const keys: string[] = [];
    const heard = (e: KeyboardEvent) => void keys.push(e.key);
    document.addEventListener('keydown', heard);
    onBack(router);
    document.removeEventListener('keydown', heard);
    expect(keys).toEqual(['Escape']);
    expect(history.back).not.toHaveBeenCalled();
  });
  it('then goes back a page, and leaves the app from the first one', () => {
    document.body.innerHTML = '<nav class="menu" data-open="false"></nav>';
    onBack(router);
    expect(history.back).toHaveBeenCalledOnce();
    expect(app.exitApp).not.toHaveBeenCalled();
    history.canGoBack.mockReturnValue(false);
    onBack(router);
    expect(history.back).toHaveBeenCalledOnce();
    expect(app.exitApp).toHaveBeenCalledOnce();
  });
});

describe('links', () => {
  it('opens a report once, and ignores what is not on the list', () => {
    openLink(router, REPORT);
    expect(history.push).toHaveBeenCalledExactlyOnceWith('/i/NITW-K18-ABC123');
    history.location.href = '/i/NITW-K18-ABC123';
    for (const url of [REPORT, 'nitwcomplaints://admin', 'https://evil.example/i/NITW-K18-ABC123', undefined]) openLink(router, url);
    expect(history.push).toHaveBeenCalledOnce();
  });
  it('opens this site’s new-tab links here and leaves other sites and files alone', () => {
    document.body.innerHTML = `<a target="_blank" href="${location.origin}/i/X?a=1"><b>in</b></a><a target="_blank" href="https://other.example/">out</a><a target="_blank" href="blob:${location.origin}/1">file</a>`;
    const press = (element: Element) => {
      const event = new MouseEvent('click', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'target', { value: element });
      onNewTabLink(router, event);
      return event.defaultPrevented;
    };
    expect([document.querySelector('b')!, ...document.querySelectorAll('a:not(:first-child)')].map(press)).toEqual([true, false, false]);
    expect(history.push).toHaveBeenCalledExactlyOnceWith('/i/X?a=1');
  });
});

describe('startShell', () => {
  it('hides the splash even when no frame is drawn, and opens the launch link once per start', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', vi.fn());
    app.getLaunchUrl.mockResolvedValue({ url: REPORT });
    startShell(router);
    await vi.advanceTimersByTimeAsync(500);
    expect(hide).toHaveBeenCalledOnce();
    expect(history.push).toHaveBeenCalledExactlyOnceWith('/i/NITW-K18-ABC123');
    startShell(router); // as after a reload
    await vi.advanceTimersByTimeAsync(500);
    expect(history.push).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });
  it('does nothing in a browser', () => {
    platform.isNative = false;
    startShell(router);
    expect(app.addListener).not.toHaveBeenCalled();
    expect(hide).not.toHaveBeenCalled();
  });
});
