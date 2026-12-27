import type { AppType } from '@complaints/api';
import { hc } from 'hono/client';
import { createAuthFetch } from './session';

// In production the Worker that serves this page is also the API, unless a build names another address.
const baseUrl: unknown = import.meta.env.VITE_API_URL ?? (import.meta.env.PROD ? location.origin : undefined);
if (typeof baseUrl !== 'string' || !URL.canParse(baseUrl)) {
  throw new Error('VITE_API_URL is missing or invalid. See README.md.');
}

export const apiBaseUrl = baseUrl;
export const { authFetch, refresh: refreshSession } = createAuthFetch(baseUrl);
export const api = hc<AppType>(baseUrl, { fetch: authFetch });
