// FR-20 to FR-23: hostel metrics, CSV export, directory and contacts.
import { CSV_COLUMNS, DEPARTMENTS, type AdminContacts, type Directory, type HostelMetrics } from '@complaints/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { exportCsv } from '../features/hostels/metrics-service';
import { csvCell } from '../shared/csv';
import { LISTED_AT, SERVICES } from '../features/sla/contacts-data';
import { logger } from '../shared/logger';
import { loadViewer } from '../shared/viewer';
import { fileIssue, insertIssueRow, makeUser, upvote, type TestUser } from './lifecycle-helpers';
import { resolve, water } from './part5-helpers';
import { setup6, type World6 } from './part6-helpers';
import { call, MEGA_WASHROOM, WASHROOM } from './report-helpers';

vi.spyOn(logger, 'info').mockImplementation(() => {});
vi.spyOn(logger, 'error').mockImplementation(() => {});

let w: World6;
let warden: TestUser;
beforeAll(async () => {
  w = await setup6();
  warden = await makeUser(w.env, 'WARDEN', { hostels: ['K18'] });
});
afterAll(() => w.test.dispose());

const get = async <T>(path: string, token = w.admin.token) => (await (await call(w.env, token, 'GET', path)).json()) as T;
const patch = (path: string, json: Record<string, unknown>, token = w.admin.token) => call(w.env, token, 'PATCH', path, { json });
const metrics = (hostel = 'K18', token = w.admin.token) => get<HostelMetrics>(`/api/hostels/${hostel}/metrics`, token);

describe('hostel metrics', () => {
  it('reports null medians below five closed issues, then real numbers', async () => {
    const filed = [];
    for (let i = 0; i < 6; i++) filed.push(await water(w));
    for (const { publicId } of filed.slice(0, 4)) await resolve(w, publicId);
    const four = await metrics();
    expect(four.scorecard).toMatchObject({ total: 6, open: 2, closedSample: 4, medianAckHours: null, medianResolveHours: null, slaMetPct: null });
    await resolve(w, filed[4]!.publicId);
    const five = await metrics('K18', filed[0]!.student.token);
    expect(five.scorecard.closedSample).toBe(5);
    expect(five.scorecard.medianResolveHours).toEqual(expect.any(Number));
    expect(five.scorecard.slaMetPct).toBe(100);
    expect(five.weekly).toHaveLength(12);
    expect(five.weekly.at(-1)).toMatchObject({ opened: 6, resolved: 5 });
    expect(five.residents).toBe(6);
    expect((await call(w.env, w.admin.token, 'GET', '/api/hostels/NOPE/metrics')).status).toBe(422);
  });

  it('adds up by block, floor, category and washroom, and ranks what people want most', async () => {
    const wanted = await water(w, { placeId: 'K18-B-07-W2', category: 'WASHROOM', title: 'Drain blocked' });
    for (const user of [await w.student(), await w.student()]) expect((await upvote(w.env, user.token, wanted.publicId)).status).toBe(200);
    await insertIssueRow(w.test.db, { placeId: MEGA_WASHROOM, title: 'Not this hostel' });
    const m = await metrics();
    expect(m.byBlock.map((p) => [p.key, p.total, p.open])).toEqual([['A', 6, 1], ['B', 1, 1]]);
    expect(m.byFloor.filter((p) => p.total).map((p) => [p.key, p.total])).toEqual([['3', 6], ['7', 1]]);
    expect(m.byCategory.map((p) => [p.key, p.total, p.open])).toEqual([['WATER_SUPPLY', 6, 1], ['WASHROOM', 1, 1]]);
    expect(m.byCategory[0]!.medianResolveHours).toEqual(expect.any(Number));
    expect(m.byCategory[1]!.medianResolveHours).toBeNull();
    expect(m.washrooms.map((p) => [p.key, p.total])).toEqual([[WASHROOM, 6], ['K18-B-07-W2', 1]]);
    expect(m.mostWanted.map((p) => p.upvotes)).toEqual([3, 1]);
    expect(m.mostWanted[0]).toMatchObject({ publicId: wanted.publicId, title: 'Drain blocked' });
    for (const parts of [m.byBlock, m.byFloor, m.byCategory]) expect(parts.reduce((n, p) => n + p.total, 0)).toBe(m.scorecard.total);
    expect((await metrics('MEGA')).scorecard).toMatchObject({ total: 1, open: 1 });
  });

  it('counts a merged pair once', async () => {
    const before = (await metrics()).scorecard.total;
    const [a, b] = [await water(w), await water(w)];
    expect((await call(w.env, w.admin.token, 'POST', '/api/admin/issues/merge', { json: { sourcePublicId: a.publicId, targetPublicId: b.publicId } })).status).toBe(200);
    expect((await metrics()).scorecard.total).toBe(before + 1);
    await resolve(w, b.publicId);
  });
});

