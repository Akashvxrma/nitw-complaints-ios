// FR-13 canonical merge: what moves, what is counted, and what is refused.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { logger } from '../shared/logger';
import { fileIssue, insertIssueRow, issueRow, upvote } from './lifecycle-helpers';
import { all, noticesFor, water } from './part5-helpers';
import { corroborate, detail, merge, moderate, flag, setup6, type World6 } from './part6-helpers';
import { call, MEGA_WASHROOM } from './report-helpers';

vi.spyOn(logger, 'info').mockImplementation(() => {});
vi.spyOn(logger, 'error').mockImplementation(() => {});

let w: World6;
beforeAll(async () => {
  w = await setup6();
});
afterAll(() => w.test.dispose());

describe('transfer', () => {
  it('moves reports, media and upvotes, counts people once, archives the source and links it', async () => {
    const target = await water(w);
    const source = await water(w, { title: 'Dry taps' });
    const both = await w.student();
    for (const { publicId } of [target, source]) expect((await upvote(w.env, both.token, publicId)).status).toBe(200);
    expect((await corroborate(w, both, target.publicId)).status).toBe(201);
    expect((await corroborate(w, both, source.publicId)).status).toBe(201);
    const anonymous = await w.student();
    expect((await corroborate(w, anonymous, source.publicId, { isPseudonymous: true, note: 'Same upstairs' })).status).toBe(201);
    expect((await upvote(w.env, anonymous.token, source.publicId)).status).toBe(200);

    const res = await merge(w, w.admin.token, source.publicId, target.publicId);
    expect(res.status).toBe(200);
    // target reporter, source reporter, the person who upvoted both (once), the anonymous one.
    expect(await res.json()).toMatchObject({ observationCount: 4 });

    const a = await detail(w, target.publicId, w.admin.token);
    expect(a).toMatchObject({ upvotes: 4, detailCount: 4 }); // the source's first report and three added details
    expect((await upvote(w.env, both.token, target.publicId)).status).toBe(200);
    expect((await issueRow(w.test.db, target.publicId))!.upvote_count).toBe(4); // re-keyed, so it is still their one vote
    expect(a.evidence.length).toBe(2);
    expect(a.reports.length).toBe(5);
    expect(a.history.at(-1)).toMatchObject({ eventType: 'MERGED', note: `${source.publicId} merged into this issue` });

    const b = await detail(w, source.publicId, w.admin.token);
    expect(b.mergedIntoPublicId).toBe(target.publicId);
    expect(b).toMatchObject({ status: 'Archived', archiveReason: 'DUPLICATE', evidence: [], reports: [] });
    expect(b.history.at(-1)!.eventType).toBe('MERGED');
    expect((await noticesFor(w, source.student.id)).some((n) => n.title.startsWith('Merged'))).toBe(true);

    // Nobody who already counted can count again, anonymous included.
    for (const person of [both, anonymous, source.student]) expect((await corroborate(w, person, target.publicId)).status).toBe(409);
    expect((await detail(w, target.publicId, anonymous.token)).viewer).toMatchObject({ hasObserved: true, canObserve: false });
    expect((await corroborate(w, both, source.publicId)).status).toBe(409);
  });

  it('counts one anonymous reporter of both issues once', async () => {
    const reporter = await w.student();
    const one = await fileIssue(w.env, reporter, { isPseudonymous: true });
    const two = await fileIssue(w.env, reporter, { isPseudonymous: true });
    expect(await (await merge(w, w.admin.token, two, one)).json()).toMatchObject({ observationCount: 1 });
  });
});

