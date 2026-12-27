import { flagSchema, issueParamSchema, moderateSchema } from '@complaints/shared';
import { Hono } from 'hono';
import { validator } from 'hono/validator';
import { requireAuth, requireRole } from '../../shared/auth';
import { staffLimit } from '../../shared/rate-limit';
import type { AppEnv } from '../../shared/types';
import { parseInput } from '../../shared/validate';
import { flagIssue, getQueue, moderate } from './service';

const moderators = requireRole('WARDEN', 'ADMIN');

export const moderationRoutes = new Hono<AppEnv>()
  .post(
    '/api/issues/:publicId/flag',
    requireAuth,
    validator('param', (value) => parseInput(issueParamSchema, value)),
    validator('json', (value) => parseInput(flagSchema, value)),
    async (c) => c.json(await flagIssue(c.get('config'), c.get('user'), c.req.valid('param').publicId, c.req.valid('json')), 201),
  )
  .get('/api/admin/moderation', requireAuth, moderators, async (c) => {
    c.header('Cache-Control', 'private, no-store');
    return c.json(await getQueue(c.get('config'), c.get('user')), 200);
  })
  .post(
    '/api/admin/issues/:publicId/moderate',
    requireAuth,
    moderators,
    staffLimit,
    validator('param', (value) => parseInput(issueParamSchema, value)),
    validator('json', (value) => parseInput(moderateSchema, value)),
    async (c) => c.json(await moderate(c.get('config'), c.get('user'), c.req.valid('param').publicId, c.req.valid('json')), 200),
  );
