import { ANONYMOUS_AUTHOR, ConflictError, generatePublicId, slaWindow, ValidationError, type CreatedIssue, type CreateIssueInput } from '@complaints/shared';
import { devBypass, type Config } from '../../shared/config';
import { encryptIdentity, issueUpvoteHmac, issueVoterHmac, reporterHmac, sha256Hex, uploadOwnerTag } from '../../shared/escrow';
import { notifyStatement } from '../../shared/db/notify';
import { logger } from '../../shared/logger';
import { evidencePath, mediaUrl } from '../../shared/media-url';
import { maskRoom } from '../../shared/place-view';
import { consumeFor } from '../../shared/rate-limit';
import { verifyTurnstile } from '../../shared/turnstile';
import { requireResident, type Viewer } from '../../shared/viewer';
import * as repo from './create-repository';
import { checkEvidence } from './evidence';
import { reportablePlace } from './reportable';

export const ISSUE_LIMIT = { limit: 10, windowS: 24 * 3600 }; // NFR-04: a day
const ID_ATTEMPTS = 5;

export async function createIssue(config: Config, viewer: Viewer, input: CreateIssueInput, ip?: string): Promise<CreatedIssue> {
  const user = requireResident(viewer);
  if (!devBypass(config)) await verifyTurnstile(input.turnstileToken, config.TURNSTILE_SECRET_KEY, ip);
  const hmac = await reporterHmac(user.id, config.ESCROW_ENCRYPTION_KEY);
  // Derived from (reporter, draft), so a replayed draft finds its first copy and two users never collide.
  const id = await sha256Hex(`${hmac}:${input.draftId}`);
  const existing = await replayed(config, user.id, id);
  if (existing) return existing;

  const place = await reportablePlace(config, user, input.placeId, input.isPseudonymous);
  let files;
  try {
    files = await checkEvidence(config, user.id, input.media, 'BEFORE');
  } catch (error) {
    // The same draft sent twice at once: the other copy has just taken these files.
    const winner = await replayed(config, user.id, id);
    if (winner) return winner;
    throw error;
  }
  await consumeFor(config, 'issues', user.id, ISSUE_LIMIT);

  const text = (value: string) => maskRoom(value, place);
  const [title, description] = [text(input.title), text(input.description)];
  const anonymous = input.isPseudonymous;
  const authorLabel = anonymous ? ANONYMOUS_AUTHOR : ((await repo.findDisplayName(config.DB, user.id)) ?? 'Hostel resident');
  const reportId = crypto.randomUUID();
  const now = Date.now();
  const rows: Omit<repo.NewIssue, 'issue'> = {
    // Pseudonymous: no user FK at all. The per-issue voter HMAC only stops the creator corroborating twice.
    report: {
      id: reportId, issueId: id, authorUserId: anonymous ? null : user.id, isPseudonymous: anonymous, authorLabel, kind: 'initial_report',
      body: description, severityVote: input.severity, reporterHmac: await issueVoterHmac(user.id, id, config.ESCROW_ENCRYPTION_KEY),
    },
    evidence: files.map((f) => ({
      id: crypto.randomUUID(), issueId: id, reportId, storageKey: f.storageKey, publicUrl: evidencePath(f.storageKey), mediaType: f.mediaType, phase: 'BEFORE' as const,
      bytes: f.bytes, width: f.width, height: f.height, redactedClientSide: f.mediaType.startsWith('image/'),
    })),
    history: { issueId: id, eventType: 'CREATED', toStatus: 'Open', actorRole: anonymous ? null : user.role, actorLabel: authorLabel },
    upvote: { issueId: id, voterHmac: await issueUpvoteHmac(user.id, id, config.ESCROW_ENCRYPTION_KEY), createdAt: new Date(now) },
    escrow: anonymous ? { reporterHmac: hmac, encryptedUserId: await encryptIdentity(user.id, hmac, config.ESCROW_ENCRYPTION_KEY) } : null,
  };
  const analysis = input.aiAnalysisId
    ? {
        analysisId: input.aiAnalysisId, ownerTag: await uploadOwnerTag(user.id, input.aiAnalysisId, config.ESCROW_ENCRYPTION_KEY), issueId: id,
        mediaId: rows.evidence.find((e) => e.mediaType.startsWith('image/'))?.id ?? null, category: input.category, severity: input.severity,
      }
    : null;
  const sla = slaWindow(input.category, input.severity, now);
  const issue = {
    id, category: input.category, title, description, severity: input.severity,
    hostelCode: place.hostelCode, block: place.block, floor: place.floor, placeId: place.id, placeKind: place.kind, spotNote: text(input.spotNote) || null,
    upvoteCount: 1, isPseudonymous: anonymous, primaryImageKey: files.find((f) => f.mediaType.startsWith('image/'))?.storageKey ?? null,
    creatorUserId: anonymous ? null : user.id, reporterHmac: anonymous ? hmac : null, createdAt: new Date(now), slaStartedAt: new Date(sla.startedAt), slaDueAt: new Date(sla.dueAt),
  };

  for (let attempt = 1; ; attempt++) {
    const publicId = generatePublicId(place.hostelCode);
    try {
      await repo.insertIssue(config.DB, { ...rows, analysis, issue: { ...issue, publicId } });
      await alertResolvers(config, id, publicId, title);
      return { publicId, evidence: await Promise.all(files.map((f) => mediaUrl(config, user.id, f.storageKey))) };
    } catch (error) {
      const message = `${String(error)} ${String((error as Error).cause)}`;
      if (message.includes('issues.public_id') && attempt < ID_ATTEMPTS) continue;
      if (message.includes('issues.id')) {
        const winner = await replayed(config, user.id, id);
        if (winner) return winner;
        throw new ConflictError('This report is already being filed');
      }
      if (message.includes('evidence_media.storage_key')) throw new ValidationError('Evidence is already attached to a report');
      throw error;
    }
  }
}

/** FR-25. The report is already filed, so an alerting failure is logged rather than returned. */
async function alertResolvers(config: Config, issueId: string, publicId: string, title: string) {
  try {
    await notifyStatement(config.DB, ['RESOLVERS'], { issueId, type: 'ASSIGNED', title: `New in your queue: ${title}`, body: `${publicId} needs acknowledgement.`, now: Date.now() }).run();
  } catch (error) {
    logger.error('new-issue alert failed', { issue: publicId, error: String(error) });
  }
}

async function replayed(config: Config, userId: string, id: string): Promise<CreatedIssue | null> {
  const row = await repo.findIssueById(config.DB, id);
  if (!row) return null;
  const keys = await repo.findEvidenceKeys(config.DB, id);
  return { publicId: row.publicId, evidence: await Promise.all(keys.map((k) => mediaUrl(config, userId, k.key))) };
}
