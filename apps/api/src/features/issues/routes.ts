import { createIssueSchema, duplicatesQuerySchema, issueParamSchema } from '@complaints/shared';
import { Hono } from 'hono';
import { validator } from 'hono/validator';
import { requireAuth } from '../../shared/auth';
import type { AppEnv } from '../../shared/types';
import { parseInput } from '../../shared/validate';
import { deliverAfter } from '../notifications/deliver-after';
import { createIssue } from './create-service';
import { getIssueDetail } from './detail-service';
import { findDuplicates } from './duplicates-service';

// Static paths are registered before /:publicId, so "duplicates" is never read as an id.
export const issueRoutes = new Hono<AppEnv>()
  .get(
    '/api/issues/duplicates',
    requireAuth,
    validator('query', (value) => parseInput(duplicatesQuerySchema, value)),
    async (c) => c.json(await findDuplicates(c.get('config'), c.get('user'), c.req.valid('query')), 200),
  )
  .post(
    '/api/issues',
    requireAuth,
    deliverAfter,
    validator('json', (value) => parseInput(createIssueSchema, value)),
    async (c) => c.json(await createIssue(c.get('config'), c.get('user'), c.req.valid('json'), c.req.header('CF-Connecting-IP')), 201),
  )
  .get(
    '/api/issues/:publicId',
    requireAuth,
    validator('param', (value) => parseInput(issueParamSchema, value)),
    async (c) => {
      // Per-viewer fields (viewer, signed links) must not be cached by anything shared.
      c.header('Cache-Control', 'private, no-store');
      return c.json(await getIssueDetail(c.get('config'), c.req.valid('param').publicId, c.get('user')), 200);
    },
  );
