// What a browser does for a web page, done for the app: Back, links from outside, keyboard, splash screen.
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Keyboard } from '@capacitor/keyboard';
import { SplashScreen } from '@capacitor/splash-screen';
import type { RouterHistory } from '@tanstack/react-router';
import { linkPath } from './links';
import { isNative } from './platform';
import { announceUpdate } from './update';

type Router = { history: Pick<RouterHistory, 'back' | 'push' | 'canGoBack' | 'location'> };

const OPEN_LAYER = 'dialog[open], .menu[data-open="true"], .admin-confirm';
const LAUNCHED = 'hostel-launched';

/** Android's Back: closes what is open, then goes back a page, then leaves. Page blockers (the report steps) still have their say. */
export function onBack({ history }: Router) {
  const open = document.querySelector(OPEN_LAYER);
  if (open instanceof HTMLDialogElement) open.close();
  else if (open) open.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  else if (history.canGoBack()) history.back();
  else void App.exitApp();
}

export function openLink({ history }: Router, url: string | undefined) {
  const path = url ? linkPath(url) : null;
  // iOS reports the link that started the app twice. Pushed, so Back from it leads to the feed.
  if (path && path !== history.location.href) history.push(path);
}

/** The link that started the app, once: a reload must not open it again. */
async function openLaunchLink(router: Router) {
  if (sessionStorage.getItem(LAUNCHED)) return;
  sessionStorage.setItem(LAUNCHED, '1');
  openLink(router, (await App.getLaunchUrl())?.url);
}

/** There are no tabs in the app: a link that would open one on this site opens here. Other sites go to the browser by themselves. */
export function onNewTabLink({ history }: Router, event: MouseEvent) {
  const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[target="_blank"]') : null;
  if (!link || event.defaultPrevented) return;
  const url = new URL(link.href);
  if (url.protocol !== window.location.protocol || url.host !== window.location.host) return;
  event.preventDefault();
  history.push(url.pathname + url.search + url.hash);
}

/** Once the first page is drawn. Android may draw nothing under the splash, so a timer backs the frames up. */
function hideSplash() {
  let hidden = false;
  const hide = () => {
    if (hidden) return;
    hidden = true;
    void SplashScreen.hide();
  };
  requestAnimationFrame(() => requestAnimationFrame(hide));
  setTimeout(hide, 500);
}

function followKeyboard() {
  const root = document.documentElement;
  void Keyboard.addListener('keyboardWillShow', () => (root.dataset.keyboard = ''));
  void Keyboard.addListener('keyboardDidShow', () => document.activeElement?.scrollIntoView({ block: 'nearest' }));
  void Keyboard.addListener('keyboardWillHide', () => delete root.dataset.keyboard);
  // The bar with Done: without it a text area on an iPhone has no way to put the keyboard away.
  if (Capacitor.getPlatform() === 'ios') void Keyboard.setAccessoryBarVisible({ isVisible: true });
}

/** Call right after the first render. The session needs nothing on resume: a 401 already refreshes it. */
export function startShell(router: Router) {
  if (!isNative) return;
  hideSplash(); // first, so nothing below can leave the splash up
  document.documentElement.dataset.native = '';
  followKeyboard();
  document.addEventListener('click', (event) => onNewTabLink(router, event));
  void App.addListener('backButton', () => onBack(router));
  void App.addListener('appUrlOpen', ({ url }) => openLink(router, url));
  void openLaunchLink(router);
  void announceUpdate();
}
