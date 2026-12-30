import { expect, it } from 'vitest';
import { titleOf } from './page-change';

it('names the page, and a report by its number', () => {
  expect(titleOf('/directory')).toBe('Contacts | NITW Hostel Complaints');
  expect(titleOf('/i/nitw-k18-abc123')).toBe('Report NITW-K18-ABC123 | NITW Hostel Complaints');
  expect(titleOf('/nowhere')).toBe('NITW Hostel Complaints');
});
