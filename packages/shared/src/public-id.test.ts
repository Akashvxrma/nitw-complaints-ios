import { describe, expect, it } from 'vitest';
import { CATEGORIES, ISSUE_STATUSES, HOSTEL_CODES, USER_ROLES } from './constants';
import { generatePublicId, isPublicId } from './public-id';

describe('public ID', () => {
  it('generates a valid ID for both hostels', () => {
    for (const zone of HOSTEL_CODES) {
      for (let i = 0; i < 200; i++) {
        const id = generatePublicId(zone);
        expect(id.startsWith(`NITW-${zone}-`)).toBe(true);
        expect(isPublicId(id)).toBe(true);
      }
    }
  });

  it('accepts the documented example', () => {
    expect(isPublicId('NITW-MEGA-7K4Q9M')).toBe(true);
  });

  it.each([
    'NITW-MEGA-7K4Q9I',
    'NITW-MEGA-7K4Q9L',
    'NITW-MEGA-7K4Q9O',
    'NITW-MEGA-7K4Q9U',
    'NITW-MEGA-7k4q9m',
    'NITW-MEGA-7K4Q9',
    'NITW-MEGA-7K4Q9MM',
    'NITW-NOPE-7K4Q9M',
    'xNITW-MEGA-7K4Q9M',
    'NITW-MEGA-7K4Q9M\n',
  ])('rejects %j', (id) => {
    expect(isPublicId(id)).toBe(false);
  });

  it('keeps the canonical enum sizes', () => {
    expect([CATEGORIES.length, ISSUE_STATUSES.length, HOSTEL_CODES.length, USER_ROLES.length]).toEqual([12, 7, 2, 5]);
  });
});
