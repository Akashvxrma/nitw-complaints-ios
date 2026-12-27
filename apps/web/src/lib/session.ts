// The access token lives only in this module's memory: never storage, never URLs.
// The httpOnly refresh cookie (Path=/api/auth) restores it after a reload.
import type { Residence, SessionResponse, SessionUser } from '@complaints/shared';
import { useSyncExternalStore } from 'react';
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

type Fetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
const urlOf = (input: RequestInfo | URL) => new URL(input instanceof Request ? input.url : String(input));

/** fetch that sends the bearer token and, on 401, refreshes once (shared by concurrent callers) and retries once. */
export function createAuthFetch(baseUrl: string, fetchImpl: Fetch = (...args) => fetch(...args)) {
  let inflight: Promise<boolean> | null = null;

  function refresh(): Promise<boolean> {
    inflight ??= fetchImpl(new URL('/api/auth/refresh', baseUrl), { method: 'POST', credentials: 'include' })
      .then(async (res) => {
        // 200 = new session; 204 = no session cookie; 401 = dead token.
        const ok = res.status === 200;
        // The server says there is no session any more (expired, revoked, suspended). A 5xx or a lost network says nothing.
        if ([204, 401, 403].includes(res.status)) {
          clearWatchlist();
          clearHome();
        }
        setSession(ok ? ((await res.json()) as SessionResponse) : null);
        return ok;
      })
      .finally(() => {
        inflight = null;
      });
    return inflight;
  }

  async function authFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    // A refresh in flight (e.g. the boot restore) decides which token to send; its outcome is handled by its caller.
    if (inflight) await Promise.allSettled([inflight]);
    const send = (token: string | null) => {
      const headers = new Headers(init?.headers);
      if (token) headers.set('Authorization', `Bearer ${token}`);
      return fetchImpl(input, { ...init, headers, credentials: 'include' });
    };
    const sentWith = state.token;
    const res = await send(sentWith);
    // Auth endpoints report their own 401s; retrying them would loop.
    if (res.status !== 401 || urlOf(input).pathname.startsWith('/api/auth/')) return res;
    // Another caller may already have refreshed while this request was in flight.
    const ok = state.token && state.token !== sentWith ? true : await refresh();
    if (ok) return send(state.token);
    sessionStore.update({ authRequired: true });
    return res;
  }

  return { authFetch, refresh };
}
