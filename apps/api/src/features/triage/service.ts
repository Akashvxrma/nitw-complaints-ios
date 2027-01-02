// FR-26: the scoped queue, ordered by priority, and batch intake.
import {
  ForbiddenError, NotFoundError, priorityScore,
  type BulkAcknowledgeResult, type TriageItem, type TriageList, type TriageQuery,
} from '@complaints/shared';
import type { Config } from '../../shared/config';
import type { HistoryRow } from '../../shared/db/guarded';
import { canManage } from '../../shared/issue-policy';
import { placeView } from '../../shared/place-view';
import { slaOf } from '../../shared/sla-view';
import { readableHostels, requireHostel, type Viewer } from '../../shared/viewer';
import { findDisplayName } from '../issues/create-repository';
import * as repo from './repository';

const PAGE = 100;

/** Wardens and admins see every category; a resolver sees exactly (assigned hostels) x (assigned categories). */
const scopeOf = (user: Viewer): repo.Scope => ({ hostels: readableHostels(user), categories: user.role === 'RESOLVER' ? user.assignedCategories : null });

export async function getQueue(config: Config, user: Viewer, query: TriageQuery): Promise<TriageList> {
  if (query.hostel) requireHostel(user, query.hostel);
  const rows = await repo.findQueue(config.DB, scopeOf(user), query);
  const now = Date.now();
  const scored = rows.map(({ issue, place }) => {
    const sla = slaOf(issue, now);
    return { issue, place, sla, priorityScore: priorityScore(issue.severity, issue.upvoteCount, sla) };
  });
  const matching = query.overdue === 'true' ? scored.filter((i) => i.sla?.state === 'OVERDUE' && !i.sla.pausedUntil) : scored;
  // Scored in code, so every in-scope row is ranked before the page is cut. Oldest first on ties.
  matching.sort((a, b) => b.priorityScore - a.priorityScore || a.issue.createdAt.getTime() - b.issue.createdAt.getTime());
  const items: TriageItem[] = matching.slice(0, PAGE).map(({ issue, place, sla, priorityScore }) => ({
    publicId: issue.publicId, title: issue.title, category: issue.category, severity: issue.severity, status: issue.status,
    place: placeView(user, place), spotNote: issue.spotNote, upvotes: issue.upvoteCount, createdAt: issue.createdAt.getTime(),
    externalTicketRef: issue.externalTicketRef, waitingPartsEta: sla?.pausedUntil ? (issue.waitingPartsEta?.getTime() ?? null) : null,
    chronicReopen: issue.chronicReopen, priorityScore, escalationTier: issue.escalationTier, sla,
  }));
  return { items, total: matching.length };
}

/** All or nothing on authorisation: one out-of-scope id refuses the whole request. */
export async function bulkAcknowledge(config: Config, user: Viewer, publicIds: string[]): Promise<BulkAcknowledgeResult> {
  const wanted = [...new Set(publicIds)];
  const hostels = readableHostels(user);
  // Another hostel's complaint does not exist here, like everywhere else.
  const found = (await repo.findByPublicIds(config.DB, wanted)).filter((i) => hostels.includes(i.hostelCode) && i.moderationState !== 'rejected');
  if (found.length !== wanted.length) throw new NotFoundError('One or more issues were not found');
  if (!found.every((issue) => canManage(issue, user))) throw new ForbiddenError('Outside your assigned category');

  const open = found.filter((i) => i.status === 'Open' && !i.mergedIntoIssueId);
  const label = (await findDisplayName(config.DB, user.id)) ?? 'Hostel staff';
  const now = Date.now();
  const histories: HistoryRow[] = open.map((issue) => ({
    id: crypto.randomUUID(), issue_id: issue.id, event_type: 'STATUS_CHANGE', from_status: 'Open', to_status: 'Acknowledged',
    note: null, actor_role: user.role, actor_label: label, created_at: now,
  }));
  const applied = histories.length ? await repo.acknowledgeAll(config.DB, histories) : [];
  const acknowledged = open.filter((_, i) => applied[i]).map((i) => i.publicId);
  return { acknowledged, skipped: wanted.filter((id) => !acknowledged.includes(id)) };
}
