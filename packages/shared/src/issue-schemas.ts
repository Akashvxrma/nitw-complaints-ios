import { z } from 'zod';
import type { Category } from './constants';
import { placeIdSchema } from './hostel-types';
import { categorySchema, severitySchema } from './schemas';
import { MAX_PHOTOS, storageKeySchema } from './upload-schemas';

export const TITLE_MAX = 120;
export const DETAILS_MAX = 2000;
export const OTHER_DETAILS_MIN = 15;
export const SPOT_MAX = 120;

/** FR-06: faults that often cannot be photographed. */
export const PHOTO_OPTIONAL_CATEGORIES: readonly Category[] = ['WIFI_NETWORK', 'ELECTRICAL', 'LIFT', 'PEST', 'MESS_HYGIENE'];

const dimension = z.number().int().positive().max(10_000).optional();

export const createIssueSchema = z
  .strictObject({
    /** Client-chosen, so a retry after a lost response cannot file the same report twice. */
    draftId: z.uuid(),
    /** Everything about the location (hostel, block, floor) is read from the registry, never from the client. */
    placeId: placeIdSchema,
    category: categorySchema,
    title: z.string().trim().min(3).max(TITLE_MAX),
    description: z.string().trim().max(DETAILS_MAX),
    severity: severitySchema,
    isPseudonymous: z.boolean(),
    /** Which cubicle, tap or fan, when the place alone is not enough. */
    spotNote: z.string().trim().max(SPOT_MAX),
    media: z.array(z.strictObject({ storageKey: storageKeySchema, width: dimension, height: dimension })).max(MAX_PHOTOS),
    turnstileToken: z.string().max(2048).optional(),
    /** FR-17: the suggestion this draft was pre-filled from, so acceptance can be recorded. */
    aiAnalysisId: z.uuid().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.category === 'OTHER' && v.description.length < OTHER_DETAILS_MIN) {
      ctx.addIssue({ code: 'custom', path: ['description'], message: `Describe the problem in at least ${OTHER_DETAILS_MIN} characters` });
    }
    if (v.media.length === 0 && !PHOTO_OPTIONAL_CATEGORIES.includes(v.category)) {
      ctx.addIssue({ code: 'custom', path: ['media'], message: 'This category needs a photo or video' });
    }
  });

export type CreateIssueInput = z.infer<typeof createIssueSchema>;

export type CreatedIssue = { publicId: string; evidence: string[] };
