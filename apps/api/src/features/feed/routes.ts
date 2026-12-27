import { feedQuerySchema } from '@complaints/shared';
import { Hono } from 'hono';
import { validator } from 'hono/validator';
import { requireAuth } from '../../shared/auth';
import type { AppEnv } from '../../shared/types';
import { parseInput } from '../../shared/validate';
import { getFeed } from './service';

export const feedRoutes = new Hono<AppEnv>().get('/api/feed', requireAuth, validator('query', (value) => parseInput(feedQuerySchema, value)), async (c) => {
  c.header('Cache-Control', 'private, no-store');
  return c.json(await getFeed(c.get('config'), c.get('user'), c.req.valid('query')), 200);
});
