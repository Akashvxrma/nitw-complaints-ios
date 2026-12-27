import type { ResolvedConfig } from 'vite';

/** VITE_NATIVE=true builds the files that go inside the Android and iOS apps. */
export const isNativeBuild = (config: ResolvedConfig) => config.env.VITE_NATIVE === 'true';

/** The app refuses these at start with a blank screen (lib/api-client.ts), so the build refuses them first. */
export function checkNativeEnv(env: Record<string, unknown>): void {
  const url = typeof env.VITE_API_URL === 'string' && URL.canParse(env.VITE_API_URL) ? new URL(env.VITE_API_URL) : null;
  if (!url) throw new Error('An app build needs VITE_API_URL. See README.md.');
  if (url.protocol !== 'https:' && env.VITE_DEV_SIGN_IN !== 'true') throw new Error('VITE_API_URL must use https, except in debug builds with VITE_DEV_SIGN_IN=true.');
}
