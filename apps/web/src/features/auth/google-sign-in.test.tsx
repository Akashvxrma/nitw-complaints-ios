// @vitest-environment happy-dom
import { act } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/errors';
import { button, click, render, settle } from '../../test-dom';
import { GoogleSignIn } from './GoogleSignIn';

const signIn = vi.hoisted(() => vi.fn<(credential: string, token?: string) => Promise<void>>(async () => undefined));
const loadScript = vi.hoisted(() => vi.fn<(src: string) => Promise<void>>(async () => undefined));
vi.mock('./api', () => ({ signInWithGoogle: signIn }));
vi.mock('./scripts', () => ({ GOOGLE_CLIENT_ID: 'id', TURNSTILE_SITE_KEY: 'key', GOOGLE_SRC: 'google', TURNSTILE_SRC: 'turnstile', loadScript }));

let choose: (r: { credential: string }) => void;
let pass: (token: string) => void;
const [onSignedIn, onError] = [vi.fn(), vi.fn()];
beforeEach(() => {
  vi.clearAllMocks();
  window.google = { accounts: { id: { initialize: ({ callback }) => (choose = callback), renderButton: () => {} } } };
  window.turnstile = { render: (_el, { callback }) => { pass = callback; return 'w'; }, reset: () => {}, remove: () => {} };
});

it('waits for the bot check when Google is the quicker one', async () => {
  const { host } = await render(<GoogleSignIn onSignedIn={onSignedIn} onError={onError} />);
  await act(async () => choose({ credential: 'c' }));
  expect(signIn).not.toHaveBeenCalled();
  expect(host.textContent).toContain('Signing you in');
  await act(async () => pass('token'));
  await settle();
  expect(signIn).toHaveBeenCalledWith('c', 'token');
  expect(onSignedIn).toHaveBeenCalledTimes(1);
});

it('says why the API refused an account, in its own words', async () => {
  signIn.mockRejectedValueOnce(new ApiError(403, 'r', 'Use your NITW account'));
  await render(<GoogleSignIn onSignedIn={onSignedIn} onError={onError} />);
  await act(async () => pass('token'));
  await act(async () => choose({ credential: 'c' }));
  await settle();
  expect(onError).toHaveBeenCalledWith('Use your NITW account');
});

it('can load Google again after a dropped connection', async () => {
  loadScript.mockRejectedValueOnce(new Error('Could not load accounts.google.com'));
  const { host } = await render(<GoogleSignIn onSignedIn={onSignedIn} onError={onError} />);
  await settle();
  const before = loadScript.mock.calls.length;
  await click(button(host, 'Try again'));
  expect(loadScript.mock.calls.length).toBeGreaterThan(before);
  expect(button(host, 'Try again')).toBeUndefined();
});
