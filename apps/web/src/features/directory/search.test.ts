import type { DirectoryEntry } from '@complaints/shared';
import { describe, expect, it } from 'vitest';
import { matches } from './search';

const entry = {
  id: '1', tier: 2, roleTitle: 'Warden', officeName: 'Mega Warden Office', officerName: null, email: 'warden@nitw.ac.in', phone: '1800-180-5522',
  verified: false, department: 'HOSTEL_OFFICE', hostelCode: 'MEGA', category: 'WATER_SUPPLY', slaAckHours: 4, slaResolveHours: 24, verifiedAt: null, listedAt: null,
} as DirectoryEntry;

describe('directory search', () => {
  it('finds every word in any order, across fields', () => {
    expect(matches(entry, 'office warden')).toBe(true);
    expect(matches(entry, ' WATER  mega ')).toBe(true);
    expect(matches(entry, 'warden security')).toBe(false);
  });
  it('finds a number however it is typed', () => {
    expect(matches(entry, '18001805522')).toBe(true);
    expect(matches(entry, '1800 180')).toBe(true);
    expect(matches(entry, '999')).toBe(false);
  });
  it('keeps everything for a blank search', () => expect(matches(entry, '  ')).toBe(true));
});
