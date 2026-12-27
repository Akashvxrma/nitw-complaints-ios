// The cursor is opaque to clients. `at` is the first page's clock: hot scores decay, so every later page must be scored at
// the same instant or a post could move across the page boundary.
import { FEED_SORTS, ValidationError, type FeedSort } from '@complaints/shared';
import { z } from 'zod';

const cursorSchema = z.tuple([z.enum(FEED_SORTS), z.number().int().positive(), z.number(), z.number().int(), z.string().max(24)]);
export type FeedCursor = { sort: FeedSort; at: number; key: number; createdAt: number; publicId: string };

export const encodeCursor = ({ sort, at, key, createdAt, publicId }: FeedCursor): string =>
  btoa(JSON.stringify([sort, at, key, createdAt, publicId])).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

export function decodeCursor(text: string, sort: FeedSort): FeedCursor {
  const bad = () => new ValidationError('That page is no longer available. Reload the feed.', [{ path: 'cursor', message: 'Invalid cursor' }]);
  let raw: unknown;
  try {
    raw = JSON.parse(atob(text.replaceAll('-', '+').replaceAll('_', '/')));
  } catch {
    throw bad();
  }
  const parsed = cursorSchema.safeParse(raw);
  if (!parsed.success || parsed.data[0] !== sort) throw bad();
  const [, at, key, createdAt, publicId] = parsed.data;
  return { sort, at, key, createdAt, publicId };
}
