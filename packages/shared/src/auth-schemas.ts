import { z } from 'zod';
import { USER_ROLES } from './constants';
import type { Residence } from './resident-schemas';

export const ALLOWED_EMAIL_DOMAINS = ['student.nitw.ac.in', 'nitw.ac.in'] as const;
export const ANONYMOUS_AUTHOR = 'Anonymous resident';
/** Stands where the name of someone who deleted their account was. */
export const FORMER_RESIDENT = 'Former resident';

export const googleLoginSchema = z.strictObject({
  idToken: z.string().min(1).max(4096),
  turnstileToken: z.string().max(2048).optional(),
});

/** `registered` picks the second development student, who already lives in 1.8K. The first one has no room. */
export const devLoginSchema = z.strictObject({ role: z.enum(USER_ROLES), registered: z.boolean().optional() });

/** Claims carried by the access token; the minimum RBAC needs. */
export const authUserSchema = z.object({
  id: z.string(),
  role: z.enum(USER_ROLES),
  assignedHostels: z.array(z.string()),
  assignedCategories: z.array(z.string()),
});

export type AuthUser = z.infer<typeof authUserSchema>;
export type SessionUser = AuthUser & { displayName: string; /** Null until a student registers a room. */ residence: Residence | null; /** Had a room and was moved out: only staff can give another. */ movedOut?: boolean };
export type SessionResponse = { accessToken: string; user: SessionUser };
