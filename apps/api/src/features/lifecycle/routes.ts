import { issueParamSchema, statusChangeSchema, verifySchema } from '@complaints/shared';
import { Hono } from 'hono';
import { validator } from 'hono/validator';
import { requireAuth, requireRole } from '../../shared/auth';
import { staffLimit, userLimit } from '../../shared/rate-limit';
import type { AppEnv } from '../../shared/types';
import { parseInput } from '../../shared/validate';
import { deliverAfter } from '../notifications/deliver-after';
import { changeStatus } from './status-service';
import { verifyFix } from './verify-service';

// One vote per cycle is enforced in the database; this only blunts scripted hammering.
const verifyLimit = userLimit('verify', { limit: 60, windowS: 3600 });

export const lifecycleRoutes = new Hono<AppEnv>()
  .patch(
    '/api/issues/:publicId/status',
    requireAuth,
    // Early refusal for residents; the service then checks the issue's own hostel and category.
    requireRole('RESOLVER', 'WARDEN', 'ADMIN'),
    staffLimit,
    deliverAfter,
    validator('param', (value) => parseInput(issueParamSchema, value)),
    validator('json', (value) => parseInput(statusChangeSchema, value)),
    async (c) => {
      const result = await changeStatus(c.get('config'), c.get('user'), c.req.valid('param').publicId, c.req.valid('json'));
      return c.json(result, result.overrideRequested ? 202 : 200);
    },
  )
  .post(
    '/api/issues/:publicId/verify',
    requireAuth,
    verifyLimit,
    deliverAfter,
    validator('param', (value) => parseInput(issueParamSchema, value)),
    validator('json', (value) => parseInput(verifySchema, value)),
    async (c) => c.json(await verifyFix(c.get('config'), c.get('user'), c.req.valid('param').publicId, c.req.valid('json')), 201),
  );
