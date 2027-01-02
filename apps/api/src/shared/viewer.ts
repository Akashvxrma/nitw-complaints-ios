// Who is asking, read from the database on every request. A token only proves an id: role, scope and home hostel come
// from here, so someone who moved, was demoted or was suspended loses access at once.
import type { D1Database } from '@cloudflare/workers-types';
import { ForbiddenError, HOSTEL_CODES, RoomRequiredError, type AuthUser, type HostelCode, type UserRole } from '@complaints/shared';

export type Home = { placeId: string; hostelCode: HostelCode };
export type Viewer = AuthUser & { suspendedUntil: number | null; home: Home | null };
export type Resident = Viewer & { home: Home };

type Row = {
  id: string; role: UserRole; assigned_hostels: string | null; assigned_categories: string | null; is_suspended_until: number | null;
  place_id: string | null; hostel_code: HostelCode | null;
};
export const jsonList = (json: string | null): string[] => (json ? (JSON.parse(json) as string[]) : []);

export async function loadViewer(db: D1Database, userId: string): Promise<Viewer | null> {
  const row = await db
    .prepare(
      `SELECT u.id, u.role, u.assigned_hostels, u.assigned_categories, u.is_suspended_until, r.place_id, p.hostel_code
       FROM users u LEFT JOIN residences r ON r.user_id = u.id LEFT JOIN places p ON p.id = r.place_id WHERE u.id = ? AND u.closed_at IS NULL`,
    )
    .bind(userId)
    .first<Row>();
  if (!row) return null;
  return {
    id: row.id, role: row.role, assignedHostels: jsonList(row.assigned_hostels), assignedCategories: jsonList(row.assigned_categories),
    suspendedUntil: row.is_suspended_until, home: row.place_id && row.hostel_code ? { placeId: row.place_id, hostelCode: row.hostel_code } : null,
  };
}

/** The hostels this person may read: residents their own, staff the ones given to them, admins both. */
export function readableHostels(viewer: Viewer): HostelCode[] {
  if (viewer.role === 'ADMIN') return [...HOSTEL_CODES];
  if (viewer.role === 'STUDENT') return viewer.home ? [viewer.home.hostelCode] : [];
  if (viewer.role === 'STAFF') return [];
  return HOSTEL_CODES.filter((code) => viewer.assignedHostels.includes(code));
}

/** The same list, or the reason there is none. */
export function requireHostels(viewer: Viewer): HostelCode[] {
  const hostels = readableHostels(viewer);
  if (hostels.length) return hostels;
  if (viewer.role === 'STUDENT') throw new RoomRequiredError();
  throw new ForbiddenError('No hostel has been given to your account yet. Ask the hostel office.');
}

/** For routes that name a hostel. Which hostels exist is no secret, so this is a 403; a complaint is a 404. */
export function requireHostel(viewer: Viewer, hostel: HostelCode): void {
  if (!requireHostels(viewer).includes(hostel)) throw new ForbiddenError('That is not your hostel');
}

/** Reporting, upvoting, adding a detail and verifying belong to the people who live there. */
export function requireResident(viewer: Viewer): Resident {
  if (viewer.role !== 'STUDENT') throw new ForbiddenError('Only residents can do this');
  if (!viewer.home) throw new RoomRequiredError();
  return viewer as Resident;
}

/** Whole hostels: wardens for theirs, admins for both. */
export const runsHostel = (viewer: AuthUser, hostelCode: string): boolean =>
  viewer.role === 'ADMIN' || (viewer.role === 'WARDEN' && viewer.assignedHostels.includes(hostelCode));

/** Working a complaint: whoever runs the hostel, or a resolver given both the hostel and the category. */
export const inStaffScope = (viewer: AuthUser, hostelCode: string, category: string): boolean =>
  runsHostel(viewer, hostelCode) ||
  (viewer.role === 'RESOLVER' && viewer.assignedHostels.includes(hostelCode) && viewer.assignedCategories.includes(category));
