// A production build without its public ids makes a sign-in page nobody can use, so the build stops and says what is missing.
import type { Plugin } from 'vite';

type Env = Record<string, unknown>;
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

export function envProblems(env: Env): string[] {
  const api = text(env.VITE_API_URL);
  return [
    !/^[\w-]+\.apps\.googleusercontent\.com$/.test(text(env.VITE_GOOGLE_CLIENT_ID)) && 'VITE_GOOGLE_CLIENT_ID must be the web client id, ending in .apps.googleusercontent.com',
    // Cloudflare's public test keys always pass or always fail; a live API refuses their tokens.
    !/^(?![123]x0{10})\S+$/.test(text(env.VITE_TURNSTILE_SITE_KEY)) && 'VITE_TURNSTILE_SITE_KEY must be the real site key of the Turnstile widget',
    api !== '' && !(URL.canParse(api) && new URL(api).protocol === 'https:') &&
      `VITE_API_URL is ${api}, which only works on this computer. Builds read .env.local too: put VITE_API_URL= in front of the command to use the page's own address`,
  ].filter((problem) => problem !== false);
}

export function requiredEnv(): Plugin {
  return {
    name: 'required-env',
    configResolved(config) {
      // App builds (VITE_NATIVE) have a check of their own. Any other mode, such as `vite build --mode check`, is not a release.
      if (config.command !== 'build' || config.mode !== 'production' || config.env.VITE_NATIVE === 'true') return;
      const problems = envProblems(config.env);
      if (problems.length) throw new Error(`This build is not ready for real users:\n- ${problems.join('\n- ')}\nSee docs/deploy.md. To only check that it builds: vite build --mode check`);
      if (!text(config.env.VITE_CONTACT_EMAIL).includes('@')) config.logger.warn('VITE_CONTACT_EMAIL is not set: Privacy and Help will send people to the hostel office with questions about this app.');
    },
  };
}
