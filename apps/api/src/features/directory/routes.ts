import { contactFlagSchema, contactParamSchema, contactPatchSchema } from '@complaints/shared';
import { Hono } from 'hono';
import { validator } from 'hono/validator';
import { requireAuth, requireRole } from '../../shared/auth';
import { staffLimit } from '../../shared/rate-limit';
import type { AppEnv } from '../../shared/types';
import { parseInput } from '../../shared/validate';
import { flagContact, getAdminContacts, getDirectory, patchContact } from './service';

export const directoryRoutes = new Hono<AppEnv>()
  .get('/api/directory', requireAuth, async (c) => c.json(await getDirectory(c.get('config').DB), 200))
  .post(
    '/api/directory/:contactId/flag',
    requireAuth,
    validator('param', (value) => parseInput(contactParamSchema, value)),
    validator('json', (value) => parseInput(contactFlagSchema, value)),
    async (c) => c.json(await flagContact(c.get('config'), c.get('user'), c.req.valid('param').contactId, c.req.valid('json').note), 201),
  )
  .get('/api/admin/contacts', requireAuth, requireRole('ADMIN'), async (c) => {
    c.header('Cache-Control', 'private, no-store');
    return c.json(await getAdminContacts(c.get('config').DB), 200);
  })
  .patch(
    '/api/admin/contacts/:contactId',
    requireAuth,
    requireRole('ADMIN'),
    staffLimit,
    validator('param', (value) => parseInput(contactParamSchema, value)),
    validator('json', (value) => parseInput(contactPatchSchema, value)),
    async (c) => c.json(await patchContact(c.get('config'), c.req.valid('param').contactId, c.req.valid('json')), 200),
  );
