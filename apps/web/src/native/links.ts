// The website's address, for anything that leaves the app, and the way back in from a link.
import { scanTarget } from '../features/scan/target';
import { isNative } from './platform';

const APP_SCHEME = 'nitwcomplaints:';
export const NO_WEBSITE = 'This app was built without the website address, so links and tags cannot be made here.';

function website(): URL | null {
  if (!isNative) return new URL(window.location.origin);
  const value: unknown = import.meta.env.VITE_PUBLIC_WEB_URL;
  if (typeof value !== 'string' || !URL.canParse(value)) return null;
  const url = new URL(value);
  return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
}

/** The address of a page on the website. Inside the app the page's own origin is internal, so with no website configured there is none. */
export function publicUrl(path: string): string | null {
  const base = website();
  return base && new URL(path, base).href;
}

/**
 * The page an incoming link opens: a report or a door tag, from the app's scheme or the website's own address.
 * Any app can send any link, so everything else is null and the result is rebuilt from checked parts.
 */
export function linkPath(incoming: string): string | null {
  if (!URL.canParse(incoming)) return null;
  const url = new URL(incoming);
  if (url.username || url.password) return null;
  const base = website();
  // In nitwcomplaints://i/<id> the first part of the path is where a web address has its host.
  const path = url.protocol === APP_SCHEME ? `/${url.host}${url.pathname}` : url.origin === base?.origin ? url.pathname : null;
  if (path === null) return null;
  const target = scanTarget(`https://app.invalid${path}${url.search}`);
  if (!target) return null;
  if (target.kind === 'issue') return `/i/${target.publicId}`;
  const { place, category } = target.search;
  return `/report?${new URLSearchParams({ ...(place && { place }), ...(category && { category }) })}`;
}
