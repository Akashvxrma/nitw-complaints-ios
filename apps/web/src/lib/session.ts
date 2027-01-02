// The access token lives only in this module's memory: never storage, never URLs.
// The httpOnly refresh cookie (Path=/api/auth) restores it after a reload.
import type { Residence, SessionResponse, SessionUser } from '@complaints/shared';
import { useSyncExternalStore } from 'react';
import { ApiError, toApiError } from './errors';
import { clearHome } from './last-home';
import { clearWatchlist } from './watchlist';

type State = { token: string | null; user: SessionUser | null; ready: boolean; authRequired: boolean; /** Had a room and lost it: only the hostel office can give them another. */ movedOut: boolean };

let state: State = { token: null, user: null, ready: false, authRequired: false, movedOut: false };
const listeners = new Set<() => void>();

export const sessionStore = {
  get: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  update(next: Partial<State>) {
    state = { ...state, ...next };
    listeners.forEach((l) => l());
  },
};

export const setSession = (s: SessionResponse | null) =>
  sessionStore.update({
    token: s?.accessToken ?? null, user: s?.user ?? null, ready: true, authRequired: false,
    // A refresh does not say it again, so it is kept for as long as the same person has no room.
    movedOut: !!s?.user.movedOut || !!s && s.user.id === state.user?.id && !s.user.residence && (state.movedOut || state.user.residence !== null),
  });

/** After registering or moving: the room is part of the session, so every page follows at once. */
export function setResidence(residence: Residence | null) {
  if (state.user) sessionStore.update({ user: { ...state.user, residence }, movedOut: !residence && (state.movedOut || state.user.residence !== null) });
}

export const useSession = () => useSyncExternalStore(sessionStore.subscribe, sessionStore.get);

const REFRESH_TIMEOUT_MS = 15_000;
/** Wi-Fi that reports "online" while nothing gets through would otherwise leave a page loading for minutes. */
const REQUEST_TIMEOUT_MS = 20_000;
const SIGN_OUT_KEY = 'hostel-sign-out-pending';
// Optional access: the tests have no window.
const storage = () => globalThis.window?.localStorage;
/** Someone signed out here and the server has not heard of it yet, so its cookie may still work. */
export const signOutPending = {
  get: () => storage()?.getItem(SIGN_OUT_KEY) === '1',
  set: () => storage()?.setItem(SIGN_OUT_KEY, '1'),
  clear: () => storage()?.removeItem(SIGN_OUT_KEY),
};

type Fetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
const urlOf = (input: RequestInfo | URL) => new URL(input instanceof Request ? input.url : String(input));

/** fetch that sends the bearer token and, on 401, refreshes once (shared by concurrent callers) and retries once. */
export function createAuthFetch(baseUrl: string, fetchImpl: Fetch = (...args) => fetch(...args)) {
  let inflight: Promise<boolean> | null = null;

  const post = (path: string) => fetchImpl(new URL(path, baseUrl), { method: 'POST', credentials: 'include', signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS) });

  async function restore(): Promise<boolean> {
    if (signOutPending.get()) {
      // Signed out while the server was out of reach: finish that, and never bring the session back.
      setSession(null);
      if ((await post('/api/auth/logout')).ok) signOutPending.clear();
      return false;
    }
    const res = await post('/api/auth/refresh');
    // 200 = new session; 204 = no session cookie; 401 = dead token; 403 = suspended.
    if (res.status === 200) {
      setSession((await res.json()) as SessionResponse);
      return true;
    }
    // Anything else, such as a 5xx or a 429, says nothing about the session, so nobody is signed out by it.
    if (![204, 401, 403].includes(res.status)) throw await toApiError(res);
    clearWatchlist();
    clearHome();
    setSession(null);
    return false;
  }

  /** One at a time in this tab, and across tabs where the browser has locks: they share the one cookie. */
  function refresh(): Promise<boolean> {
    const locks = globalThis.navigator?.locks as LockManager | undefined;
    inflight ??= Promise.resolve(locks ? locks.request('session-refresh', restore) : restore()).finally(() => {
      inflight = null;
    });
    return inflight;
  }

  async function authFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const auth = urlOf(input).pathname.startsWith('/api/auth/');
    // Another tab can sign in as someone else, and a refresh then brings that person here. What one person asked for
    // is never sent in the name of the next.
    const asker = state.user?.id;
    const changedHands = () => !auth && !!asker && !!state.user && state.user.id !== asker;
    // A refresh in flight (e.g. the boot restore) decides which token to send; its outcome is handled by its caller.
    if (inflight) await Promise.allSettled([inflight]);
    if (changedHands()) throw new ApiError(401);
    const send = (token: string | null) => {
      const headers = new Headers(init?.headers);
      if (token) headers.set('Authorization', `Bearer ${token}`);
      return fetchImpl(input, { ...init, headers, credentials: 'include', signal: init?.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    };
    const sentWith = state.token;
    const res = await send(sentWith);
    // Auth endpoints report their own 401s; retrying them would loop.
    if (res.status !== 401 || auth) return res;
    // Another caller may already have refreshed while this request was in flight.
    const ok = state.token && state.token !== sentWith ? true : await refresh();
    if (changedHands()) return res;
    if (ok) return send(state.token);
    sessionStore.update({ authRequired: true });
    return res;
  }

  return { authFetch, refresh };
}
