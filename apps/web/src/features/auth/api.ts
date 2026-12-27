import type { UserRole } from '@complaints/shared';
import type { QueryClient } from '@tanstack/react-query';
import { api, refreshSession } from '../../lib/api-client';
import { toApiError } from '../../lib/errors';
import { clearHome } from '../../lib/last-home';
import { sessionStore, setSession } from '../../lib/session';
import { clearWatchlist } from '../../lib/watchlist';
import { nativeGoogleSignOut } from '../../native/google';
import { forgetUser, markUnreachable } from '../report/outbox/owner';

async function sessionFrom(res: Awaited<ReturnType<typeof api.api.auth.google.$post>>) {
  if (!res.ok) throw await toApiError(res);
  setSession(await res.json());
}

export const signInWithGoogle = async (idToken: string, turnstileToken?: string) =>
  sessionFrom(await api.api.auth.google.$post({ json: { idToken, turnstileToken } }));

export const devSignIn = async (login: { role: UserRole; registered?: boolean }) => sessionFrom(await api.api.auth['dev-login'].$post({ json: login }));

export async function signOut() {
  try {
    const res = await api.api.auth.logout.$post();
    if (!res.ok) throw await toApiError(res);
  } finally {
    forgetUser();
    clearWatchlist();
    clearHome();
    void nativeGoogleSignOut();
    setSession(null); // the in-memory token goes even if the network call fails
  }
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
