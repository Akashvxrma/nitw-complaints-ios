import type { UserRole } from '@complaints/shared';
import type { QueryClient } from '@tanstack/react-query';
import { api, refreshSession } from '../../lib/api-client';
import { toApiError } from '../../lib/errors';
import { clearHome } from '../../lib/last-home';
import { sessionStore, setSession, signOutPending } from '../../lib/session';
import { clearWatchlist } from '../../lib/watchlist';
import { nativeGoogleSignOut } from '../../native/google';
import { forgetUser, markUnreachable } from '../report/outbox/owner';

async function sessionFrom(res: Awaited<ReturnType<typeof api.api.auth.google.$post>>) {
  if (!res.ok) throw await toApiError(res);
  signOutPending.clear();
  setSession(await res.json());
}

export const signInWithGoogle = async (idToken: string, turnstileToken?: string) =>
  sessionFrom(await api.api.auth.google.$post({ json: { idToken, turnstileToken } }));

export const devSignIn = async (login: { role: UserRole; registered?: boolean }) => sessionFrom(await api.api.auth['dev-login'].$post({ json: login }));

/** Everything this browser knew about the person goes, whatever the network does. */
export function leaveDevice() {
  forgetUser();
  clearWatchlist();
  clearHome();
  void nativeGoogleSignOut();
  setSession(null);
}

/** Never rejects: without a network the server is told on the next start (lib/session). */
export async function signOut() {
  signOutPending.set();
  try {
    if ((await api.api.auth.logout.$post({}, { init: { signal: AbortSignal.timeout(10_000) } })).ok) signOutPending.clear();
  } catch {
    // Still pending.
  } finally {
    leaveDevice();
  }
}

export async function deleteAccount() {
  const res = await api.api.account.$delete();
  if (!res.ok) throw await toApiError(res);
  leaveDevice();
}

/** On boot: the refresh cookie, if any, silently restores the session. No cookie means signed out. */
export function restoreSession() {
  refreshSession().catch(() => {
    markUnreachable();
    sessionStore.update({ ready: true });
  });
}

/** Everything fetched depends on who asks. */
export const invalidateUserData = (queryClient: QueryClient) => queryClient.invalidateQueries();
