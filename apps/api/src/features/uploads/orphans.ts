// Photos and videos uploaded for a report that was never sent. They are private and nobody can use them, so they go.
import type { Config } from '../../shared/config';
import { findAttachedKeys } from './repository';

const KEEP_MS = 24 * 3600_000; // far longer than any report takes to send after its upload
const PAGES = 2;
const PAGE_SIZE = 100; // small enough for a run's 10 ms of CPU

/**
 * Looks at up to 200 files a run, about 19,000 a day. It starts at a random key and wraps round, so a larger bucket is covered
 * over several days without remembering where the last run stopped.
 */
export async function purgeOrphanUploads(config: Config, now = Date.now(), from: string = crypto.randomUUID()): Promise<number> {
  let deleted = 0;
  let startAfter: string | undefined = from;
  let wrapped = false;
  for (let page = 0; page < PAGES; page++) {
    const { objects, truncated } = await config.MEDIA_BUCKET.list({ startAfter, limit: PAGE_SIZE });
    const old = objects.filter((o) => o.uploaded.getTime() <= now - KEEP_MS).map((o) => o.key);
    const attached = old.length ? await findAttachedKeys(config.DB, old) : new Set<string>();
    const orphans = old.filter((key) => !attached.has(key));
    if (orphans.length) await config.MEDIA_BUCKET.delete(orphans);
    deleted += orphans.length;
    if (truncated) startAfter = objects.at(-1)?.key;
    else if (wrapped) break;
    else {
      wrapped = true;
      startAfter = undefined;
    }
  }
  return deleted;
}
