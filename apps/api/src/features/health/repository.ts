import type { D1Database } from '@cloudflare/workers-types';
import { drizzle } from 'drizzle-orm/d1';
import { hostels } from '../../shared/db/schema';

/** Reads a seeded row, so a database that was never migrated or seeded is not ready. */
export async function pingDatabase(db: D1Database): Promise<void> {
  const [hostel] = await drizzle(db).select({ code: hostels.hostelCode }).from(hostels).limit(1);
  if (!hostel) throw new Error('No hostels: the database has not been seeded');
}
