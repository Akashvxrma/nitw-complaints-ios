// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { button, click, render } from '../../test-dom';

const google = vi.hoisted(() => ({ nativeGoogleReady: vi.fn(() => true), nativeGoogleIdToken: vi.fn(), nativeGoogleSignOut: vi.fn() }));
const check = vi.hoisted(() => ({ botCheckRuns: vi.fn(() => true), getTurnstileToken: vi.fn() }));
const signInWithGoogle = vi.hoisted(() => vi.fn());
vi.mock('../../native/platform', () => ({ isNative: true }));
vi.mock('../../native/google', () => google);
vi.mock('../report/outbox/turnstile', () => check);
vi.mock('./api', () => ({ signInWithGoogle }));
import { GoogleSignIn } from './GoogleSignIn';

const onSignedIn = vi.fn();
const onError = vi.fn();
const open = async () => (await render(<GoogleSignIn onSignedIn={onSignedIn} onError={onError} />)).host;

beforeEach(() => {
  vi.clearAllMocks();
  check.botCheckRuns.mockReturnValue(true);
  check.getTurnstileToken.mockResolvedValue('checked');
  google.nativeGoogleIdToken.mockResolvedValue('token');
  signInWithGoogle.mockResolvedValue(undefined);
});

describe('GoogleSignIn in the app', () => {
  it('sends the phone’s token with a fresh bot check', async () => {
    await click(button(await open(), 'Sign in with Google'));
    expect(signInWithGoogle).toHaveBeenCalledWith('token', 'checked');
    expect(onSignedIn).toHaveBeenCalledOnce();
  });
  it('says nothing when the sheet is closed', async () => {
    google.nativeGoogleIdToken.mockResolvedValue(null);
    const host = await open();
    await click(button(host, 'Sign in with Google'));
    expect(signInWithGoogle).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(button(host, 'Sign in with Google')?.disabled).toBe(false);
  });
  it('shows why it failed', async () => {
    signInWithGoogle.mockRejectedValue(new Error('Bot check failed'));
    await click(button(await open(), 'Sign in with Google'));
    expect(onError).toHaveBeenCalledWith('Bot check failed');
    expect(onSignedIn).not.toHaveBeenCalled();
  });
  it('explains, and offers no button, where the bot check cannot run', async () => {
    check.botCheckRuns.mockReturnValue(false);
    const host = await open();
    expect(host.textContent).toContain('bot check that cannot run in this app');
    expect(host.querySelector('button')).toBeNull();
  });
});
