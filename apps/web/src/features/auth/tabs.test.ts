// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest';
import { sessionStore, setSession } from '../../lib/session';
import { followOtherTabs } from './api';

const refreshSession = vi.hoisted(() => vi.fn(async () => true));
vi.mock('../../lib/api-client', () => ({ api: {}, refreshSession }));

const user = { id: 'u1', displayName: 'A', role: 'STUDENT' as const, assignedHostels: [], assignedCategories: [], residence: null };
const other = (key: string | null, newValue: string | null) => window.dispatchEvent(new StorageEvent('storage', { key, newValue }));
followOtherTabs();
beforeEach(() => {
  refreshSession.mockClear();
  setSession({ accessToken: 't', user });
});

it('signs out with the other tabs', () => {
  other('hostel-theme', null);
  other('hostel-last-user', 'u1');
  expect(sessionStore.get().user).toBe(user);
  other('hostel-last-user', null);
  expect(sessionStore.get()).toMatchObject({ user: null, token: null });
  expect(refreshSession).not.toHaveBeenCalled();
});

it('drops the old session before it asks for the new person’s', () => {
  refreshSession.mockImplementationOnce(async () => {
    expect(sessionStore.get().user).toBeNull();
    return true;
  });
  other('hostel-last-user', 'u2');
  expect(refreshSession).toHaveBeenCalledTimes(1);
});
