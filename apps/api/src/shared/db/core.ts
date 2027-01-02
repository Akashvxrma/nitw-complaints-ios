import { sql } from 'drizzle-orm';
import { check, foreignKey, index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { ARCHIVE_REASONS, CATEGORIES, HOSTEL_CODES, ISSUE_STATUSES, PLACE_KINDS, SEVERITIES } from '@complaints/shared';
import { bool, createdAt, id, timestamp } from './columns';
import { hostels, places } from './hostels';
import { users } from './users';

export const issues = sqliteTable(
  'issues',
  {
    id: id(),
    publicId: text('public_id').notNull().unique(),
    category: text('category', { enum: CATEGORIES }).notNull(),
    title: text('title', { length: 120 }).notNull(),
    description: text('description', { length: 2000 }).notNull(),
    severity: text('severity', { enum: SEVERITIES }).notNull(),
    status: text('status', { enum: ISSUE_STATUSES }).notNull().default('Open'),
    moderationState: text('moderation_state', { enum: ['published', 'flagged', 'rejected'] })
      .notNull()
      .default('published'),
    /** hostel, block, floor and kind are copied from the place at filing, so the feed filters on one table. */
    hostelCode: text('hostel_code', { enum: HOSTEL_CODES }).notNull().references(() => hostels.hostelCode),
    block: text('block').notNull(),
    floor: integer('floor').notNull(),
    placeId: text('place_id').notNull().references(() => places.id),
    placeKind: text('place_kind', { enum: PLACE_KINDS }).notNull(),
    spotNote: text('spot_note'),
    creatorUserId: text('creator_user_id').references(() => users.id),
    isPseudonymous: bool('is_pseudonymous').notNull().default(false),
    reporterHmac: text('reporter_hmac'),
    primaryImageKey: text('primary_image_key'),
    /** Always the number of issue_upvotes rows: every write recounts in the same batch. */
    upvoteCount: integer('upvote_count').notNull().default(0),
    /** Details other residents added, not counting the first report. */
    detailCount: integer('detail_count').notNull().default(0),
    verifiedCount: integer('verified_count').notNull().default(0),
    disputedCount: integer('disputed_count').notNull().default(0),
    reopenCount: integer('reopen_count').notNull().default(0),
    /** FR-16: votes count per cycle; each reopen starts a new one. */
    resolutionCycle: integer('resolution_cycle').notNull().default(1),
    /** Conflict-of-interest guard: whoever resolved the current cycle cannot verify it. Staff only, never a reporter. */
    resolvedByUserId: text('resolved_by_user_id').references(() => users.id),
    verifiedAt: timestamp('verified_at'),
    chronicReopen: bool('chronic_reopen').notNull().default(false),
    pendingPhotoProof: bool('pending_photo_proof').notNull().default(false),
    archiveReason: text('archive_reason', { enum: ARCHIVE_REASONS }),
    slaDueAt: timestamp('sla_due_at'),
    /** Start of the current SLA window; escalation thresholds are shares of (due - start). */
    slaStartedAt: timestamp('sla_started_at'),
    /** FR-24 WAITING_PARTS: the clock is stopped until then; at most SLA.pauseCapDays in total. */
    slaPausedUntil: timestamp('sla_paused_until'),
    slaPauseReason: text('sla_pause_reason', { enum: ['WAITING_PARTS'] }),
    waitingPartsEta: timestamp('waiting_parts_eta'),
    slaPauseTotalDays: integer('sla_pause_total_days').notNull().default(0),
    escalationTier: integer('escalation_tier').notNull().default(1),
    externalTicketRef: text('external_ticket_ref'),
    mergedIntoIssueId: text('merged_into_issue_id'),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at').notNull().$defaultFn(() => new Date()).$onUpdateFn(() => new Date()),
    acknowledgedAt: timestamp('acknowledged_at'),
    resolvedAt: timestamp('resolved_at'),
  },
  (t) => [
    foreignKey({ columns: [t.mergedIntoIssueId], foreignColumns: [t.id] }),
    check('issues_escalation_tier_range', sql`${t.escalationTier} BETWEEN 1 AND 4`),
    // docs/architecture.md: the room gives an anonymous reporter away, so the database refuses the pair too.
    check('issues_no_anonymous_bedroom', sql`NOT (${t.isPseudonymous} = 1 AND ${t.placeKind} = 'ROOM')`),
    check('issues_pseudonymity', sql`${t.isPseudonymous} = 0 OR ${t.creatorUserId} IS NULL`),
    // Feed: one hostel, by state, newest first; and most wanted first. Hot is scored over the same hostel + status range.
    index('issues_feed_new_idx').on(t.hostelCode, t.status, t.createdAt),
    index('issues_feed_top_idx').on(t.hostelCode, t.upvoteCount, t.createdAt),
    index('issues_floor_idx').on(t.hostelCode, t.block, t.floor, t.status),
    index('issues_place_idx').on(t.placeId, t.status),
    index('issues_status_sla_idx').on(t.status, t.slaDueAt),
    index('issues_creator_idx').on(t.creatorUserId),
    index('issues_merged_idx').on(t.mergedIntoIssueId).where(sql`merged_into_issue_id IS NOT NULL`),
    // Hot paths read open complaints only, so what was closed long ago costs nothing. A query must spell the status test
    // as a literal (shared/db/issue-rows.ts `stillOpen`), or SQLite cannot use these.
    index('issues_open_idx').on(t.hostelCode, t.createdAt).where(sql`status NOT IN ('Resolved', 'Archived')`),
    index('issues_escalation_idx').on(t.slaDueAt).where(sql`status NOT IN ('Resolved', 'Archived') AND escalation_tier < 3`),
  ],
);

/** One row per resident and complaint. The voter is a hash keyed per complaint, never a user id: no join across complaints. */
export const issueUpvotes = sqliteTable(
  'issue_upvotes',
  {
    issueId: text('issue_id').notNull().references(() => issues.id),
    /** escrow.issueUpvoteHmac */
    voterHmac: text('voter_hmac').notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.issueId, t.voterHmac] })],
);
