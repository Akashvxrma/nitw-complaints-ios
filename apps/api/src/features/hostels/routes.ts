import { hostelParamSchema, placeOverrideSchema, placeParamSchema, roomsQuerySchema } from '@complaints/shared';
import { Hono } from 'hono';
import { validator } from 'hono/validator';
import { requireAuth, requireRole } from '../../shared/auth';
import { userLimit } from '../../shared/rate-limit';
import type { AppEnv } from '../../shared/types';
import { parseInput } from '../../shared/validate';
import { exportCsv, getMetrics } from './metrics-service';
import { getLive, getRooms, overridePlace } from './service';

const hostelParam = validator('param', (value) => parseInput(hostelParamSchema, value));
/** An export reads the whole hostel. */
const exportLimit = userLimit('export', { limit: 20, windowS: 600 });
const placeLimit = userLimit('place', { limit: 240, windowS: 3600 });

export const hostelRoutes = new Hono<AppEnv>()
  .get('/api/hostels/:hostel/rooms', requireAuth, hostelParam, validator('query', (value) => parseInput(roomsQuerySchema, value)), async (c) => {
    c.header('Cache-Control', 'private, no-store');
    return c.json(await getRooms(c.get('config').DB, c.get('user'), c.req.valid('param').hostel, c.req.valid('query')), 200);
  })
  .get('/api/hostels/:hostel/live', requireAuth, hostelParam, async (c) => {
    c.header('Cache-Control', 'private, no-store');
    return c.json(await getLive(c.get('config').DB, c.get('user'), c.req.valid('param').hostel), 200);
  })
  .get('/api/hostels/:hostel/metrics', requireAuth, hostelParam, async (c) => {
    c.header('Cache-Control', 'private, no-store');
    return c.json(await getMetrics(c.get('config').DB, c.get('user'), c.req.valid('param').hostel), 200);
  })
  .get('/api/hostels/:hostel/export.csv', requireAuth, requireRole('RESOLVER', 'WARDEN', 'ADMIN'), exportLimit, hostelParam, (c) => {
    const { hostel } = c.req.valid('param');
    const csv = exportCsv(c.get('config').DB, c.get('user'), hostel);
    c.header('Content-Type', 'text/csv; charset=utf-8');
    c.header('Content-Disposition', `attachment; filename="complaints-${hostel}-${new Date().toISOString().slice(0, 10)}.csv"`);
    c.header('Cache-Control', 'no-store');
    return c.body(csv, 200);
  })
  .patch(
    '/api/admin/places/:placeId',
    requireAuth,
    requireRole('WARDEN', 'ADMIN'),
    placeLimit,
    validator('param', (value) => parseInput(placeParamSchema, value)),
    validator('json', (value) => parseInput(placeOverrideSchema, value)),
    async (c) => c.json(await overridePlace(c.get('config').DB, c.get('user'), c.req.valid('param').placeId, c.req.valid('json')), 200),
  );
