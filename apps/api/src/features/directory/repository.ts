import type { D1Database } from '@cloudflare/workers-types';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { contactReports, escalationContacts } from '../../shared/db/schema';

export function listContacts(db: D1Database) {
  return drizzle(db)
    .select()
    .from(escalationContacts)
    .where(eq(escalationContacts.active, true))
    .orderBy(asc(escalationContacts.officeName), asc(escalationContacts.tier));
}

export async function contactExists(db: D1Database, id: string) {
  const rows = await drizzle(db).select({ id: escalationContacts.id }).from(escalationContacts)
    .where(and(eq(escalationContacts.id, id), eq(escalationContacts.active, true))).limit(1);
  return rows.length > 0;
}

export const insertContactReport = (db: D1Database, row: typeof contactReports.$inferInsert) => drizzle(db).insert(contactReports).values(row);

export const listAllContacts = (db: D1Database) =>
  drizzle(db).select().from(escalationContacts).orderBy(asc(escalationContacts.hostelCode), asc(escalationContacts.tier), asc(escalationContacts.id));

export const listOpenContactReports = (db: D1Database) =>
  drizzle(db).select({ contactId: contactReports.contactId, note: contactReports.note }).from(contactReports).where(isNull(contactReports.resolvedAt));

/** False when there is no such contact. A confirmation also closes its open "wrong info" reports. */
export async function updateContact(db: D1Database, id: string, set: Partial<typeof escalationContacts.$inferInsert>) {
  const d = drizzle(db);
  const [rows] = await d.batch([
    d.update(escalationContacts).set(set).where(eq(escalationContacts.id, id)).returning({ id: escalationContacts.id }),
    ...(set.verifiedAt
      ? [d.update(contactReports).set({ resolvedAt: set.verifiedAt }).where(and(eq(contactReports.contactId, id), isNull(contactReports.resolvedAt)))]
      : []),
  ]);
  return rows.length === 1;
}
