import type { ResolvedConfig } from 'vite';

/** VITE_NATIVE=true builds the files that go inside the Android and iOS apps. */
export const isNativeBuild = (config: ResolvedConfig) => config.env.VITE_NATIVE === 'true';

type Env = Record<string, unknown>;
const text = (value: unknown) => (typeof value === 'string' ? value : '');
const isOrigin = (value: string) => URL.canParse(value) && new URL(value).origin === value.replace(/\/$/, '');

/** Built for a local API, with the sample accounts on the sign-in page. Everything else is a release. */
export const isDemoBuild = (env: Env) => env.VITE_DEV_SIGN_IN === 'true';

/**
 * The app refuses a bad API address at start with a blank screen (lib/api-client.ts), and without the other settings nobody
 * can sign in or share. An installed app cannot be corrected, so the build refuses first and names everything at once.
 */
export function checkNativeEnv(env: Env): void {
  const api = text(env.VITE_API_URL);
  if (!URL.canParse(api)) throw new Error('An app build needs VITE_API_URL. See README.md.');
  const https = new URL(api).protocol === 'https:';
  if (isDemoBuild(env)) {
    // A release may only use https, so an app with the sample accounts can never work as one.
    if (https) throw new Error('VITE_DEV_SIGN_IN shows sample accounts, so it is only for a local http API.');
    return;
  }
  const wrong = [
    !(https && isOrigin(api)) && 'VITE_API_URL must use https and have no path, except in debug builds with VITE_DEV_SIGN_IN=true',
    !(text(env.VITE_PUBLIC_WEB_URL).startsWith('https://') && isOrigin(text(env.VITE_PUBLIC_WEB_URL))) && 'VITE_PUBLIC_WEB_URL must be the https address of the website, without a path',
    !/^[\w-]+\.apps\.googleusercontent\.com$/.test(text(env.VITE_GOOGLE_CLIENT_ID)) && 'VITE_GOOGLE_CLIENT_ID must be the web client id, ending in .apps.googleusercontent.com',
    // Cloudflare's public test keys always pass or always fail; a live API refuses their tokens.
    !/^(?![123]x0{10})\S+$/.test(text(env.VITE_TURNSTILE_SITE_KEY)) && 'VITE_TURNSTILE_SITE_KEY must be the real site key',
  ].filter((problem) => problem !== false);
  if (wrong.length) throw new Error(`This app build is not ready for real users:\n- ${wrong.join('\n- ')}\nSee README.md.`);
}

/** Put inside the app as app-build.json, so that the Android release build can refuse files made for a demonstration. */
export const nativeBuildInfo = (env: Env) => JSON.stringify({ demo: isDemoBuild(env), api: text(env.VITE_API_URL) });
