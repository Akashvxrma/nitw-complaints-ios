// Tokens are single-use and short-lived, so one is made at send time, never stored with a draft.
import { loadScript, TURNSTILE_SITE_KEY, TURNSTILE_SRC } from '../../auth/scripts';

/** Cloudflare supports the widget on http(s) pages only. An iPhone app's page is capacitor://localhost, and iOS allows no other. */
export const botCheckRuns = () => !TURNSTILE_SITE_KEY || /^https?:$/.test(window.location.protocol);

export async function getTurnstileToken(): Promise<string | undefined> {
  const sitekey = TURNSTILE_SITE_KEY;
  if (!sitekey) return undefined;
  if (!botCheckRuns()) throw new Error('This needs a bot check that cannot run in this app yet. Use the website for now.');
  await loadScript(TURNSTILE_SRC);
  const turnstile = window.turnstile;
  if (!turnstile) throw new Error('The bot check did not load. Try again.');
  const holder = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'turnstile-float' }));
  let widget: string | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('The bot check did not finish. Check your connection and try again.')), 30_000);
      widget = turnstile.render(holder, {
        sitekey,
        theme: 'auto',
        callback: (token) => {
          clearTimeout(timer);
          resolve(token);
        },
        // 110xxx is a wrong site key or a page address missing from the widget's hostnames. Others are retried by the widget.
        'error-callback': (code) => {
          if (!String(code).startsWith('110')) return false;
          clearTimeout(timer);
          reject(new Error('The bot check is not set up for this address.'));
          return true;
        },
      });
    });
  } finally {
    if (widget) turnstile.remove(widget);
    holder.remove();
  }
}
