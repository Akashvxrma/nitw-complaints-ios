// Register once, change it yourself once. The batch in the repository decides; this explains a refusal.
import {
  ConflictError, ForbiddenError, RoomChangeUsedError, RoomFullError, RoomRequiredError, SELF_ROOM_CHANGES, ValidationError, type Residence,
} from '@complaints/shared';
import type { D1Database } from '@cloudflare/workers-types';
import type { Config } from '../../shared/config';
import { findPlaceNow } from '../../shared/db/place-rows';
import { findResidence } from '../../shared/db/residence-rows';
import { logger } from '../../shared/logger';
import type { Viewer } from '../../shared/viewer';
import * as repo from './repository';

/** Throws unless this is an open bedroom with a free bed. The same check runs again inside the write. */
export async function requireFreeRoom(db: D1Database, placeId: string) {
  const place = await findPlaceNow(db, placeId);
  if (!place || place.kind !== 'ROOM') throw new ValidationError('Pick a bedroom', [{ path: 'placeId', message: 'Not a room' }]);
  if (!place.active) throw new ConflictError('That room is closed. Pick another one.');
  if ((await repo.countOccupants(db, placeId)) >= place.beds) throw new RoomFullError();
  return place;
}

/** After a lost race: name what changed, or say so. */
export async function explainLostMove(db: D1Database, placeId: string | null): Promise<never> {
  if (placeId) await requireFreeRoom(db, placeId);
  throw new ConflictError('The room changed while you were choosing. Reload and try again.');
}

const settled = async (db: D1Database, userId: string): Promise<{ residence: Residence }> => {
  const residence = await findResidence(db, userId);
  if (!residence) throw new ConflictError('Your room changed meanwhile. Reload and try again.');
  return { residence };
};

async function assertMayRegister(db: D1Database, user: Viewer) {
  if (user.role !== 'STUDENT') throw new ForbiddenError('Only students register a room');
  if (user.home) throw new ConflictError('You have already registered a room');
  if ((await repo.hasHistory(db, user.id)).moves > 0) {
    throw new RoomChangeUsedError('You registered a room before and were moved out. Ask your warden to give you a room.');
  }
}

export async function registerRoom(config: Config, user: Viewer, placeId: string) {
  const db = config.DB;
  await assertMayRegister(db, user);
  await requireFreeRoom(db, placeId);
  const applied = await repo.applyMove(db, { userId: user.id, from: null, to: placeId, source: 'REGISTER', note: null, actorId: user.id, now: Date.now() });
  if (!applied) {
    if ((await repo.hasHistory(db, user.id)).moves > 0) throw new ConflictError('You have already registered a room');
    await explainLostMove(db, placeId);
  }
  logger.info('room registered', { source: 'REGISTER' }); // never who or which room
  return settled(db, user.id);
}

export async function changeRoom(config: Config, user: Viewer, { placeId, reason }: { placeId: string; reason: string }) {
  const db = config.DB;
  if (user.role !== 'STUDENT') throw new ForbiddenError('Only students change their own room');
  const assertUnused = async () => {
    if ((await repo.hasHistory(db, user.id)).selfChanges >= SELF_ROOM_CHANGES) throw new RoomChangeUsedError();
  };
  await assertUnused();
  if (!user.home) throw new RoomRequiredError();
  if (user.home.placeId === placeId) throw new ConflictError('You already live in that room');
  await requireFreeRoom(db, placeId);
  const applied = await repo.applyMove(db, { userId: user.id, from: user.home.placeId, to: placeId, source: 'SELF_CHANGE', note: reason, actorId: user.id, now: Date.now() });
  if (!applied) {
    await assertUnused();
    await explainLostMove(db, placeId);
  }
  logger.info('room changed', { source: 'SELF_CHANGE' });
  return settled(db, user.id);
}