describe('CSV', () => {
  const EXPORT = '/api/hostels/K18/export.csv';

  it('guards every formula prefix and quotes separators', () => {
    for (const prefix of ['=', '+', '-', '@', '\t']) expect(csvCell(`${prefix}cmd`)).toBe(`'${prefix}cmd`);
    expect(csvCell('=HYPERLINK("a","b")')).toBe('"\'=HYPERLINK(""a"",""b"")"');
    expect(csvCell(-1)).toBe('-1');
    expect(csvCell(null)).toBe('');
  });

  it('exports exactly the listed columns with no PII', async () => {
    const reporter = await w.student();
    await fileIssue(w.env, reporter, { category: 'WATER_SUPPLY', title: 'SECRET-TITLE', description: 'SECRET-BODY', spotNote: 'SECRET-SPOT' });
    const res = await call(w.env, warden.token, 'GET', EXPORT);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toContain('text/csv');
    expect(res.headers.get('Content-Disposition')).toMatch(/attachment; filename="complaints-K18-.*\.csv"/);
    const csv = await res.text();
    const lines = csv.trimEnd().split('\r\n');
    expect(lines[0]).toBe(CSV_COLUMNS.join(','));
    expect(lines).toHaveLength(1 + 9); // seven above, the merged pair as one, and this one
    for (const leak of ['SECRET', reporter.id, reporter.name, '@', 'Test student', 'Dev ', 'MEGA']) expect(csv).not.toContain(leak);
    const hmacs = await w.test.db.prepare('SELECT reporter_hmac AS h, issue_id AS i FROM issue_reports WHERE reporter_hmac IS NOT NULL').all<{ h: string; i: string }>();
    expect(hmacs.results.length).toBeGreaterThan(0);
    for (const { h, i } of hmacs.results) expect(csv.includes(h) || csv.includes(i)).toBe(false);
  });

  it('is for staff: a resolver gets their categories, residents nothing, nobody the other hostel', async () => {
    const plumber = await makeUser(w.env, 'RESOLVER', { hostels: ['K18'], categories: ['WASHROOM'] });
    const lines = (await (await call(w.env, plumber.token, 'GET', EXPORT)).text()).trimEnd().split('\r\n').slice(1);
    expect(lines.map((l) => l.split(',')[1])).toEqual(['WASHROOM']);
    expect((await call(w.env, (await w.student()).token, 'GET', EXPORT)).status).toBe(403);
    expect((await call(w.env, warden.token, 'GET', '/api/hostels/MEGA/export.csv')).status).toBe(403);
    expect((await call(w.env, plumber.token, 'GET', '/api/hostels/MEGA/export.csv')).status).toBe(403);
  });

  it('pages by keyset without dropping or repeating a row', async () => {
    const admin = (await loadViewer(w.test.db, w.admin.id))!;
    const paged = await new Response(exportCsv(w.test.db, admin, 'K18', 2)).text();
    const whole = await new Response(exportCsv(w.test.db, admin, 'K18')).text();
    const ids = (csv: string) => csv.trimEnd().split('\r\n').slice(1).map((l) => l.split(',')[0]);
    expect(ids(paged)).toEqual(ids(whole));
    expect(new Set(ids(paged)).size).toBe(9);
  });
});

describe('directory and contact verification (R13)', () => {
  const contactId = 'seed:K18:1';
  const entry = async () => (await get<Directory>('/api/directory')).entries.find((e) => e.id === contactId)!;
  const openReports = async () => (await get<AdminContacts>('/api/admin/contacts')).contacts.find((c) => c.id === contactId)!;

  it('lists both ladders as published but not verified, and services on neither', async () => {
    const { entries } = await get<Directory>('/api/directory', (await w.student()).token);
    for (const hostel of ['MEGA', 'K18']) {
      const ladder = entries.filter((e) => e.hostelCode === hostel && e.tier > 0).sort((a, b) => a.tier - b.tier);
      expect(ladder.map((e) => [e.tier, e.verified, e.listedAt, !!e.officerName, !!e.phone])).toEqual([1, 2, 3, 4].map((t) => [t, false, LISTED_AT, true, true]));
    }
    expect(entries.filter((e) => e.tier === 0)).toHaveLength(SERVICES.length);
    // Something to call or write to on every line, and national numbers never pass as the institute's.
    expect(entries.every((e) => e.phone || e.email)).toBe(true);
    expect(entries.filter((e) => e.listedAt === null).map((e) => e.phone).sort()).toEqual(['108', '112', '1800-180-5522']);
    expect(entries.every((e) => DEPARTMENTS.includes(e.department))).toBe(true);
  });

  it('takes one "wrong info" report per person and clears it when an admin verifies', async () => {
    const student = await w.student();
    const report = () => call(w.env, student.token, 'POST', `/api/directory/${contactId}/flag`, { json: { note: 'Old number' } });
    expect((await report()).status).toBe(201);
    expect((await report()).status).toBe(409);
    expect((await call(w.env, student.token, 'POST', '/api/directory/nope/flag', { json: {} })).status).toBe(404);
    expect(await openReports()).toMatchObject({ openReports: 1, reportNotes: ['Old number'] });
    for (const user of [student, warden]) expect((await call(w.env, user.token, 'GET', '/api/admin/contacts')).status).toBe(403);

    expect((await entry()).verifiedAt).toBeNull();
    expect((await patch(`/api/admin/contacts/${contactId}`, { officerName: 'R. Rao' }, student.token)).status).toBe(403);
    expect((await patch(`/api/admin/contacts/${contactId}`, { email: 'not-an-email' })).status).toBe(422);
    const before = Date.now();
    expect((await patch(`/api/admin/contacts/${contactId}`, { officerName: 'R. Rao', phone: '+91 870 246 0000', slaResolveHours: 72 })).status).toBe(200);
    const verified = await entry();
    expect(verified).toMatchObject({ verified: true, officerName: 'R. Rao', slaResolveHours: 72, listedAt: null });
    expect(verified.verifiedAt!).toBeGreaterThanOrEqual(before);
    expect(await openReports()).toMatchObject({ openReports: 0 });
    // The same person may report it again once it has been reviewed.
    expect((await report()).status).toBe(201);
  });
});
