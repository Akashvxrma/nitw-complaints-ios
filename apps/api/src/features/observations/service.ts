// FR-12 "Add a detail": one note or photo per resident per complaint, never by its reporter. Demand is an upvote, not this.
import { ANONYMOUS_AUTHOR, ConflictError, OBSERVE_LIMIT, ValidationError, type ObserveInput, type ObserveResult } from '@complaints/shared';
import { devBypass, type Config } from '../../shared/config';
import { isUniqueViolation } from '../../shared/db/guarded';
import { issueVoterHmac, reporterHmac } from '../../shared/escrow';
import { isCreator, observeDenial } from '../../shared/issue-policy';
import { evidencePath } from '../../shared/media-url';
import { maskRoom } from '../../shared/place-view';
import { consumeFor } from '../../shared/rate-limit';
import { verifyTurnstile } from '../../shared/turnstile';
import { requireResident, type Viewer } from '../../shared/viewer';
import { findDisplayName } from '../issues/create-repository';
import { hasCorroborated } from '../issues/detail-service';
import { checkEvidence } from '../issues/evidence';
import { loadIssue, placeOf } from '../issues/load';
import * as repo from './repository';

export async function observeIssue(config: Config, viewer: Viewer, publicId: string, input: ObserveInput, ip?: string): Promise<ObserveResult> {
  const user = requireResident(viewer);
  if (!input.note && !input.media.length) throw new ValidationError('Add a note or a photo. To say you have this problem too, upvote it.', [{ path: 'note', message: 'Required' }]);
  if (!devBypass(config)) await verifyTurnstile(input.turnstileToken, config.TURNSTILE_SECRET_KEY, ip);
  const key = config.ESCROW_ENCRYPTION_KEY;
  await consumeFor(config, 'observe', user.id, OBSERVE_LIMIT);

  const loaded = await loadIssue(config, publicId, user);
  const { issue } = loaded;
  const denial = observeDenial(issue, user, isCreator(issue, user.id, await reporterHmac(user.id, key)));
  if (denial) throw denial;
  if (await hasCorroborated(config, issue.id, user.id)) throw new ConflictError('You have already added a detail here');
  const files = await checkEvidence(config, user.id, input.media, 'OBSERVATION', { max: 1 });

  const anonymous = input.isPseudonymous;
  if (anonymous && issue.placeKind === 'ROOM' && issue.placeId === user.home.placeId) {
    throw new ValidationError('This is your own room, so a detail here cannot be anonymous', [{ path: 'isPseudonymous', message: 'Not for your bedroom' }]);
  }
  const label = anonymous ? ANONYMOUS_AUTHOR : ((await findDisplayName(config.DB, user.id)) ?? 'Hostel resident');
  const now = Date.now();
  const reportId = crypto.randomUUID();
  try {
    const applied = await repo.insertObservation(config.DB, {
      report: {
        id: reportId, issue_id: issue.id, author_user_id: anonymous ? null : user.id, is_pseudonymous: anonymous, author_label: label,
        kind: 'observation', body: maskRoom(input.note, placeOf(loaded)) || null, severity_vote: input.severityVote ?? null,
        reporter_hmac: await issueVoterHmac(user.id, issue.id, key), created_at: now,
      },
      evidence: files.map((f) => ({
        id: crypto.randomUUID(), issue_id: issue.id, report_id: reportId, storage_key: f.storageKey, public_url: evidencePath(f.storageKey),
        media_type: f.mediaType, phase: 'OBSERVATION', bytes: f.bytes, width: f.width ?? null, height: f.height ?? null,
        redacted_client_side: f.mediaType.startsWith('image/'), created_at: now,
      })),
      history: {
        id: crypto.randomUUID(), issue_id: issue.id, event_type: 'OBSERVED', from_status: null, to_status: null,
        note: 'Added a detail', actor_role: anonymous ? null : user.role, actor_label: label, created_at: now,
      },
    });
    if (!applied) throw new ConflictError('This issue is no longer taking details');
  } catch (error) {
    if (isUniqueViolation(error, 'issue_reports.reporter_hmac')) throw new ConflictError('You have already added a detail here');
    throw error;
  }
  return repo.findCounts(config.DB, issue.id);
}
