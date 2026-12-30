import { ForbiddenError, NotFoundError, UnauthorizedError, type AuthUser, type SessionResponse, type SessionUser, type UserRole } from '@complaints/shared';
import { signAccessToken } from '../../shared/auth';
import { devBypass, type Config } from '../../shared/config';
import { findResidence } from '../../shared/db/residence-rows';
import { emailHash, scopedPseudonym, sha256Hex } from '../../shared/escrow';
import { logger } from '../../shared/logger';
import { verifyGoogleIdToken } from './google';
import { applyMove, hasHistory } from '../residence/repository';
import * as repo from './repository';
import { verifyTurnstile } from '../../shared/turnstile';

export const REFRESH_TTL_S = 14 * 24 * 60 * 60;
type DevLogin = { role: UserRole; registered?: boolean };
export type IssuedSession = SessionResponse & { refreshToken: string };
type UserRow = NonNullable<Awaited<ReturnType<typeof repo.findUser>>>;

const toSessionUser = async (config: Config, u: UserRow): Promise<SessionUser> => {
  const residence = await findResidence(config.DB, u.id);
  const movedOut = !residence && (await hasHistory(config.DB, u.id)).moves > 0;
  return {
    id: u.id,
    displayName: u.displayName,
    role: u.role,
    assignedHostels: u.assignedHostels ?? [],
    assignedCategories: u.assignedCategories ?? [],
    residence,
    ...(movedOut ? { movedOut } : {}),
  };
};

function assertActive(u: UserRow) {
  if (u.isSuspendedUntil && u.isSuspendedUntil > new Date()) throw new ForbiddenError('Account suspended');
}

const randomSecret = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** How long a replaced token still leads to its successor: two tabs at once, or a reply lost on hostel Wi-Fi. */
const ROTATION_GRACE_MS = 60_000;

/**
 * Each token's successor is derived from it with the server's key. A repeat of the last token within the grace period gets
 * the same successor, so every tab ends up with the one live token and nothing readable has to be stored.
 */
const successor = (config: Config, sessionId: string, secret: string) => scopedPseudonym('refresh', `${sessionId}:${secret}`, config.ESCROW_ENCRYPTION_KEY);

async function start(config: Config, u: UserRow): Promise<IssuedSession> {
  assertActive(u);
  const [sessionId, secret] = [crypto.randomUUID(), randomSecret()];
  await repo.createSession(config.DB, { id: sessionId, userId: u.id, refreshTokenHash: await sha256Hex(secret), expiresAt: new Date(Date.now() + REFRESH_TTL_S * 1000) });
  return issued(config, u, sessionId, secret);
}

async function issued(config: Config, u: UserRow, sessionId: string, secret: string): Promise<IssuedSession> {
  const user = await toSessionUser(config, u);
  return { accessToken: await signAccessToken(user, config), user, refreshToken: `${sessionId}.${secret}` };
}

/** A stale token for a live family means it was copied: kill the family. */
async function reuse(config: Config, sessionId: string) {
  await repo.revokeSession(config.DB, sessionId);
  logger.error('refresh token reuse; session revoked', { session_id: sessionId });
  return new UnauthorizedError('Session expired, sign in again');
}

/** Keyed lookup hash; a pre-HMAC row for the same address is re-keyed first so the account carries over. */
async function keyedEmailHash(config: Config, email: string): Promise<string> {
  const keyed = await emailHash(email, config.ESCROW_ENCRYPTION_KEY);
  await repo.upgradeEmailHash(config.DB, await sha256Hex(email.trim().toLowerCase()), keyed);
  return keyed;
}

export async function loginWithGoogle(config: Config, input: { idToken: string; turnstileToken?: string }, ip?: string) {
  if (!devBypass(config)) await verifyTurnstile(input.turnstileToken, config.TURNSTILE_SECRET_KEY, ip);
  const google = await verifyGoogleIdToken(input.idToken, config.GOOGLE_CLIENT_ID);
  const user = await repo.upsertUser(config.DB, {
    emailDomain: google.domain,
    emailHash: await keyedEmailHash(config, google.email),
    displayName: google.name ?? 'NITW Member',
    role: google.domain === 'student.nitw.ac.in' ? 'STUDENT' : 'STAFF',
  });
  return start(config, user);
}

