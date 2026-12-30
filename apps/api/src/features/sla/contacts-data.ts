// Who to call, as the institute publishes it. Sources and what was left out: docs/contact-sources.md.
// Office lines and role addresses only, except hall assistants, for whom the institute lists nothing else. An entry whose
// number or address differs between two official pages goes without it.
import type { Department, HostelCode } from '@complaints/shared';

/** The day every entry below was read on nitw.ac.in. Move it only after reading all of them again. */
export const LISTED_AT = Date.UTC(2026, 11, 30);

type Published = { officer?: string; phone?: string; email?: string };
export type Rung = Published & { hostel: HostelCode; tier: 1 | 2 | 3 | 4; role: string; office: string };
export type Service = Published & { key: string; department: Department; hostel?: HostelCode; role: string; office: string; /** National numbers come from no NITW page. */ national?: true };

const CHIEF_WARDEN = { tier: 3, role: 'Chief Warden', office: "Chief Warden's Office", officer: 'Prof. P Hari Prasada Reddy', phone: '9490165356', email: 'chiefwarden@nitw.ac.in' } as const;
const DEAN = { tier: 4, role: 'Dean of Student Welfare', office: "Dean's Office", officer: 'Prof. K Kiran Kumar', phone: '9490165362', email: 'dean_sa@nitw.ac.in' } as const;

/** One contact per hostel and tier. */
export const LADDER: Rung[] = [
  { hostel: 'K18', tier: 1, role: 'Hall Assistant', office: 'Ramappa Hall of Residence', officer: 'T Pochaiah', phone: '9849552868' },
  { hostel: 'K18', tier: 2, role: 'Warden', office: 'Ramappa Hall of Residence', officer: 'Prof. T Vinay Kumar', phone: '9491065005', email: 'wdn_ramhor1@nitw.ac.in' },
  { hostel: 'K18', ...CHIEF_WARDEN },
  { hostel: 'K18', ...DEAN },
  { hostel: 'MEGA', tier: 1, role: 'Hall Assistant', office: 'Kakatiya Hall of Residence', officer: 'Md Iqbal', phone: '7702062746' },
  { hostel: 'MEGA', tier: 2, role: 'Warden', office: 'Kakatiya Hall of Residence', officer: 'Prof. Ram Krishan', phone: '9491065956', email: 'wdn_kkthor1@nitw.ac.in' },
  { hostel: 'MEGA', ...CHIEF_WARDEN },
  { hostel: 'MEGA', ...DEAN },
];

/** Directory entries that are not rungs (tier 0). */
export const SERVICES: Service[] = [
  { key: 'emergency', department: 'HELPLINES', role: 'Emergency (police, fire, medical)', office: 'National Emergency Number', phone: '112', national: true },
  { key: 'ambulance', department: 'HELPLINES', role: 'Ambulance', office: 'State Ambulance Service', phone: '108', national: true },
  { key: 'anti-ragging', department: 'HELPLINES', role: 'Anti-ragging helpline', office: 'UGC Anti-Ragging', phone: '1800-180-5522', national: true },
  { key: 'nitw-ambulance', department: 'HEALTH', role: 'Institute ambulance (24 hours)', office: 'Institute Health Centre', phone: '9491065006' },
  { key: 'nitw-medical-officer', department: 'HEALTH', role: 'Medical Officer in charge', office: 'Institute Health Centre', phone: '9490165359' },
  { key: 'nitw-counselling', department: 'HEALTH', role: 'Student counselling', office: 'Students Counselling Services', email: 'stu_counselingservice@nitw.ac.in' },
  { key: 'nitw-wellness', department: 'HEALTH', role: 'Mental health and wellness', office: 'Center for Mental Health and Wellness', email: 'cmhwelbeing@nitw.ac.in' },
  { key: 'nitw-main-gate', department: 'SECURITY', role: 'Campus security (24 hours)', office: 'Main Gate', phone: '8332969706' },
  { key: 'nitw-woman-protection', department: 'SECURITY', role: 'Woman Protection Cell', office: 'NIT Warangal', phone: '8332969705' },
  { key: 'police-kazipet', department: 'SECURITY', role: 'Police station', office: 'Kazipet Police Station', phone: '9491089137' },
  { key: 'warden-k18-2', department: 'HOSTEL_OFFICE', hostel: 'K18', role: 'Warden', office: 'Ramappa Hall of Residence', officer: 'Prof. Rajib Sarkar', email: 'wdn_ramhor2@nitw.ac.in' },
  { key: 'warden-mega-2', department: 'HOSTEL_OFFICE', hostel: 'MEGA', role: 'Warden', office: 'Kakatiya Hall of Residence', officer: 'Prof. R Arun Kumar', phone: '9491065969', email: 'wdn_kkthor2@nitw.ac.in' },
  { key: 'mess-ifc-ab', department: 'MESS', role: 'Mess warden, IFC-A and IFC-B', office: 'Institute Food Courts', officer: 'Prof. Jew Das', phone: '9491065971', email: 'wdn_ifca@nitw.ac.in' },
  { key: 'mess-ifc-cd', department: 'MESS', role: 'Mess warden, IFC-C and IFC-D', office: 'Institute Food Courts', officer: 'Prof. Shiva Darshan S L', phone: '9491065968', email: 'wdn_ifcc@nitw.ac.in' },
];
