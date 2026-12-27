// Part 8: role and resolver-scope assignment (/admin users panel and the grant-role bootstrap script).
import { z } from 'zod';
import { CATEGORIES, HOSTEL_CODES, USER_ROLES, type UserRole } from './constants';

const unique = <T extends z.ZodType>(item: T) => z.array(item).max(32).transform((v) => [...new Set(v)]);

/** RESOLVER: at least one hostel and one category. WARDEN: at least one hostel, every category. Others carry no scope. */
export const roleAssignmentSchema = z
  .strictObject({
    role: z.enum(USER_ROLES),
    assignedHostels: unique(z.enum(HOSTEL_CODES)).default([]),
    assignedCategories: unique(z.enum(CATEGORIES)).default([]),
    note: z.string().trim().max(500).default(''),
  })
  .superRefine((v, ctx) => {
    const fail = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    const scoped = v.role === 'RESOLVER' || v.role === 'WARDEN';
    if (scoped && !v.assignedHostels.length) fail('assignedHostels', 'Pick at least one hostel');
    if (!scoped && v.assignedHostels.length) fail('role', 'Only resolvers and wardens carry a hostel scope');
    if (v.role === 'RESOLVER' && !v.assignedCategories.length) fail('assignedCategories', 'A resolver needs at least one category');
    if (v.role !== 'RESOLVER' && v.assignedCategories.length) fail('assignedCategories', 'Only resolvers carry a category scope');
  });
export type RoleAssignment = z.output<typeof roleAssignmentSchema>;

/** `?q=`: a full address is matched by its keyed hash only; anything else searches display names. */
export const userSearchSchema = z.strictObject({ q: z.string().trim().min(2).max(120) });
export const userParamSchema = z.strictObject({ id: z.uuid() });

export type AdminUser = {
  id: string;
  displayName: string;
  emailDomain: string;
  role: UserRole;
  assignedHostels: string[];
  assignedCategories: string[];
  suspended: boolean;
};
