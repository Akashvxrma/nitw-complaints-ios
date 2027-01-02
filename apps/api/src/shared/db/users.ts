import { sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { NOTIFICATION_FREQUENCIES, USER_ROLES } from '@complaints/shared';
import { createdAt, id, timestamp } from './columns';

export const users = sqliteTable('users', {
  id: id(),
  emailDomain: text('email_domain', { enum: ['student.nitw.ac.in', 'nitw.ac.in'] }).notNull(),
  emailHash: text('email_hash').notNull().unique(),
  displayName: text('display_name').notNull(),
  role: text('role', { enum: USER_ROLES }).notNull().default('STUDENT'),
  assignedHostels: text('assigned_hostels', { mode: 'json' }).$type<string[]>(),
  assignedCategories: text('assigned_categories', { mode: 'json' }).$type<string[]>(),
  isSuspendedUntil: timestamp('is_suspended_until'),
  notificationFrequency: text('notification_frequency', { enum: NOTIFICATION_FREQUENCIES }).notNull().default('INSTANT'),
  /** The person deleted the account. Only signing in again opens it, without its room. */
  closedAt: timestamp('closed_at'),
  createdAt: createdAt(),
});

export const reporterIdentityEscrow = sqliteTable('reporter_identity_escrow', {
  reporterHmac: text('reporter_hmac').primaryKey(),
  encryptedUserId: text('encrypted_user_id').notNull(),
  createdAt: createdAt(),
});
