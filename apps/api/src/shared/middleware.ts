import { createMiddleware } from 'hono/factory';
import { cors } from 'hono/cors';
import { loadConfig } from './config';
import { loggedPath, logger } from './logger';
import type { AppEnv } from './types';

export const requestLogger = createMiddleware<AppEnv>(async (c, next) => {
  const start = Date.now();
  await next();
  logger.info('request', {
    request_id: c.get('requestId'),
    method: c.req.method,
    path: loggedPath(c.req.path),
    status: c.res.status,
    duration_ms: Date.now() - start,
  });
});

/** Workers expose env per request, so validation runs here, before any route. */
export const config = createMiddleware<AppEnv>(async (c, next) => {
  c.set('config', loadConfig(c.env));
  await next();
});

export const corsAllowList = createMiddleware<AppEnv>((c, next) => {
  const allowed = c.get('config').ALLOWED_ORIGINS;
  return cors({
    origin: (origin) => (allowed.includes(origin) ? origin : null),
    allowHeaders: ['Content-Type', 'Authorization', 'X-Upload-Token'],
    exposeHeaders: ['X-Request-Id'],
    // The refresh cookie rides on credentialed requests; safe only because origin is an allow-list.
    credentials: true,
    maxAge: 600,
  })(c, next);
});