describe('refusals', () => {
  it('is for wardens and admins and two different issues', async () => {
    const a = await water(w);
    const b = await water(w);
    expect((await merge(w, w.resolver.token, a.publicId, b.publicId)).status).toBe(403);
    expect((await merge(w, w.admin.token, a.publicId, a.publicId)).status).toBe(422);
    expect((await merge(w, w.admin.token, a.publicId, 'NITW-K18-ZZZZZZ')).status).toBe(404);
  });

  it('rejects a circular merge and merging into a merged issue, and keeps chains flat', async () => {
    const [a, b, c] = [await water(w), await water(w), await water(w)];
    expect((await merge(w, w.admin.token, a.publicId, b.publicId)).status).toBe(200);
    const circular = await merge(w, w.admin.token, b.publicId, a.publicId);
    expect(circular.status).toBe(409);
    expect(await circular.text()).toContain('Circular');
    expect((await merge(w, w.admin.token, c.publicId, a.publicId)).status).toBe(409);
    expect((await merge(w, w.admin.token, a.publicId, c.publicId)).status).toBe(409);
    expect((await merge(w, w.admin.token, b.publicId, c.publicId)).status).toBe(200);
    expect((await detail(w, a.publicId, w.admin.token)).mergedIntoPublicId).toBe(c.publicId);
    expect((await issueRow(w.test.db, c.publicId))!.upvote_count).toBe(3);
  });

  it('never merges across hostels', async () => {
    const { publicId } = await water(w);
    const elsewhere = await insertIssueRow(w.test.db, { category: 'WATER_SUPPLY', placeId: MEGA_WASHROOM });
    const refused = await merge(w, w.admin.token, publicId, elsewhere);
    expect(refused.status).toBe(409);
    expect(await refused.text()).toContain('same hostel');
    expect((await issueRow(w.test.db, publicId))!.status).toBe('Open');
    expect((await merge(w, w.admin.token, publicId, elsewhere, { confirmCrossZone: true })).status).toBe(422);
  });

  it('will not carry flagged media across, and writes nothing when refused', async () => {
    const source = await water(w);
    const target = await water(w);
    for (let i = 0; i < 3; i++) await flag(w, await w.student(), source.publicId);
    expect((await merge(w, w.admin.token, source.publicId, target.publicId)).status).toBe(409);
    expect((await detail(w, source.publicId, w.admin.token)).evidence.length).toBe(1);
    await moderate(w, w.admin.token, source.publicId, { action: 'restore' });
    expect((await merge(w, w.admin.token, source.publicId, target.publicId)).status).toBe(200);
    const rows = await all<{ action: string }>(w.test.db, "SELECT action FROM moderation_actions WHERE action = 'merge'");
    expect(rows.length).toBeGreaterThan(0);
  });

  it('never carries one bedroom\'s names and photos to another, nor revives an archived report', async () => {
    const [a, b] = [await w.student(), await w.student()];
    const [mine, theirs] = [await fileIssue(w.env, a, { placeId: a.room }), await fileIssue(w.env, b, { placeId: b.room })];
    const { publicId: shared } = await water(w);
    for (const [from, into] of [[mine, theirs], [shared, theirs]] as const) {
      const refused = await merge(w, w.admin.token, from, into);
      expect(refused.status).toBe(409);
      expect(await refused.text()).toContain('same room');
    }
    expect((await merge(w, w.admin.token, await fileIssue(w.env, a, { placeId: a.room }), mine)).status).toBe(200);

    expect((await merge(w, w.admin.token, theirs, shared)).status).toBe(200); // one fault behind several rooms

    const { publicId: closed } = await water(w);
    await w.test.db.prepare("UPDATE issues SET status = 'Archived', archive_reason = 'OBSOLETE' WHERE public_id = ?").bind(closed).run();
    expect((await merge(w, w.admin.token, closed, shared)).status).toBe(409);
  });

  it('drops the merged issue from the feed', async () => {
    const source = await water(w);
    const target = await water(w);
    await merge(w, w.admin.token, source.publicId, target.publicId);
    const feed = await (await call(w.env, w.admin.token, 'GET', '/api/feed?sort=new')).text();
    expect(feed).not.toContain(source.publicId);
    expect(feed).toContain(target.publicId);
  });
});
