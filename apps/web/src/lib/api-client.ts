import type { AppType } from '@complaints/api';
import { hc } from 'hono/client';
import { nativeFetch } from '../native/http';
import { isNative } from '../native/platform';
import { createAuthFetch } from './session';

// In production the Worker that serves this page is also the API, unless a build names another address.
// The app's own address is inside the phone, so there the build must always name it.
const baseUrl: unknown = import.meta.env.VITE_API_URL || (import.meta.env.PROD && !isNative ? location.origin : undefined);
if (typeof baseUrl !== 'string' || !URL.canParse(baseUrl)) {
  throw new Error('VITE_API_URL is missing or invalid. See README.md.');
}
// Debug builds with dev sign-in may use a local API over http.
if (isNative && import.meta.env.PROD && import.meta.env.VITE_DEV_SIGN_IN !== 'true' && new URL(baseUrl).protocol !== 'https:') {
  throw new Error('VITE_API_URL must use https in the app. See README.md.');
}

export const apiBaseUrl = baseUrl;
export const { authFetch, refresh: refreshSession } = createAuthFetch(baseUrl, isNative ? nativeFetch : undefined);
export const api = hc<AppType>(baseUrl, { fetch: authFetch });
