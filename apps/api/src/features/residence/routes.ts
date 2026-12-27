import { changeRoomSchema, registerRoomSchema } from '@complaints/shared';
import { Hono } from 'hono';
import { validator } from 'hono/validator';
import { requireAuth } from '../../shared/auth';
import { userLimit } from '../../shared/rate-limit';
import type { AppEnv } from '../../shared/types';
import { parseInput } from '../../shared/validate';
import { changeRoom, registerRoom } from './service';

/** Room for a few full rooms in a row, not for walking the building to find out who has space. */
const roomLimit = userLimit('room', { limit: 20, windowS: 3600 });

export const residenceRoutes = new Hono<AppEnv>()
  .post('/api/residence', requireAuth, roomLimit, validator('json', (value) => parseInput(registerRoomSchema, value)), async (c) =>
    c.json(await registerRoom(c.get('config'), c.get('user'), c.req.valid('json').placeId), 201),
  )
  .post('/api/residence/change', requireAuth, roomLimit, validator('json', (value) => parseInput(changeRoomSchema, value)), async (c) =>
    c.json(await changeRoom(c.get('config'), c.get('user'), c.req.valid('json')), 200),
  );
