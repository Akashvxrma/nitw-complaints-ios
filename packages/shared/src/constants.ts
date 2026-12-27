export const CATEGORIES = [
  'WASHROOM',
  'WATER_SUPPLY',
  'ELECTRICAL',
  'WIFI_NETWORK',
  'FURNITURE',
  'CIVIL',
  'LIFT',
  'MESS_HYGIENE',
  'CLEANING',
  'PEST',
  'SAFETY_HAZARD',
  'OTHER',
] as const;

/** How a category reads in the UI and in server-written summaries. */
export const CATEGORY_LABELS: Record<(typeof CATEGORIES)[number], string> = {
  WASHROOM: 'Washrooms',
  WATER_SUPPLY: 'Water and coolers',
  ELECTRICAL: 'Power, fans and lights',
  WIFI_NETWORK: 'Wi-Fi and LAN',
  FURNITURE: 'Furniture and locks',
  CIVIL: 'Walls, doors and leaks',
  LIFT: 'Lifts',
  MESS_HYGIENE: 'Mess and food',
  CLEANING: 'Cleaning and garbage',
  PEST: 'Pests and animals',
  SAFETY_HAZARD: 'Safety hazard',
  OTHER: 'Other',
};

export const ISSUE_STATUSES = [
  'Open',
  'Acknowledged',
  'Under review',
  'In progress',
  'Resolved',
  'Reopened',
  'Archived',
] as const;

/** The app serves exactly these two buildings. */
export const HOSTEL_CODES = ['MEGA', 'K18'] as const;


/**
 * STUDENT resident who registers a room. STAFF: institute address with no powers until an admin grants some.
 * RESOLVER: caretaker or tradesperson, limited to hostels and categories. WARDEN: runs whole hostels.
 * ADMIN: everything, including roles and room moves in both hostels.
 */
export const USER_ROLES = ['STUDENT', 'STAFF', 'RESOLVER', 'WARDEN', 'ADMIN'] as const;

export const SEVERITIES = ['low', 'medium', 'high'] as const;

export const PLACE_KINDS = ['ROOM', 'WASHROOM', 'WATER_POINT', 'LIFT', 'STAIRS', 'CORRIDOR', 'COMMON', 'MESS', 'OFFICE'] as const;

export const REPORT_KINDS = ['initial_report', 'observation', 'resolution_note', 'dispute_note'] as const;

/** status_history.event_type. OBSERVED is the FR-12 "I saw it too" audit entry. */
export const STATUS_EVENTS = ['CREATED', 'STATUS_CHANGE', 'MERGED', 'ESCALATED', 'TICKET_LINKED', 'REOPENED', 'VERIFIED', 'OBSERVED', 'REASSIGNED', 'MODERATED'] as const;


export type PlaceKind = (typeof PLACE_KINDS)[number];
export type Category = (typeof CATEGORIES)[number];
export type IssueStatus = (typeof ISSUE_STATUSES)[number];
export type HostelCode = (typeof HOSTEL_CODES)[number];
export type UserRole = (typeof USER_ROLES)[number];
export type Severity = (typeof SEVERITIES)[number];
