import { expect, it, vi } from 'vitest';
import { loggedPath, logger } from '../shared/logger';

it('never logs the values bound to a failed query', () => {
  const out = vi.spyOn(console, 'error').mockImplementation(() => {});
  const message = 'Failed query: insert into "users" values (?, ?)\nparams: hash-of-email,Asha Rao';
  logger.error(message, { error: `Error: ${message}`, stack: `Error: ${message}\n    at run (index.js:1:1)` });
  const line = String(out.mock.calls[0]![0]);
  out.mockRestore();
  expect(line).not.toMatch(/Asha|hash-of-email/);
  expect(line).toContain('insert into');
  expect(line).toContain('at run (index.js:1:1)');
});

it('leaves the user named in a staff path out of the logs', () => {
  expect(loggedPath('/api/residents/3f2b8c1e-0a4d-4e7b-9c55-1234567890ab/room')).toBe('/api/residents/:id/room');
  expect(loggedPath('/api/issues/NITW-2027-0001')).toBe('/api/issues/NITW-2027-0001');
});
