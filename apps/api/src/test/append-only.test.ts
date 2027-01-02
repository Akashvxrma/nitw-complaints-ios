import { drizzle } from 'drizzle-orm/d1';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { escalationContacts, escalationLogs, issues, moderationActions, roleGrants, roomAssignments, statusHistory, users } from '../shared/db/schema';
import { createTestDb } from './d1';

let test: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
  test = await createTestDb();
  const orm = drizzle(test.db);
  await orm.insert(issues).values({
    id: 'issue-1', publicId: 'NITW-K18-000001', category: 'OTHER', title: 't', description: 'd',
    severity: 'low', hostelCode: 'K18', block: 'A', floor: 3, placeId: 'K18-A-03-W1', placeKind: 'WASHROOM',
  });
  await orm.insert(statusHistory).values([{ id: 'h1', issueId: 'issue-1', eventType: 'CREATED', actorLabel: 'a' }, { id: 'h2', issueId: 'issue-1', eventType: 'OBSERVED', actorLabel: 'b', actorRole: 'STUDENT' }]);
  await orm.insert(users).values({ id: 'u1', emailDomain: 'student.nitw.ac.in', emailHash: 'e1', displayName: 'U' });
  await orm.insert(moderationActions).values({ id: 'm1', issueId: 'issue-1', moderatorUserId: 'u1', action: 'restore' });
  await orm.insert(roleGrants).values({ id: 'g1', userId: 'u1', fromRole: 'STUDENT', toRole: 'STUDENT', assignedHostels: [], assignedCategories: [] });
  await orm.insert(roomAssignments).values({ id: 'r1', userId: 'u1', toPlaceId: 'K18-A-03-R1', source: 'REGISTER', actorUserId: 'u1' });
  await orm.insert(escalationContacts).values({
    id: 'c1', tier: 1, roleTitle: 'r', officeName: 'o', slaAckHours: 1, slaResolveHours: 2,
  });
  await orm.insert(escalationLogs).values({
    id: 'l1', issueId: 'issue-1', contactId: 'c1', tier: 1, channel: 'email', triggeredBy: 'USER_TAP',
  });
});
afterAll(() => test.dispose());

describe.each([
  ['status_history', 'h1', "note = 'edited'", "(id, issue_id, event_type, actor_label, created_at) VALUES ('h1', 'issue-1', 'CREATED', 'forged', 0)"],
  ['escalation_logs', 'l1', 'tier = 4', "(id, issue_id, contact_id, tier, channel, triggered_by, created_at) VALUES ('l1', 'issue-1', 'c1', 4, 'x', 'USER_TAP', 0)"],
  ['moderation_actions', 'm1', "note = 'edited'", "(id, issue_id, moderator_user_id, action, created_at) VALUES ('m1', 'issue-1', 'u1', 'reject', 0)"],
  ['role_grants', 'g1', "to_role = 'ADMIN'", "(id, user_id, from_role, to_role, assigned_hostels, assigned_categories, created_at) VALUES ('g1', 'u1', 'STUDENT', 'ADMIN', '[]', '[]', 0)"],
  ['room_assignments', 'r1', "source = 'STAFF_MOVE'", "(id, user_id, to_place_id, source, actor_user_id, created_at) VALUES ('r2', 'u1', 'K18-A-03-R2', 'REGISTER', 'u1', 0)"],
])('%s is append-only', (table, id, change, replacement) => {
  const rows = async () => (await test.db.prepare(`SELECT * FROM ${table}`).all()).results;

  it.each([
    ['UPDATE', `UPDATE ${table} SET ${change} WHERE id = '${id}'`],
    ['DELETE', `DELETE FROM ${table} WHERE id = '${id}'`],
    ['INSERT OR REPLACE', `INSERT OR REPLACE INTO ${table} ${replacement}`],
  ])('rejects %s', async (_verb, statement) => {
    const before = await rows();
    await expect(test.db.prepare(statement).run()).rejects.toThrow(`${table} is append-only`);
    expect(await rows()).toEqual(before);
  });
});

describe('the one change the history allows', () => {
  it('takes a name out, and nothing else with it', async () => {
    const run = (set: string) => test.db.prepare(`UPDATE status_history SET ${set} WHERE id = 'h2'`).run();
    for (const set of ["actor_label = 'someone else'", "actor_label = 'Former resident', note = 'edited'", "actor_label = 'Former resident', actor_role = NULL", "actor_label = 'Former resident', created_at = 0"]) {
      await expect(run(set), set).rejects.toThrow('status_history is append-only');
    }
    await run("actor_label = 'Former resident'");
    expect(await test.db.prepare("SELECT actor_label FROM status_history WHERE id = 'h2'").first('actor_label')).toBe('Former resident');
  });
});
