// FR-16: residents' fix verification, the Verified Resolved milestone and the automatic reopen.
import { ANONYMOUS_AUTHOR, ConflictError, ValidationError, VERIFY, type VerifyInput, type VerifyResult } from '@complaints/shared';
import type { Config } from '../../shared/config';
import { isUniqueViolation, type HistoryRow } from '../../shared/db/guarded';
import { issueVerifyHmac, reporterHmac } from '../../shared/escrow';
import { disputeDenial, isCreator, verifyDenial } from '../../shared/issue-policy';
import { maskRoom } from '../../shared/place-view';
import type { Viewer } from '../../shared/viewer';
import { findDisplayName } from '../issues/create-repository';
import { loadIssue, placeOf } from '../issues/load';
import { reopenAlerts } from './alerts';
import { applyVote } from './repository';

const SYSTEM_ACTOR = 'Residents';

export async function verifyFix(config: Config, user: Viewer, publicId: string, input: VerifyInput): Promise<VerifyResult> {
  const loaded = await loadIssue(config, publicId, user);
  const { issue } = loaded;
  const now = Date.now();
  const broken = input.verdict === 'STILL_BROKEN';
  const denial = verifyDenial(issue, user) ?? (broken ? disputeDenial(issue, now) : null);
  if (denial) throw denial;

  if (input.isPseudonymous && issue.placeKind === 'ROOM' && issue.placeId === user.home?.placeId) {
    throw new ValidationError('This is your own room, so a note here cannot be anonymous', [{ path: 'isPseudonymous', message: 'Not for your bedroom' }]);
  }

  const cycle = issue.resolutionCycle;
  const system = (eventType: string, note: string, toStatus: HistoryRow['to_status'] = null): HistoryRow => ({
    id: crypto.randomUUID(), issue_id: issue.id, event_type: eventType, from_status: toStatus ? 'Resolved' : null, to_status: toStatus,
    note, actor_role: null, actor_label: SYSTEM_ACTOR, created_at: now,
  });
  const creator = isCreator(issue, user.id, await reporterHmac(user.id, config.ESCROW_ENCRYPTION_KEY));
  // A name on this note would be the name behind an anonymous report.
  const anonymous = input.isPseudonymous || (creator && issue.isPseudonymous);
  const label = anonymous ? ANONYMOUS_AUTHOR : ((await findDisplayName(config.DB, user.id)) ?? 'Hostel resident');
  const reopen = broken ? await reopenAlerts(config, issue, now) : null;

  try {
    const applied = await applyVote(config.DB, {
      // The note lives only in issue_reports (pseudonymous when asked); the ballot keeps no comment.
      vote: { id: crypto.randomUUID(), issue_id: issue.id, resolution_cycle: cycle, voter_hmac: await issueVerifyHmac(user.id, issue.id, config.ESCROW_ENCRYPTION_KEY), verdict: input.verdict, comment: null, evidence_media_id: null, created_at: now },
      isCreator: creator,
      verified: broken ? undefined : system('VERIFIED', `Verified Resolved by residents (cycle ${cycle})`),
      dispute: reopen
        ? {
            alerts: reopen.alerts,
            report: {
              id: crypto.randomUUID(), issue_id: issue.id, author_user_id: anonymous ? null : user.id, is_pseudonymous: anonymous, author_label: label,
              kind: 'dispute_note', body: maskRoom(input.note, placeOf(loaded)), severity_vote: null, reporter_hmac: null, created_at: now,
            },
            reopened: system(
              'REOPENED',
              `Auto-reopened: ${VERIFY.disputedAt} residents reported it still broken within ${VERIFY.disputeWindowDays} days. SLA reset to ${VERIFY.reopenSlaHours} h; Tier 2 alerted.`,
              'Reopened',
            ),
            escalation: system('ESCALATED', `CHRONIC_REOPEN: reopened ${VERIFY.chronicAt}+ times, escalated to Tier 3`),
            slaDueAt: now + VERIFY.reopenSlaHours * 3600_000,
          }
        : undefined,
    });
    if (!applied) throw new ConflictError('This issue is no longer awaiting verification');
  } catch (error) {
    if (isUniqueViolation(error, 'verifications.voter_hmac')) throw new ConflictError('You have already voted on this fix');
    throw error;
  }

  const { issue: after } = await loadIssue(config, publicId, user);
  const reopened = after.status === 'Reopened' && after.resolutionCycle === cycle + 1;
  if (reopened) {
    await reopen?.send();
  }
  return {
    status: after.status,
    verifiedCount: after.verifiedCount,
    disputedCount: after.disputedCount,
    verifiedResolved: after.status === 'Resolved' && after.verifiedAt !== null,
    reopened,
    chronicReopen: after.chronicReopen,
  };
}
