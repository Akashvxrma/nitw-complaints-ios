import type { RequestIdVariables } from 'hono/request-id';
import type { Bindings, Config } from './config';
import type { Viewer } from './viewer';

export type AppEnv = {
  Bindings: Bindings;
  /** `userId` is what the token proves; `user` is that person as the database has them now (requireAuth). */
  Variables: RequestIdVariables & { config: Config; userId?: string; user?: Viewer };
};
