// Writes dist/_headers (Cloudflare Pages / Workers static assets format) and applies the same set in `vite preview`.
// Built rather than kept in public/ because the CSP has to name the API origin. Written beside the bundle, never
// into it: hosts do not serve _headers, so precaching it would make the service worker install fail.
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { checkNativeEnv, isNativeBuild, nativeBuildInfo } from './native-build.ts';

const GOOGLE = 'https://accounts.google.com/gsi/';
const TURNSTILE = 'https://challenges.cloudflare.com';

const serialize = (csp: Record<string, string[]>) => Object.entries(csp).map(([name, sources]) => `${name} ${sources.join(' ')}`).join('; ');

export function securityHeaders(apiUrl: string | undefined): Record<string, string> {
  const api = apiUrl && URL.canParse(apiUrl) ? [new URL(apiUrl).origin] : [];
  const csp: Record<string, string[]> = {
    'default-src': ["'self'"],
    // wasm-unsafe-eval: MediaPipe face detection and the Draco decoder. It does not allow eval().
    'script-src': ["'self'", "'wasm-unsafe-eval'", `${GOOGLE}client`, TURNSTILE],
    // Inline styles: React style props and Google's button.
    'style-src': ["'self'", "'unsafe-inline'", `${GOOGLE}style`],
    'img-src': ["'self'", 'data:', 'blob:', ...api],
    'media-src': ["'self'", 'blob:', ...api],
    // MediaPipe also tries to send usage figures to odml.pa.googleapis.com. Left out on purpose: /privacy says there is no tracking.
    'connect-src': ["'self'", 'data:', 'blob:', GOOGLE, ...api],
    'worker-src': ["'self'", 'blob:'], // Draco starts its worker from a blob
    'frame-src': [GOOGLE, TURNSTILE],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  return {
    'Content-Security-Policy': serialize(csp),
    'Strict-Transport-Security': 'max-age=31536000',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(self), geolocation=(), microphone=()',
  };
}

export const headersFile = (headers: Record<string, string>) =>
  ['/*', ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`), ''].join('\n');

/**
 * The installed app has no server to send headers, so its policy is a <meta>. The API is absent because calls to it are
 * native, and Google because sign-in is. Capacitor's bridge needs no entry: both platforms add it as a document-start
 * script, outside the page's policy, and Android's fallback for old webviews puts it in <head> above this tag.
 */
export function nativeCsp(): string {
  return serialize({
    'default-src': ["'self'"],
    'script-src': ["'self'", "'wasm-unsafe-eval'", TURNSTILE],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:'],
    'media-src': ["'self'", 'blob:'],
    'connect-src': ["'self'", 'data:', 'blob:'],
    'worker-src': ["'self'", 'blob:'],
    'frame-src': [TURNSTILE],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
  });
}

const CHARSET = '<meta charset="UTF-8" />';
/** After the charset, which must stay near the top, and before anything the policy governs. */
export function withNativeCsp(html: string): string {
  if (!html.includes(CHARSET)) throw new Error(`index.html needs ${CHARSET} to place the content security policy`);
  return html.replace(CHARSET, `${CHARSET}\n    <meta http-equiv="Content-Security-Policy" content="${nativeCsp()}" />`);
}

export function securityHeadersPlugin(): Plugin {
  let native = false;
  let outDir = 'dist';
  let headers: Record<string, string> = {};
  let info = '';
  return {
    name: 'security-headers',
    configResolved(config) {
      native = isNativeBuild(config);
      if (native) checkNativeEnv(config.env);
      info = nativeBuildInfo(config.env);
      outDir = resolve(config.root, config.build.outDir);
      headers = securityHeaders(config.env.VITE_API_URL as string | undefined);
    },
    transformIndexHtml: (html) => (native ? withNativeCsp(html) : undefined),
    configurePreviewServer(server) {
      server.middlewares.use((_req, res, next) => {
        for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
        next();
      });
    },
    closeBundle() {
      if (native) writeFileSync(join(outDir, 'app-build.json'), info);
      else writeFileSync(join(outDir, '_headers'), headersFile(headers));
    },
  };
}
