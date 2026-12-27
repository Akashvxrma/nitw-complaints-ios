import { issueParamSchema, UPVOTE_LIMIT } from '@complaints/shared';
import { Hono } from 'hono';
import { validator } from 'hono/validator';
import { requireAuth } from '../../shared/auth';
import { userLimit } from '../../shared/rate-limit';
import type { AppEnv } from '../../shared/types';
import { parseInput } from '../../shared/validate';
import { setUpvote } from './service';

const voteLimit = userLimit('upvote', UPVOTE_LIMIT);

export const upvoteRoutes = new Hono<AppEnv>()
  .post('/api/issues/:publicId/upvote', requireAuth, voteLimit, validator('param', (value) => parseInput(issueParamSchema, value)), async (c) =>
    c.json(await setUpvote(c.get('config'), c.req.valid('param').publicId, c.get('user'), true), 200),
  )
  .delete('/api/issues/:publicId/upvote', requireAuth, voteLimit, validator('param', (value) => parseInput(issueParamSchema, value)), async (c) =>
    c.json(await setUpvote(c.get('config'), c.req.valid('param').publicId, c.get('user'), false), 200),
  );
