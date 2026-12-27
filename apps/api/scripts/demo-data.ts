// Made-up complaints for `seed.ts --demo`. Every title starts with [Demo]; nothing here describes a real fault or person.
import type { Category, IssueStatus, Severity } from '@complaints/shared';

/** place, category, severity, title, status, age in hours, upvotes, anonymous. */
export type DemoIssue = [place: string, category: Category, severity: Severity, title: string, status: IssueStatus, ageH: number, votes: number, anonymous?: boolean];

export const DEMO_ISSUES: DemoIssue[] = [
  ['K18-A-03-W1', 'WASHROOM', 'high', 'Two flushes not working', 'Open', 5, 11],
  ['K18-B-08-W1', 'WATER_SUPPLY', 'high', 'No water since morning', 'Acknowledged', 9, 14],
  ['K18-A-01-L1', 'LIFT', 'high', 'Lift stops between floors', 'In progress', 30, 13],
  ['K18-B-00-D1', 'WATER_SUPPLY', 'medium', 'Cooler water is warm', 'Open', 20, 7],
  ['K18-A-05-H1', 'ELECTRICAL', 'low', 'Corridor light flickers', 'Open', 60, 3],
  ['K18-B-05-W1', 'CLEANING', 'medium', 'Washroom not cleaned this week', 'Reopened', 200, 9, true],
  ['K18-A-07-H1', 'WIFI_NETWORK', 'medium', 'Wi-Fi drops every evening', 'Under review', 90, 10],
  ['K18-B-06-S1', 'SAFETY_HAZARD', 'high', 'Loose stair railing', 'Open', 2, 4],
  ['K18-A-02-W1', 'WASHROOM', 'low', 'Broken mirror', 'Resolved', 300, 2],
  ['K18-B-03-H1', 'PEST', 'medium', 'Wasps near the window', 'Resolved', 420, 5, true],
  ['K18-A-04-D1', 'WATER_SUPPLY', 'low', 'Cooler tap leaks', 'Resolved', 150, 4],
  ['K18-B-04-R5', 'FURNITURE', 'low', 'Cot plank broken', 'Open', 40, 1],
  ['K18-A-06-R11', 'ELECTRICAL', 'medium', 'Fan regulator stuck', 'Acknowledged', 26, 2],
  ['MEGA-A-03-W1', 'WASHROOM', 'high', 'Drain blocked and overflowing', 'Open', 7, 12],
  ['MEGA-B-02-W1', 'CLEANING', 'medium', 'Dustbins not emptied', 'Acknowledged', 33, 6, true],
  ['MEGA-C-04-D1', 'WATER_SUPPLY', 'high', 'Cooler gives a mild shock', 'In progress', 12, 13],
  ['MEGA-A-01-H1', 'ELECTRICAL', 'medium', 'Half the corridor is dark', 'Open', 50, 8],
  ['MEGA-B-05-H1', 'WIFI_NETWORK', 'medium', 'Access point is dead', 'Open', 75, 9],
  ['MEGA-C-01-L1', 'LIFT', 'medium', 'Lift door closes too fast', 'Under review', 110, 5],
  ['MEGA-A-04-S1', 'CIVIL', 'low', 'Cracked step', 'Open', 130, 2],
  ['MEGA-B-06-W1', 'WASHROOM', 'medium', 'Geyser not heating', 'Reopened', 260, 10],
  ['MEGA-C-02-H1', 'PEST', 'low', 'Ants along the skirting', 'Resolved', 380, 3],
  ['MEGA-A-05-W1', 'WATER_SUPPLY', 'medium', 'Low pressure in showers', 'Resolved', 210, 7],
  ['MEGA-B-03-R12', 'FURNITURE', 'medium', 'Cupboard hinge came off', 'Open', 16, 1],
  ['MEGA-C-05-R7', 'CIVIL', 'low', 'Damp patch on the ceiling', 'Resolved', 500, 2],
];
/** Bedrooms the demo residents live in: 14 per hostel, enough for the most upvotes above. The bedroom reporters come first. */
export const DEMO_ROOMS = {
  K18: ['K18-B-04-R5', 'K18-A-06-R11'],
  MEGA: ['MEGA-B-03-R12', 'MEGA-C-05-R7'],
} as const;
export const DEMO_RESIDENTS = 14;
