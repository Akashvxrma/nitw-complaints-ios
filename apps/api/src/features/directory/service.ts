// FR-23: the hostel directory, its upkeep by admins, and "report wrong contact info".
import { CONTACT_FLAG_LIMIT, ConflictError, NotFoundError, type AuthUser, type Category, type Department, type Directory, type AdminContacts, type ContactPatchInput } from '@complaints/shared';
import type { D1Database } from '@cloudflare/workers-types';
import type { Config } from '../../shared/config';
import { isUniqueViolation } from '../../shared/db/guarded';
import { contactFlagHmac } from '../../shared/escrow';
import { consumeFor } from '../../shared/rate-limit';
import * as repo from './repository';

const DESKS: Partial<Record<Category, Department>> = { WIFI_NETWORK: 'NETWORK', SAFETY_HAZARD: 'SECURITY', MESS_HYGIENE: 'MESS' };

/** A row filed for one category belongs to its desk; the rest of the ladder is the hostel office. */
export const departmentOf = (c: { department: Department | null; category: Category | null }): Department =>
  c.department ?? (c.category ? (DESKS[c.category] ?? 'MAINTENANCE') : 'HOSTEL_OFFICE');

export async function getDirectory(db: D1Database): Promise<Directory> {
  const rows = await repo.listContacts(db);
  return {
    entries: rows.map((c) => ({
      id: c.id, department: departmentOf(c), hostelCode: c.hostelCode, category: c.category, tier: c.tier,
      roleTitle: c.roleTitle, officeName: c.officeName, officerName: c.officerName, email: c.email, phone: c.phone,
      whatsappEnabled: c.whatsappEnabled, slaAckHours: c.slaAckHours, slaResolveHours: c.slaResolveHours,
      verified: c.verifiedAt !== null, verifiedAt: c.verifiedAt?.getTime() ?? null, listedAt: c.listedAt?.getTime() ?? null,
    })),
  };
}

export async function flagContact(config: Config, user: AuthUser, contactId: string, note: string) {
  const key = config.ESCROW_ENCRYPTION_KEY;
  await consumeFor(config, 'contact-flag', user.id, CONTACT_FLAG_LIMIT);
  if (!(await repo.contactExists(config.DB, contactId))) throw new NotFoundError('Contact not found');
  try {
    await repo.insertContactReport(config.DB, { contactId, reporterHmac: await contactFlagHmac(user.id, contactId, key), note: note || null });
  } catch (error) {
    if (isUniqueViolation(error, 'contact_reports.reporter_hmac')) throw new ConflictError('You have already reported this contact');
    throw error;
  }
  return { ok: true as const };
}

/** ADMIN: every contact, with what residents say is wrong. Reports carry no user id, so none can be shown. */
export async function getAdminContacts(db: D1Database): Promise<AdminContacts> {
  const [contacts, reports] = await Promise.all([repo.listAllContacts(db), repo.listOpenContactReports(db)]);
  return {
    contacts: contacts.map((c) => {
      const open = reports.filter((r) => r.contactId === c.id);
      return {
        id: c.id, hostelCode: c.hostelCode, category: c.category, tier: c.tier, roleTitle: c.roleTitle, officeName: c.officeName, officerName: c.officerName,
        email: c.email, phone: c.phone, slaAckHours: c.slaAckHours, slaResolveHours: c.slaResolveHours, verifiedAt: c.verifiedAt?.getTime() ?? null,
        openReports: open.length, reportNotes: open.flatMap((r) => (r.note ? [r.note] : [])),
      };
    }),
  };
}

export async function patchContact(config: Config, id: string, { verified, ...fields }: ContactPatchInput) {
  const verifiedAt = verified ? new Date() : null;
  if (!(await repo.updateContact(config.DB, id, { ...fields, verifiedAt, listedAt: null }))) throw new NotFoundError('Contact not found');
  return { id, verifiedAt: verifiedAt?.getTime() ?? null };
}
