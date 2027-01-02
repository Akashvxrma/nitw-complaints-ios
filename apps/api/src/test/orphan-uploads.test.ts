import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { purgeOrphanUploads } from '../features/uploads/orphans';
import { loadConfig } from '../shared/config';
import { logger } from '../shared/logger';
import { createTestDb } from './d1';
import { fileIssue, makeEnv, makeUser } from './lifecycle-helpers';
import { memoryBucket } from './r2';
import { FILES, upload } from './report-helpers';

vi.spyOn(logger, 'info').mockImplementation(() => {});

let test: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  test = await createTestDb();
});
afterAll(() => test.dispose());

describe('purgeOrphanUploads', () => {
  it.each(['0', 'zzzz'])('deletes day-old files of no report, wherever it starts (%s)', async (from) => {
    const bucket = memoryBucket();
    const env = makeEnv(test.db, { MEDIA_BUCKET: bucket });
    const user = await makeUser(env, 'STUDENT');
    const put = async () => (await upload(env, user.token, 'image/webp', FILES.webp)).storageKey;
    const [filed, abandoned, recent] = [await put(), await put(), await put()];
    await fileIssue(env, user, { category: 'WASHROOM', title: 'Broken tile', media: [{ storageKey: filed }] });
    for (const key of [filed, abandoned]) bucket.objects.get(key)!.uploaded = new Date(Date.now() - 25 * 3600_000);

    expect(await purgeOrphanUploads(loadConfig(env), Date.now(), from)).toBe(1);
    expect([...bucket.objects.keys()].sort()).toEqual([filed, recent].sort());
  });
});
