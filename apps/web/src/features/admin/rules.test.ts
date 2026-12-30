import type { AdminUser, PlaceView } from '@complaints/shared';
import { describe, expect, it } from 'vitest';
import { mergeProblem, rolePlan } from './rules';

const shared: PlaceView = { hostelCode: 'K18', block: 'A', floor: 3, kind: 'WASHROOM', label: 'Washroom', placeId: 'K18-A-03-W1', exact: true };
const live = (publicId: string, place = shared) => ({ publicId, status: 'Open', moderationState: 'published', mergedIntoPublicId: null, place }) as const;
const room = (n: number): PlaceView => ({ ...shared, kind: 'ROOM', placeId: `K18-A-03-R${n}` });

describe('mergeProblem', () => {
  it('allows two live reports and names what stops the rest', () => {
    expect(mergeProblem(live('A'), live('B'))).toBeNull();
    expect(mergeProblem({ ...live('A'), mergedIntoPublicId: 'C' }, live('B'))).toContain('already merged into C');
    expect(mergeProblem(live('A'), { ...live('B'), mergedIntoPublicId: 'C' })).toContain('Keep that one');
    expect(mergeProblem(live('A'), { ...live('B'), status: 'Archived' })).toContain('archived');
    expect(mergeProblem({ ...live('A'), moderationState: 'flagged' }, live('B'))).toContain('flags');
    expect(mergeProblem({ ...live('A'), status: 'Archived' }, live('B'))).toContain('nothing to merge');
    expect(mergeProblem(live('A', room(1)), live('B', room(2)))).toContain('same room');
    expect(mergeProblem(live('A', room(1)), live('B', room(1)))).toBeNull();
    expect(mergeProblem(live('A', room(1)), live('B'))).toBeNull();
  });
  it('lets a flagged report be kept, as the API does', () => expect(mergeProblem(live('A'), { ...live('B'), moderationState: 'flagged' })).toBeNull());
});

describe('rolePlan', () => {
  const rao: AdminUser = { id: 'u1', displayName: 'Rao', emailDomain: 'nitw.ac.in', role: 'RESOLVER', assignedHostels: ['K18'], assignedCategories: ['ELECTRICAL'], suspended: false };
  const draft = { role: rao.role, hostels: ['K18'], categories: ['ELECTRICAL'] };
  it('will not save nothing, or staff with no scope', () => {
    expect(rolePlan(rao, draft, null).problem).toContain('Nothing has changed');
    expect(rolePlan(rao, { ...draft, hostels: [] }, null).problem).toContain('hostel');
    expect(rolePlan(rao, { ...draft, categories: [] }, null).problem).toContain('kind of problem');
    expect(rolePlan(rao, { ...draft, hostels: ['MEGA', 'K18'] }, null)).toMatchObject({ problem: null, risky: false });
  });
  it('asks twice about admin powers, in both directions', () => {
    expect(rolePlan(rao, { ...draft, role: 'ADMIN' }, null)).toMatchObject({ problem: null, risky: true });
    expect(rolePlan({ ...rao, role: 'ADMIN' }, { ...draft, role: 'STUDENT' }, null)).toMatchObject({ problem: null, risky: true });
  });
  it('gives a warden hostels and no kinds of problem', () => {
    expect(rolePlan(rao, { role: 'WARDEN', hostels: [], categories: [] }, null).problem).toContain('hostel');
    const plan = rolePlan(rao, { role: 'WARDEN', hostels: ['MEGA'], categories: [] }, null);
    expect(plan).toMatchObject({ problem: null, risky: false });
    expect(plan.summary).toContain('move residents');
  });
  it('stops an admin removing their own role', () => {
    expect(rolePlan({ ...rao, role: 'ADMIN' }, { ...draft, role: 'STUDENT' }, 'u1').problem).toContain('your own admin role');
  });
});
