// Part 4 request bodies (Zod, validated at the API boundary) and response shapes shared with the web app.
import { z } from 'zod';
import type { SlaProgress } from './sla';
import type { LadderContact } from './triage-schemas';
import type { Category, IssueStatus, Severity, UserRole } from './constants';
import type { PlaceView } from './feed-schemas';
import { placeIdSchema } from './hostel-types';
import { REPORT_KINDS, STATUS_EVENTS } from './constants';
import { ARCHIVE_REASONS, type ArchiveReason } from './lifecycle';
import { categorySchema, issueStatusSchema, publicIdSchema, severitySchema } from './schemas';
import { MAX_PHOTOS, storageKeySchema, type MediaType } from './upload-schemas';

const dimension = z.number().int().positive().max(10_000).optional();
const mediaRef = z.strictObject({ storageKey: storageKeySchema, width: dimension, height: dimension });

export const NOTE_MAX = 1000;
export const DISPUTE_NOTE_MIN = 5;

export const issueParamSchema = z.object({ publicId: publicIdSchema });

export const duplicatesQuerySchema = z.object({
  placeId: placeIdSchema,
  category: categorySchema,
});

export const observeSchema = z.strictObject({
  note: z.string().trim().max(500).default(''),
  severityVote: severitySchema.optional(),
  isPseudonymous: z.boolean().default(false),
  media: z.array(mediaRef).max(1).default([]),
  turnstileToken: z.string().max(2048).optional(),
});

export const statusChangeSchema = z.strictObject({
  to: issueStatusSchema,
  note: z.string().trim().max(NOTE_MAX).default(''),
  /** FR-14: an authorised resolver's explicit instant fix is the only way from Open straight to Resolved. */
  instantFix: z.boolean().default(false),
  archiveReason: z.enum(ARCHIVE_REASONS).optional(),
  afterMedia: z.array(mediaRef).max(MAX_PHOTOS).default([]),
  /** FR-15 diagnostic reference (ticket, meter reading) for note-proof categories. */
  resolutionRef: z.string().trim().max(120).optional(),
  /** FR-15 edge case: two distinct ADMINs; the first call requests, the second resolves as "Pending photo proof". */
  emergencyOverride: z.boolean().default(false),
});

export const verifySchema = z
  .strictObject({
    verdict: z.enum(['VERIFIED', 'STILL_BROKEN']),
    note: z.string().trim().max(500).default(''),
    isPseudonymous: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    if (v.verdict === 'STILL_BROKEN' && v.note.length < DISPUTE_NOTE_MIN) {
      ctx.addIssue({ code: 'custom', path: ['note'], message: 'Say briefly what is still broken' });
    }
  });

export type DuplicatesQuery = z.infer<typeof duplicatesQuerySchema>;
export type ObserveInput = z.infer<typeof observeSchema>;
export type StatusChangeInput = z.infer<typeof statusChangeSchema>;
export type VerifyInput = z.infer<typeof verifySchema>;

export type EvidencePhase = 'BEFORE' | 'OBSERVATION' | 'AFTER';
export type EvidenceItem = { url: string; phase: EvidencePhase; mediaType: MediaType; width: number | null; height: number | null; createdAt: number };
export type ReportItem = { kind: (typeof REPORT_KINDS)[number]; authorLabel: string; body: string | null; severityVote: Severity | null; createdAt: number };
export type HistoryItem = {
  eventType: (typeof STATUS_EVENTS)[number];
  fromStatus: IssueStatus | null;
  toStatus: IssueStatus | null;
  note: string | null;
  actorLabel: string;
  actorRole: UserRole | null;
  createdAt: number;
};

/** What the signed-in caller may do here; null when signed out. */
export type ViewerState = {
  isCreator: boolean;
  canUpvote: boolean;
  hasUpvoted: boolean;
  canObserve: boolean;
  hasObserved: boolean;
  canVerify: boolean;
  hasVoted: boolean;
  canManage: boolean;
  allowedNext: IssueStatus[];
  hasFlagged: boolean;
};

export type IssueDetail = {
  publicId: string;
  title: string;
  description: string;
  category: Category;
  severity: Severity;
  status: IssueStatus;
  place: PlaceView;
  spotNote: string | null;
  authorDisplay: string;
  upvotes: number;
  detailCount: number;
  verifiedCount: number;
  disputedCount: number;
  reopenCount: number;
  resolutionCycle: number;
  verifiedResolved: boolean;
  chronicReopen: boolean;
  pendingPhotoProof: boolean;
  archiveReason: ArchiveReason | null;
  escalationTier: number;
  slaDueAt: number | null;
  sla: SlaProgress | null;
  /** Tiers 1 to 4 for this hostel and category. */
  ladder: LadderContact[];
  externalTicketRef: string | null;
  waitingPartsEta: number | null;
  createdAt: number;
  updatedAt: number;
  acknowledgedAt: number | null;
  resolvedAt: number | null;
  mergedIntoPublicId: string | null;
  /** 'flagged' hides the media behind a click-to-reveal warning (FR-27). */
  moderationState: 'published' | 'flagged' | 'rejected';
  evidence: EvidenceItem[];
  reports: ReportItem[];
  history: HistoryItem[];
  viewer: ViewerState | null;
};

export type DuplicateCandidate = {
  publicId: string;
  title: string;
  category: Category;
  status: IssueStatus;
  /** The same place, or a linked category on the same block and floor. */
  match: 'same_place' | 'same_floor';
  placeLabel: string;
  upvotes: number;
  hasUpvoted: boolean;
  createdAt: number;
  thumbnailUrl: string | null;
};

export type ObserveResult = { detailCount: number; upvotes: number };
export type StatusChangeResult = {
  status: IssueStatus;
  resolutionCycle: number;
  pendingPhotoProof: boolean;
  /** True: the emergency override was recorded and a second moderator must approve it; nothing else changed. */
  overrideRequested: boolean;
};
export type VerifyResult = {
  status: IssueStatus;
  verifiedCount: number;
  disputedCount: number;
  verifiedResolved: boolean;
  reopened: boolean;
  chronicReopen: boolean;
};
