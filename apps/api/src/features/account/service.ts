import { ConflictError, UnauthorizedError } from '@complaints/shared';
import type { Config } from '../../shared/config';
import { logger } from '../../shared/logger';
import { loadViewer } from '../../shared/viewer';
import { applyMove } from '../residence/repository';
import * as repo from './repository';

/** Not behind requireAuth: someone who is suspended may still delete their account. */
export async function deleteAccount(config: Config, userId: string | undefined) {
  const user = userId ? await loadViewer(config.DB, userId) : null;
  if (!user) throw new UnauthorizedError();
  if (user.role !== 'STUDENT' && user.role !== 'STAFF') {
    throw new ConflictError('Your account can act for the hostel. Ask an admin to end your role first, then delete it.');
  }
  const now = Date.now();
  if (user.home) {
    const left = await applyMove(config.DB, { userId: user.id, from: user.home.placeId, to: null, source: 'STAFF_MOVE', note: 'Account deleted', actorId: user.id, now });
    if (!left) throw new ConflictError('Your room changed meanwhile. Reload and try again.');
  }
  await repo.closeAccount(config.DB, user.id, now);
  logger.info('account closed'); // never whose
  return { ok: true as const };
}
