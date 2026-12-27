import { ConflictError, type UpvoteResult } from '@complaints/shared';
import type { Config } from '../../shared/config';
import { issueUpvoteHmac } from '../../shared/escrow';
import { upvoteDenial } from '../../shared/issue-policy';
import type { Viewer } from '../../shared/viewer';
import { loadIssue } from '../issues/load';
import * as repo from './repository';

/** Idempotent both ways, so a retry after a lost answer is harmless. The reporter's own vote counts and may be taken back. */
export async function setUpvote(config: Config, publicId: string, user: Viewer, on: boolean): Promise<UpvoteResult> {
  const { issue } = await loadIssue(config, publicId, user);
  const denied = upvoteDenial(issue, user);
  if (denied) throw denied;
  const result = await repo.setVote(config.DB, issue.id, await issueUpvoteHmac(user.id, issue.id, config.ESCROW_ENCRYPTION_KEY), on);
  if (result.hasUpvoted !== on) throw new ConflictError('This issue changed while you voted. Reload and try again.');
  return result;
}

/** The ids among these that this person has upvoted. */
export async function upvotedAmong(config: Config, user: Viewer, issueIds: string[]): Promise<Set<string>> {
  const pairs = await Promise.all(issueIds.map(async (issueId) => ({ issueId, voterHmac: await issueUpvoteHmac(user.id, issueId, config.ESCROW_ENCRYPTION_KEY) })));
  return repo.findVotes(config.DB, pairs);
}
