// What a warden or the admin is about to do, in words, and what stops it. Pure; the API re-checks every rule.
import { CATEGORY_LABELS, type AdminUser, type ArchiveReason, type FlagReason, type HostelCode, type IssueDetail, type UserRole } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';
import { roleLabel } from '../auth/roles';

export const ARCHIVE_WORDS: Record<ArchiveReason, string> = { DUPLICATE: 'duplicate', SPAM: 'spam', INVALID_LOCATION: 'wrong place', OBSOLETE: 'out of date' };
export const FLAG_WORDS: Record<FlagReason, string> = { SPAM: 'spam', INAPPROPRIATE: 'inappropriate', PRIVATE_SPACE: 'shows a private space' };

type Mergeable = Pick<IssueDetail, 'publicId' | 'status' | 'moderationState' | 'mergedIntoPublicId' | 'place'>;

/** Why these two cannot be merged, or null when they can. */
export function mergeProblem(source: Mergeable, target: Mergeable): string | null {
  if (source.mergedIntoPublicId) return `${source.publicId} is already merged into ${source.mergedIntoPublicId}.`;
  if (target.mergedIntoPublicId) return `${target.publicId} was merged into ${target.mergedIntoPublicId}. Keep that one instead.`;
  if (target.status === 'Archived' || target.moderationState === 'rejected') return `${target.publicId} is archived, so nothing can be merged into it.`;
  if (source.status === 'Archived') return `${source.publicId} is archived, so there is nothing to merge.`;
  if (target.place.kind === 'ROOM' && source.place.placeId !== target.place.placeId) return `${target.publicId} is about a bedroom, so only reports about the same room can be merged into it.`;
  if (source.moderationState !== 'published') return `Review the flags on ${source.publicId} before merging it.`;
  return null;
}

export type RoleDraft = { role: UserRole; hostels: string[]; categories: string[] };
type Plan = { problem: string | null; summary: string; /** Gives or takes away admin powers. */ risky: boolean };

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((v) => b.includes(v));
const kinds = (values: readonly string[]) => values.map((v) => CATEGORY_LABELS[v as keyof typeof CATEGORY_LABELS] ?? v).join(', ');
const names = (hostels: readonly string[]) => hostels.map((h) => HOSTELS[h as HostelCode]?.shortName ?? h).join(' and ');
/** A warden handles every kind of problem, so only the hostels are named. */
export const scopeText = (role: UserRole, hostels: readonly string[], categories: readonly string[]) =>
  role === 'WARDEN' ? names(hostels) : `${names(hostels)}: ${kinds(categories)}`;

const POWERS: Record<UserRole, string> = {
  STUDENT: 'They register a room, then report and upvote in their own hostel.',
  STAFF: 'They can see the contacts, nothing more.',
  RESOLVER: 'They can work on reports in',
  WARDEN: 'They can move residents, correct rooms and work on every report in',
  ADMIN: 'They can do everything in both hostels and change roles, yours included.',
};

/** What saving this role would do, or what is missing before it can be saved. */
export function rolePlan(user: AdminUser, draft: RoleDraft, selfId: string | null): Plan {
  const resolver = draft.role === 'RESOLVER';
  const scoped = resolver || draft.role === 'WARDEN';
  const unchanged = draft.role === user.role && (!scoped || same(draft.hostels, user.assignedHostels)) && (!resolver || same(draft.categories, user.assignedCategories));
  const problem =
    user.id === selfId && draft.role !== 'ADMIN' ? 'You cannot remove your own admin role. Another admin has to do it.'
    : scoped && !draft.hostels.length ? 'Tick at least one hostel.'
    : resolver && !draft.categories.length ? 'Tick at least one kind of problem.'
    : unchanged ? 'Nothing has changed yet.' : null;
  const change = draft.role === user.role ? `${user.displayName} stays ${roleLabel(user.role)}.` : `${user.displayName} goes from ${roleLabel(user.role)} to ${roleLabel(draft.role)}.`;
  const powers = scoped ? `${POWERS[draft.role]} ${scopeText(draft.role, draft.hostels, draft.categories)}.` : POWERS[draft.role];
  return { problem, summary: `${change} ${powers}`, risky: draft.role !== user.role && (draft.role === 'ADMIN' || user.role === 'ADMIN') };
}
