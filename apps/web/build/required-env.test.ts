import { expect, it } from 'vitest';
import { envProblems } from './required-env.ts';

const good = { VITE_GOOGLE_CLIENT_ID: '123-abc.apps.googleusercontent.com', VITE_TURNSTILE_SITE_KEY: '0x4AAAAAAAabc' };

it('accepts a complete build, served from its own address or another https one', () => {
  expect(envProblems(good)).toEqual([]);
  expect(envProblems({ ...good, VITE_API_URL: '' })).toEqual([]);
  expect(envProblems({ ...good, VITE_API_URL: 'https://api.example' })).toEqual([]);
});

it('names everything that would make the sign-in page useless', () => {
  const problems = envProblems({ VITE_TURNSTILE_SITE_KEY: '1x00000000000000000000AA', VITE_API_URL: 'http://localhost:8787' });
  expect(problems.map((p) => p.split(' ')[0])).toEqual(['VITE_GOOGLE_CLIENT_ID', 'VITE_TURNSTILE_SITE_KEY', 'VITE_API_URL']);
});
