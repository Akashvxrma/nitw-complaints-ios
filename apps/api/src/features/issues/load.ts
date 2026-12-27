// The only way a single complaint is read. Another hostel's complaint does not exist for this viewer.
import { NotFoundError } from '@complaints/shared';
import type { Config } from '../../shared/config';
import type { ComplaintPlace } from '../../shared/place-view';
import { requireHostels, runsHostel, type Viewer } from '../../shared/viewer';
import { findIssueByPublicId } from './detail-repository';

export async function loadIssue(config: Config, publicId: string, viewer: Viewer) {
  const hostels = requireHostels(viewer);
  const row = await findIssueByPublicId(config.DB, publicId);
  // Rejected (moderated-out) complaints exist only for whoever runs that hostel.
  if (!row || !hostels.includes(row.issue.hostelCode) || (row.issue.moderationState === 'rejected' && !runsHostel(viewer, row.issue.hostelCode))) {
    throw new NotFoundError('Issue not found');
  }
  return row;
}
export type LoadedIssue = Awaited<ReturnType<typeof loadIssue>>;

export const placeOf = ({ issue, label }: LoadedIssue): ComplaintPlace => ({
  hostelCode: issue.hostelCode, block: issue.block, floor: issue.floor, kind: issue.placeKind, placeId: issue.placeId, label,
  category: issue.category, creatorUserId: issue.creatorUserId,
});
