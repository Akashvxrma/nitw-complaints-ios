import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * One counter per key and window. It holds no time of any request: a time here next to an anonymous complaint's
 * created_at would name its reporter. The key changes with every window, so days cannot be joined either.
 * The migration makes it WITHOUT ROWID, because a rowid would keep the order of requests.
 */
export const rateLimitCounters = sqliteTable(
  'rate_limit_counters',
  { key: text('key').primaryKey(), hits: integer('hits').notNull(), expiresAt: integer('expires_at').notNull() },
  (t) => [index('rate_limit_counters_expires_idx').on(t.expiresAt)],
);
