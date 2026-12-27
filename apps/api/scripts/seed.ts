// pnpm db:seed: fills hostels, places and escalation contacts in the local D1 that `wrangler dev` uses.
// `--demo` also adds clearly synthetic complaints; local development only.
// `--sql <file>` writes the plain seed as idempotent SQL instead (pnpm db:seed:remote applies it to a remote D1).
// `--env-file <path>` reads local secrets from there rather than from the default local secrets file.
import type { D1Database } from '@cloudflare/workers-types';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { getPlatformProxy } from 'wrangler';
import { seedHostels } from '../src/features/hostels/seed';
import { seedEscalationContacts } from '../src/features/sla/contacts-seed';
import { logger } from '../src/shared/logger';
import { assertDemoAllowed, seedDemo } from './demo-seed';
import { renderSeedSql } from './seed-sql';

// Strict: `--remote`, or any other flag this script does not have, stops it before anything is written.
const { values: flags } = parseArgs({ options: { sql: { type: 'string' }, demo: { type: 'boolean' }, 'env-file': { type: 'string' }, 'persist-to': { type: 'string' } } });

if (flags.sql !== undefined) {
  if (flags.demo) throw new Error('--demo is for the local database only, so it cannot be written as SQL');
  if (!flags.sql) throw new Error('Usage: seed.ts --sql <output.sql>');
  mkdirSync(dirname(flags.sql), { recursive: true });
  const sql = await renderSeedSql();
  writeFileSync(flags.sql, sql);
  logger.info('seed sql written', { file: flags.sql, statements: sql.split(';\n').length - 1 });
} else {
  const envFile = flags['env-file'];
  const proxy = await getPlatformProxy<{ DB: D1Database; ENVIRONMENT?: string; ESCROW_ENCRYPTION_KEY?: string }>({
    configPath: fileURLToPath(new URL('../wrangler.jsonc', import.meta.url)),
    ...(envFile ? { envFiles: [envFile] } : {}),
    // The same folder as `wrangler dev --persist-to`, which adds its own `v3`.
    ...(flags['persist-to'] ? { persist: { path: `${flags['persist-to']}/v3` } } : {}),
    remoteBindings: false,
  });
  try {
    const { DB } = proxy.env;
    if (flags.demo) assertDemoAllowed(proxy.env);
    const written = await seedHostels(DB);
    const newContacts = await seedEscalationContacts(DB);
    const demo = flags.demo ? await seedDemo(DB, proxy.env.ESCROW_ENCRYPTION_KEY!) : undefined;
    logger.info('seed complete', { ...written, newContacts, ...(demo ? { demo } : {}) });
  } finally {
    await proxy.dispose();
  }
}
