// FR-09/FR-13/FR-14: the permanent issue page, with reporter identifiers stripped and media links minted per read.
import type { IssueDetail, ViewerState } from '@complaints/shared';
import type { Config } from '../../shared/config';
import { authorDisplay, issueFlagHmac, issueUpvoteHmac, issueVerifyHmac, issueVoterHmac, reporterHmac } from '../../shared/escrow';
import { allowedNext, canManage, isCreator, observeDenial, upvoteDenial, verifyDenial } from '../../shared/issue-policy';
import { findLadder, toPublicContact } from '../../shared/db/contacts';
import { mediaUrl } from '../../shared/media-url';
import { slaOf } from '../../shared/sla-view';
import { placeView } from '../../shared/place-view';
import { runsHostel, type Viewer } from '../../shared/viewer';
import { findVotes } from '../upvotes/repository';
import * as repo from './detail-repository';
import { loadIssue, placeOf, type LoadedIssue } from './load';

/**
 * Has this person already reported this or added a detail? Reports moved in by a merge keep the pseudonym of the issue
 * they were filed on, so the caller's pseudonym for each merged-in issue is derived too.
 */
export async function hasCorroborated(config: Config, issueId: string, userId: string) {
  const sources = await repo.findMergedSourceIds(config.DB, issueId);
  const ids = [issueId, ...sources.map((s) => s.id)].slice(0, 90); // D1 caps bound parameters at 100
  const hmacs = await Promise.all(ids.map((id) => issueVoterHmac(userId, id, config.ESCROW_ENCRYPTION_KEY)));
  return repo.findCorroboration(config.DB, issueId, userId, hmacs);
}

async function viewerState(config: Config, issue: LoadedIssue['issue'], user: Viewer): Promise<ViewerState> {
  const key = config.ESCROW_ENCRYPTION_KEY;
  const creator = isCreator(issue, user.id, await reporterHmac(user.id, key));
  const [votes, hasObserved, hasVoted, hasFlagged] = await Promise.all([
    findVotes(config.DB, [{ issueId: issue.id, voterHmac: await issueUpvoteHmac(user.id, issue.id, key) }]),
    hasCorroborated(config, issue.id, user.id),
    repo.hasVoted(config.DB, issue.id, issue.resolutionCycle, await issueVerifyHmac(user.id, issue.id, key)),
    repo.hasFlagged(config.DB, issue.id, await issueFlagHmac(user.id, issue.id, key)),
  ]);
  return {
    isCreator: creator,
    canUpvote: upvoteDenial(issue, user) === null,
    hasUpvoted: votes.has(issue.id),
    hasObserved,
    canObserve: !hasObserved && observeDenial(issue, user, creator) === null,
    hasVoted,
    canVerify: !hasVoted && verifyDenial(issue, user) === null,
    canManage: canManage(issue, user),
    allowedNext: allowedNext(issue, user),
    hasFlagged,
  };
}

export async function getIssueDetail(config: Config, publicId: string, user: Viewer): Promise<IssueDetail> {
  const loaded = await loadIssue(config, publicId, user);
  const { issue } = loaded;
  const [evidence, reports, history, mergedIntoPublicId, ladder] = await Promise.all([
    repo.findEvidence(config.DB, issue.id),
    repo.findReports(config.DB, issue.id),
    repo.findHistory(config.DB, issue.id),
    issue.mergedIntoIssueId ? repo.findPublicId(config.DB, issue.mergedIntoIssueId) : null,
    findLadder(config.DB, issue.hostelCode, issue.category),
  ]);
  const ms = (d: Date | null) => d?.getTime() ?? null;
  const sla = slaOf(issue);
  // Flagged pictures wait for review: only whoever reviews them may still see them.
  const shown = issue.moderationState === 'published' || runsHostel(user, issue.hostelCode) ? evidence : [];
  return {
    publicId: issue.publicId, title: issue.title, description: issue.description, category: issue.category, severity: issue.severity,
    status: issue.status, place: placeView(user, placeOf(loaded)), spotNote: issue.spotNote,
    authorDisplay: authorDisplay(issue, loaded.authorName), upvotes: issue.upvoteCount, detailCount: issue.detailCount,
    verifiedCount: issue.verifiedCount, disputedCount: issue.disputedCount,
    reopenCount: issue.reopenCount, resolutionCycle: issue.resolutionCycle, verifiedResolved: issue.verifiedAt !== null && issue.status === 'Resolved',
    chronicReopen: issue.chronicReopen, pendingPhotoProof: issue.pendingPhotoProof, archiveReason: issue.archiveReason,
    escalationTier: issue.escalationTier, slaDueAt: ms(issue.slaDueAt), sla, ladder: ladder.map(toPublicContact),
    externalTicketRef: issue.externalTicketRef, waitingPartsEta: sla?.pausedUntil ? ms(issue.waitingPartsEta) : null, createdAt: issue.createdAt.getTime(), updatedAt: issue.updatedAt.getTime(),
    acknowledgedAt: ms(issue.acknowledgedAt), resolvedAt: ms(issue.resolvedAt), mergedIntoPublicId, moderationState: issue.moderationState,
    evidence: await Promise.all(
      shown.map(async (e) => ({ url: await mediaUrl(config, user.id, e.storageKey), phase: e.phase, mediaType: e.mediaType, width: e.width, height: e.height, createdAt: e.createdAt.getTime() })),
    ),
    reports: reports.map((r) => ({ ...r, createdAt: r.createdAt.getTime() })),
    history: history.map((h) => ({ ...h, createdAt: h.createdAt.getTime() })),
    viewer: await viewerState(config, issue, user),
  };
}
