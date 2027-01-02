// Nothing updates an app installed from a website, so it asks the website once per start whether it is too old.
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { nativeFetch } from './http';
import { publicUrl } from './links';

const VERSION = /^\d+\.\d+\.\d+$/;
type Update = { minimum: string; url: string };

function isOlder(version: string, minimum: string): boolean {
  const [a, b] = [version, minimum].map((v) => v.split('.').map(Number)) as [number[], number[]];
  const i = a.findIndex((part, at) => part !== b[at]);
  return i >= 0 && a[i]! < b[i]!;
}

/**
 * The website's /app.json: { "android": { "minimum": "1.2.0", "url": "https://..." } }. A missing file, which the website
 * answers with its own page, and anything unexpected mean there is nothing to say.
 */
export async function neededUpdate(): Promise<Update | null> {
  const address = publicUrl('/app.json');
  if (!address) return null;
  try {
    const res = await nativeFetch(address, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    const entry = ((await res.json()) as Record<string, Partial<Update> | undefined> | null)?.[Capacitor.getPlatform()];
    const { version } = await App.getInfo();
    if (!VERSION.test(version) || typeof entry?.minimum !== 'string' || !VERSION.test(entry.minimum)) return null;
    if (typeof entry.url !== 'string' || !entry.url.startsWith('https://') || !URL.canParse(entry.url)) return null;
    return isOlder(version, entry.minimum) ? { minimum: entry.minimum, url: entry.url } : null;
  } catch {
    return null; // offline, or not JSON
  }
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]>) => Object.assign(document.createElement(tag), props);

/** A notice and not a wall: a report being written can still be finished. Plain DOM, so it also shows over a page that failed. */
export async function announceUpdate(): Promise<void> {
  const update = await neededUpdate();
  if (!update) return;
  const dialog = make('dialog', {});
  dialog.setAttribute('aria-labelledby', 'update-title');
  // Inline, because each page loads its own styles; the colours follow the theme.
  dialog.style.cssText = 'width:min(26rem,calc(100vw - 32px));padding:24px;border:1px solid var(--border-subtle);border-radius:var(--radius-lg);background:var(--bg-elevated);color:var(--ink)';
  const text = make('p', { textContent: `Some things may not work until you install version ${update.minimum} or newer. Install it over this one: removing this one first loses any report still waiting to be sent.` });
  text.style.margin = '12px 0 24px';
  const actions = make('div', { className: 'actions' });
  const later = make('button', { type: 'button', textContent: 'Later' });
  later.addEventListener('click', () => dialog.close());
  actions.append(make('a', { href: update.url, target: '_blank', rel: 'noreferrer', className: 'button primary', textContent: 'Get the new version' }), later);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.append(make('h2', { id: 'update-title', textContent: 'This app is too old' }), text, actions);
  document.body.append(dialog);
  dialog.showModal();
}
