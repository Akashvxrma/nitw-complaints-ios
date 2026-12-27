import { HOSTEL_CODES, type HostelCode, type SessionUser, type UserRole } from '@complaints/shared';

const LABELS: Record<UserRole, string> = {
  STUDENT: 'Student',
  STAFF: 'Institute staff',
  RESOLVER: 'Repair staff',
  WARDEN: 'Warden',
  ADMIN: 'Admin',
};

export const roleLabel = (role: UserRole) => LABELS[role];

/** Works through complaints: the queue and status changes. */
export const isStaff = (role: UserRole | undefined) => role === 'RESOLVER' || role === 'WARDEN' || role === 'ADMIN';
/** Runs a hostel: residents, room labels, flags and merges. */
export const isManager = (role: UserRole | undefined) => role === 'WARDEN' || role === 'ADMIN';

type Scoped = Pick<SessionUser, 'role' | 'assignedHostels' | 'residence'>;

/** The hostels whose feed, model and figures this person may read. The API decides; this only avoids asking for a refusal. */
export function hostelsOf(user: Scoped | null): HostelCode[] {
  if (!user) return [];
  if (user.role === 'ADMIN') return [...HOSTEL_CODES];
  if (user.role === 'STUDENT') return user.residence ? [user.residence.hostelCode] : [];
  return HOSTEL_CODES.filter((code) => user.assignedHostels.includes(code));
}

/** Where someone starts after signing in. */
export const startPage = (role: UserRole) => (isStaff(role) ? '/triage' : role === 'STAFF' ? '/directory' : '/');

/** Only same-app paths: blocks open redirects such as `//evil.example` or `https://…`. */
export const safeRedirect = (value: unknown): string | undefined =>
  typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\') ? value : undefined;
