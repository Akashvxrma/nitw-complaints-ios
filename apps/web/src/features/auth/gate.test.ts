import type { Residence, SessionUser, UserRole } from '@complaints/shared';
import { describe, expect, it } from 'vitest';
import { canReport, pagesFor, tabsFor } from '../../components/nav';
import { gate } from './gate';
import { hostelsOf } from './roles';

const home: Residence = { placeId: 'K18-A-03-R1', hostelCode: 'K18', block: 'A', floor: 3, roomLabel: 'A3-01', since: 0, selfChangesLeft: 1 };
const user = (role: UserRole, residence: Residence | null = null): SessionUser => ({ id: 'u', displayName: 'U', role, assignedHostels: [], assignedCategories: [], residence });
const at = (who: SessionUser | null, path: string, rest = {}) => gate({ user: who, ready: true, offline: false, ...rest }, path);

describe('gate', () => {
  it('sends a student without a room to /register from every page but the contacts', () => {
    for (const path of ['/', '/building', '/report', '/i/NITW-K18-ABC123', '/metrics', '/my-room', '/admin']) expect(at(user('STUDENT'), path), path).toBe('/register');
    for (const path of ['/register', '/directory', '/privacy', '/help']) expect(at(user('STUDENT'), path), path).toBeNull();
  });
  it('leaves residents and staff alone', () => {
    expect(at(user('STUDENT', home), '/')).toBeNull();
    for (const role of ['STAFF', 'RESOLVER', 'WARDEN', 'ADMIN'] as const) expect(at(user(role), '/'), role).toBeNull();
  });
  it('asks for sign-in first, and decides nothing before the session is known', () => {
    expect(at(null, '/')).toBe('/auth');
    expect(at(null, '/register')).toBe('/auth');
    for (const path of ['/auth', '/privacy', '/help']) expect(at(null, path), path).toBeNull();
    expect(at(null, '/', { ready: false })).toBeNull();
  });
  it('lets a known resident report and see drafts without a connection, and nothing else', () => {
    expect(at(null, '/report', { offline: true })).toBeNull();
    expect(at(null, '/my-room', { offline: true })).toBeNull();
    expect(at(null, '/triage', { offline: true })).toBe('/auth');
  });
});

describe('navigation by role', () => {
  const paths = (who: SessionUser | null) => pagesFor(who).map((p) => p.to);
  it('shows each role only what it may open', () => {
    expect(paths(user('STUDENT', home))).toEqual(['/', '/building', '/metrics', '/my-room', '/scan', '/directory']);
    expect(paths(user('STUDENT'))).toEqual(['/directory']);
    expect(paths(user('STAFF'))).toEqual(['/directory']);
    expect(paths(user('RESOLVER'))).toEqual(['/triage', '/', '/building', '/metrics', '/directory']);
    expect(paths(user('WARDEN'))).toContain('/admin');
    expect(paths(user('ADMIN'))).toContain('/admin');
    expect(paths(null)).toEqual([]);
  });
  it('offers Report to residents only, and never more than five tabs', () => {
    expect(canReport(user('STUDENT', home))).toBe(true);
    for (const who of [user('STUDENT'), user('RESOLVER'), user('WARDEN'), user('ADMIN'), null]) expect(canReport(who)).toBe(false);
    expect(tabsFor(user('STUDENT', home))).toHaveLength(4);
    expect(tabsFor(user('ADMIN'))).toHaveLength(5);
  });
  it('gives each person the hostels they belong to', () => {
    expect(hostelsOf(user('STUDENT', home))).toEqual(['K18']);
    expect(hostelsOf({ ...user('WARDEN'), assignedHostels: ['MEGA'] })).toEqual(['MEGA']);
    expect(hostelsOf(user('ADMIN'))).toHaveLength(2);
    expect(hostelsOf(user('STAFF'))).toEqual([]);
  });
});
