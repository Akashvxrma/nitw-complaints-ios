import type { D1Database } from '@cloudflare/workers-types';
import { RateLimitError } from '@complaints/shared';
import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { scopedPseudonym } from './escrow';
import type { Config } from './config';
import type { AppEnv } from './types';

export type Limit = { limit: number; windowS: number };

/** The subject (an IP or user id) is stored as a keyed pseudonym, per scope and window: plain hashes of IPv4 addresses can be enumerated. */
export const counterKey = async (scope: string, subject: string, windowEnd: number, secret: string) =>
  `${scope}:${await scopedPseudonym('quota', `${scope}:${subject}:${windowEnd}`, secret)}`;

/** Fixed windows, the same for everyone, so a counter says nothing about when its requests were made. */
export const windowEnd = ({ windowS }: Limit, now: number) => (Math.floor(now / (windowS * 1000)) + 1) * windowS * 1000;

/** Counts one hit, or throws 429. One statement, so concurrent calls cannot overshoot. */
async function consume({ DB, ESCROW_ENCRYPTION_KEY }: Config, scope: string, subject: string, rule: Limit, now = Date.now()): Promise<void> {
  const end = windowEnd(rule, now);
  const { meta } = await DB
    .prepare('INSERT INTO rate_limit_counters (key, hits, expires_at) VALUES (?1, 1, ?2) ON CONFLICT (key) DO UPDATE SET hits = hits + 1 WHERE hits < ?3')
    .bind(await counterKey(scope, subject, end, ESCROW_ENCRYPTION_KEY), end, rule.limit)
    .run();
  if (!meta.changes) throw new RateLimitError('Too many requests. Try again later.', { retryAfterS: Math.ceil((end - now) / 1000) });
}

export async function purgeExpiredCounters(db: D1Database, now = Date.now()): Promise<number> {
  const { meta } = await db.prepare('DELETE FROM rate_limit_counters WHERE expires_at <= ?').bind(now).run();
  return meta.changes;
}

export const rateLimit = (scope: string, rule: Limit, subject: (c: Context<AppEnv>) => string) =>
  createMiddleware<AppEnv>(async (c, next) => {
    await consume(c.get('config'), scope, subject(c), rule);
    await next();
  });

/** Per signed-in person; use after requireAuth. */
export const userLimit = (scope: string, rule: Limit) => rateLimit(scope, rule, (c) => c.get('user')!.id);
/** Every staff write not limited more tightly by its own feature: far above real work, low enough to stop a stolen session. */
export const staffLimit = userLimit('staff', { limit: 600, windowS: 3600 });

/** The same bookkeeping for services that decide themselves when a hit counts. */
export const consumeFor = (config: Config, scope: string, userId: string, rule: Limit) => consume(config, scope, userId, rule);
