import { mergeSchema } from '@complaints/shared';
import { Hono } from 'hono';
import { validator } from 'hono/validator';
import { requireAuth, requireRole } from '../../shared/auth';
import { staffLimit } from '../../shared/rate-limit';
import type { AppEnv } from '../../shared/types';
import { parseInput } from '../../shared/validate';
import { deliverAfter } from '../notifications/deliver-after';
import { mergeIssues } from './service';

export const mergeRoutes = new Hono<AppEnv>().post(
  '/api/admin/issues/merge',
  requireAuth,
  requireRole('WARDEN', 'ADMIN'),
  staffLimit,
  deliverAfter,
  validator('json', (value) => parseInput(mergeSchema, value)),
  async (c) => c.json(await mergeIssues(c.get('config'), c.get('user'), c.req.valid('json')), 200),
);
