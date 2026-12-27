// A throwaway in-memory D1 with every migration applied, in order, and the two hostels seeded.
import type { D1Database } from '@cloudflare/workers-types';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getPlatformProxy } from 'wrangler';
import { seedHostels } from '../features/hostels/seed';

export async function createTestDb({ seeded = true } = {}) {
  const proxy = await getPlatformProxy<{ DB: D1Database }>({
    configPath: fileURLToPath(new URL('../../wrangler.jsonc', import.meta.url)),
    persist: false,
    // Never this machine's real secrets: tests bring their own (env.ts).
    envFiles: [],
  });
  const dir = new URL('../../migrations/', import.meta.url);
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    const statements = readFileSync(new URL(file, dir), 'utf8').split('--> statement-breakpoint');
    await proxy.env.DB.batch(statements.map((s) => proxy.env.DB.prepare(s)));
  }
  if (seeded) await seedHostels(proxy.env.DB);
  return { db: proxy.env.DB, dispose: () => proxy.dispose() };
}
