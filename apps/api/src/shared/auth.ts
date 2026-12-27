import { createMiddleware } from 'hono/factory';
import { Jwt } from 'hono/utils/jwt';
import { authUserSchema, ForbiddenError, UnauthorizedError, type AuthUser, type UserRole } from '@complaints/shared';
import type { Config } from './config';
import type { AppEnv } from './types';
import { loadViewer, type Viewer } from './viewer';

const ISSUER = 'nitw-complaints';
const AUDIENCE = 'nitw-complaints-api';
export const ACCESS_TTL_S = 15 * 60;

export function signAccessToken(user: AuthUser, config: Config): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return Jwt.sign(
    {
      sub: user.id,
      role: user.role,
      assignedHostels: user.assignedHostels,
      assignedCategories: user.assignedCategories,
      iss: ISSUER,
      aud: AUDIENCE,
      iat: now,
      exp: now + ACCESS_TTL_S,
    },
    config.JWT_SECRET,
    'HS256',
  );
}

async function verifyAccessToken(token: string, config: Config): Promise<AuthUser> {
  try {
    const claims = await Jwt.verify(token, config.JWT_SECRET, { alg: 'HS256', iss: ISSUER, aud: AUDIENCE });
    return authUserSchema.parse({ ...claims, id: claims.sub });
  } catch {
    throw new UnauthorizedError('Invalid or expired access token');
  }
}

/** Notes whose token was sent. A token that is sent but invalid is a 401 so clients refresh. */
export const optionalAuth = createMiddleware<AppEnv>(async (c, next) => {
  const header = c.req.header('Authorization');
  if (header) {
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedError('Malformed Authorization header');
    c.set('userId', (await verifyAccessToken(token, c.get('config'))).id);
  }
  await next();
});

const READ_METHODS = ['GET', 'HEAD', 'OPTIONS'];

/** Loads the caller from the database: role, scope, room and suspension are never taken from the token. */
export const requireAuth = createMiddleware<AppEnv & { Variables: { user: Viewer } }>(async (c, next) => {
  const userId = c.get('userId');
  const user = userId ? await loadViewer(c.get('config').DB, userId) : null;
  if (!user) throw new UnauthorizedError();
  if (!READ_METHODS.includes(c.req.method) && (user.suspendedUntil ?? 0) > Date.now()) {
    throw new ForbiddenError(`Account suspended until ${new Date(user.suspendedUntil!).toISOString().slice(0, 10)}`);
  }
  c.set('user', user);
  await next();
});

/** After requireAuth. */
export const requireRole = (...roles: UserRole[]) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const user = c.get('user');
    if (!user) throw new UnauthorizedError();
    if (!roles.includes(user.role)) throw new ForbiddenError('Your role cannot do this');
    await next();
  });
