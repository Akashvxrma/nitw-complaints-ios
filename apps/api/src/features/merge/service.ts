// FR-13 canonical merge: the rules. The batch re-checks them, so a lost race writes nothing.
import { ConflictError, type MergeInput, type MergeResult } from '@complaints/shared';
import type { Config } from '../../shared/config';
import type { HistoryRow } from '../../shared/db/guarded';
import { issueUpvoteHmac } from '../../shared/escrow';
import { maskRoom } from '../../shared/place-view';
import type { Viewer } from '../../shared/viewer';
import { findDisplayName } from '../issues/create-repository';
import { loadIssue, placeOf } from '../issues/load';
import { findCounts } from '../observations/repository';
import { applyMerge, findPossibleVoters, findVoterHmacs } from './repository';

const HASH_BATCH = 50;

/**
 * A vote is keyed to its complaint, so moving it means finding who cast it: each possible voter's hash for the source is
 * compared, and only their hash for the target is kept. Nothing about who voted leaves this function.
 */
async function rekeyVotes(config: Config, hostelCode: string, sourceId: string, targetId: string) {
  const cast = await findVoterHmacs(config.DB, sourceId);
  const left = new Set(cast);
  const voters = left.size ? await findPossibleVoters(config.DB, hostelCode, sourceId) : [];
  const voterHmacs: string[] = [];
  const hash = (userId: string, issueId: string) => issueUpvoteHmac(userId, issueId, config.ESCROW_ENCRYPTION_KEY);
  for (let i = 0; i < voters.length && left.size; i += HASH_BATCH) {
    const page = voters.slice(i, i + HASH_BATCH);
    const matched = (await Promise.all(page.map(async (id) => ({ id, was: await hash(id, sourceId) })))).filter((v) => left.delete(v.was));
    voterHmacs.push(...(await Promise.all(matched.map((v) => hash(v.id, targetId)))));
  }
  return { count: cast.length, voterHmacs };
}

export async function mergeIssues(config: Config, user: Viewer, input: MergeInput): Promise<MergeResult> {
  const { sourcePublicId: from, targetPublicId: into } = input;
  const [a, b] = await Promise.all([loadIssue(config, from, user), loadIssue(config, into, user)]);
  const [source, target] = [a.issue, b.issue];
  if (target.mergedIntoIssueId === source.id) throw new ConflictError(`Circular merge: ${into} was already merged into ${from}`);
  if (source.mergedIntoIssueId) throw new ConflictError(`${from} is already merged`);
  if (target.mergedIntoIssueId) throw new ConflictError(`${into} was itself merged; pick its canonical issue`);
  if (target.status === 'Archived' || target.moderationState === 'rejected') throw new ConflictError(`${into} is archived and cannot receive a merge`);
  if (source.status === 'Archived') throw new ConflictError(`${from} is archived, so there is nothing to merge`);
  if (source.moderationState !== 'published') throw new ConflictError(`Review the flags on ${from} before merging it`);
  if (source.hostelCode !== target.hostelCode) throw new ConflictError('Only complaints of the same hostel can be merged');

  // Names, notes and photos move with a merge, and a bedroom's page is read as being about that room. Several bedrooms with
  // one shared fault still join a complaint about the shared place.
  if (target.placeKind === 'ROOM' && source.placeId !== target.placeId) {
    throw new ConflictError(`${into} is about a bedroom, so only complaints about the same room can be merged into it`);
  }

  const note = maskRoom(maskRoom(input.note, placeOf(a)), placeOf(b));
  const now = Date.now();
  const actor = (await findDisplayName(config.DB, user.id)) ?? 'Hostel staff';
  const history = (issueId: string, note: string, fromStatus: HistoryRow['from_status'], toStatus: HistoryRow['to_status']): HistoryRow => ({
    id: crypto.randomUUID(), issue_id: issueId, event_type: 'MERGED', from_status: fromStatus, to_status: toStatus,
    note, actor_role: user.role, actor_label: actor, created_at: now,
  });
  const applied = await applyMerge(config.DB, {
    sourceId: source.id,
    targetId: target.id,
    sourceHistory: history(source.id, [`Merged into ${into}`, note].filter(Boolean).join('. '), source.status, 'Archived'),
    targetHistory: history(target.id, `${from} merged into this issue`, null, null),
    action: { id: crypto.randomUUID(), issue_id: source.id, moderator_user_id: user.id, action: 'merge', reason_code: 'DUPLICATE', note: `Into ${into}`, created_at: now },
    votes: await rekeyVotes(config, source.hostelCode, source.id, target.id),
    notice: { title: `Merged: ${source.title}`, body: `${from} was merged into ${into}. Follow that issue for updates.` },
  });
  if (!applied) throw new ConflictError('One of the issues changed while you were merging. Reload and try again.');
  return { sourcePublicId: from, targetPublicId: into, observationCount: (await findCounts(config.DB, target.id)).upvotes };
}