const DEV_SCOPE: Partial<Record<UserRole, Pick<AuthUser, 'assignedHostels' | 'assignedCategories'>>> = {
  RESOLVER: { assignedHostels: ['K18'], assignedCategories: ['WASHROOM', 'WATER_SUPPLY', 'ELECTRICAL'] },
  WARDEN: { assignedHostels: ['K18'], assignedCategories: [] },
};

/** The second dev student lives here, so the feed and reporting can be tried without onboarding first. */
const DEV_ROOM = 'K18-B-08-R20';

/**
 * Local role switcher. 404 unless development + DEV_AUTH_BYPASS, so it is invisible elsewhere. The plain student has no
 * room, to try onboarding; `registered` is another student who already lives in 1.8K.
 */
export async function devLogin(config: Config, { role, registered = false }: DevLogin) {
  if (!devBypass(config)) throw new NotFoundError('Route not found');
  const resident = registered && role === 'STUDENT';
  const user = await repo.upsertUser(
    config.DB,
    {
      emailDomain: role === 'STUDENT' ? 'student.nitw.ac.in' : 'nitw.ac.in',
      emailHash: await keyedEmailHash(config, `dev-${role.toLowerCase()}${resident ? '-resident' : ''}@dev.invalid`),
      displayName: resident ? 'Sample resident' : `Sample ${role.toLowerCase()}`,
      role,
      assignedHostels: DEV_SCOPE[role]?.assignedHostels ?? [],
      assignedCategories: DEV_SCOPE[role]?.assignedCategories ?? [],
    },
    true,
  );
  // Registers once; on later logins both moves are refused and the room stays whatever it is by then. The second gives a
  // room back after trying out account deletion, which leaves the one registration used.
  if (resident) {
    const move = { userId: user.id, from: null, to: DEV_ROOM, note: null, actorId: user.id, now: Date.now() };
    if (!(await applyMove(config.DB, { ...move, source: 'REGISTER' }))) await applyMove(config.DB, { ...move, source: 'STAFF_MOVE', note: 'Sample room given back' });
  }
  return start(config, user);
}

/** `<session id>.<secret>`; anything else is treated as no session. */
function parseRefresh(token: string | undefined) {
  const [sessionId, secret, extra] = token?.split('.') ?? [];
  return sessionId && secret && extra === undefined ? { sessionId, secret } : null;
}

export async function refreshSession(config: Config, token: string | undefined) {
  const parsed = parseRefresh(token);
  if (!parsed) throw new UnauthorizedError('No session');
  const { sessionId, secret } = parsed;
  const live = async () => {
    const session = await repo.findSession(config.DB, sessionId);
    if (!session || session.revokedAt || session.expiresAt <= new Date()) throw new UnauthorizedError('Session expired, sign in again');
    return session;
  };
  const session = await live();
  const user = await repo.findUser(config.DB, session.userId);
  if (!user) throw new UnauthorizedError('Session expired, sign in again');
  assertActive(user);

  const [hash, next] = [await sha256Hex(secret), await successor(config, sessionId, secret)];
  const nextHash = await sha256Hex(next);
  const rotated = hash === session.refreshTokenHash && (await repo.rotateSession(config.DB, sessionId, hash, nextHash));
  if (!rotated) {
    const { refreshTokenHash, rotatedAt } = await live();
    const justReplaced = refreshTokenHash === nextHash && rotatedAt !== null && Date.now() - rotatedAt.getTime() <= ROTATION_GRACE_MS;
    if (!justReplaced) throw await reuse(config, sessionId);
  }
  return issued(config, user, sessionId, next);
}

export async function logout(config: Config, token: string | undefined) {
  const parsed = parseRefresh(token);
  if (!parsed) return;
  const session = await repo.findSession(config.DB, parsed.sessionId);
  // Only the holder of the current token can end the session; anything else is ignored.
  if (session?.refreshTokenHash === (await sha256Hex(parsed.secret))) await repo.revokeSession(config.DB, parsed.sessionId);
}

export async function currentUser(config: Config, id: string): Promise<SessionUser> {
  const user = await repo.findUser(config.DB, id);
  if (!user) throw new UnauthorizedError();
  assertActive(user);
  return toSessionUser(config, user);
}
