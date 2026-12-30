import { Hono } from 'hono';
import type { AppEnv } from '../../shared/types';
import { deleteAccount } from './service';

export const accountRoutes = new Hono<AppEnv>().delete('/api/account', async (c) => c.json(await deleteAccount(c.get('config'), c.get('userId')), 200));
