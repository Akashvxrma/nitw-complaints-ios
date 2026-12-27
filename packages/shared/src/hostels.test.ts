import { describe, expect, it } from 'vitest';
import { PLACE_ID_PATTERN } from './hostel-types';
import { areaLabel, findPlace, HOSTELS, PLACES, planFor } from './hostels';

const rooms = (code: string) => PLACES.filter((p) => p.hostelCode === code && p.kind === 'ROOM');

describe('hostel registry', () => {
  it('matches the room totals the institute publishes', () => {
    expect(rooms('K18')).toHaveLength(1194);
    expect(rooms('MEGA')).toHaveLength(1050);
  });

  it('matches the published floors, parts and lifts', () => {
    expect([HOSTELS.K18.levels, HOSTELS.K18.parts.length]).toEqual([10, 2]);
    expect([HOSTELS.MEGA.levels, HOSTELS.MEGA.parts.length]).toEqual([7, 3]);
    expect(planFor('K18', 1).filter((s) => s.kind === 'LIFT')).toHaveLength(8);
    expect(planFor('MEGA', 1).filter((s) => s.kind === 'LIFT')).toHaveLength(4);
  });

  it('gives every place one valid id, and every door one number per hostel', () => {
    expect(new Set(PLACES.map((p) => p.id)).size).toBe(PLACES.length);
    expect(PLACES.every((p) => PLACE_ID_PATTERN.test(p.id))).toBe(true);
    for (const code of ['K18', 'MEGA']) expect(new Set(rooms(code).map((p) => p.label)).size).toBe(rooms(code).length);
  });

  it('writes door numbers the way the published examples do', () => {
    expect(findPlace('K18-B-08-R20')?.label).toBe('B8-20');
    expect(findPlace('MEGA-C-00-R1')?.label).toBe('3001');
    expect(findPlace('MEGA-C-03-R6')?.label).toBe('3306');
  });

  it('has one corridor to report for every part of every floor', () => {
    expect(PLACES.filter((p) => p.kind === 'CORRIDOR')).toHaveLength(10 * 2 + 7 * 3);
  });

  it('has a washroom in every part of every floor, and says nothing about a room in an area label', () => {
    for (const h of Object.values(HOSTELS)) {
      for (let f = 0; f < h.levels; f++) for (const p of h.parts) expect(planFor(h.code, f).some((s) => s.block === p.code && s.kind === 'WASHROOM')).toBe(true);
    }
    expect(areaLabel(findPlace('K18-A-03-R12')!)).toBe('Zone A, Floor 3');
  });
});
