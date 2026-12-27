import { residentSearchSchema, staffMoveSchema, userParamSchema } from '@complaints/shared';
import { Hono } from 'hono';
import { validator } from 'hono/validator';
import { requireAuth, requireRole } from '../../shared/auth';
import { userLimit } from '../../shared/rate-limit';
import type { AppEnv } from '../../shared/types';
import { parseInput } from '../../shared/validate';
import { moveResident, searchResidents } from './service';

const runners = requireRole('WARDEN', 'ADMIN');
/** A search returns rooms, so it is limited like a write. */
const searchLimit = userLimit('resident-search', { limit: 300, windowS: 3600 });
const moveLimit = userLimit('resident-move', { limit: 120, windowS: 3600 });

export const residentRoutes = new Hono<AppEnv>()
  .get('/api/residents', requireAuth, runners, searchLimit, validator('query', (value) => parseInput(residentSearchSchema, value)), async (c) => {
    c.header('Cache-Control', 'private, no-store');
    return c.json(await searchResidents(c.get('config'), c.get('user'), c.req.valid('query')), 200);
  })
  .patch(
    '/api/residents/:id/room',
    requireAuth,
    runners,
    moveLimit,
    validator('param', (value) => parseInput(userParamSchema, value)),
    validator('json', (value) => parseInput(staffMoveSchema, value)),
    async (c) => c.json(await moveResident(c.get('config'), c.get('user'), c.req.valid('param').id, c.req.valid('json')), 200),
  );
