// Which page someone must see first. The API refuses the rest anyway; this saves them the refusal.
import type { SessionUser } from '@complaints/shared';

const SIGNED_OUT = ['/auth', '/privacy', '/help'];
/** Open to a student who has no room yet: who to call must never wait for a form. */
const NO_ROOM = ['/register', '/directory', ...SIGNED_OUT];
/** These work, or say something useful, before the session is known. */
export const showsEarly = (pathname: string) => pathname === '/report' || SIGNED_OUT.includes(pathname);

type Who = { user: Pick<SessionUser, 'role' | 'residence'> | null; ready: boolean; /** The server never answered and this browser knows who was here. */ offline: boolean };

/** Nothing can be read signed out, and a student without a room registers one before anything else. */
export function gate({ user, ready, offline }: Who, pathname: string): '/auth' | '/register' | null {
  if (!ready) return null;
  if (!user) return SIGNED_OUT.includes(pathname) || (offline && ['/report', '/my-room'].includes(pathname)) ? null : '/auth';
  if (user.role === 'STUDENT' && !user.residence) return NO_ROOM.includes(pathname) ? null : '/register';
  return null;
}
