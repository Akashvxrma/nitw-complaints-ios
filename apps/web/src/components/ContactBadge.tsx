import type { LadderContact } from '@complaints/shared';
import { BadgeCheck, Landmark, TriangleAlert } from 'lucide-react';

const day = (t: number) => new Date(t).toLocaleDateString('en-IN', { dateStyle: 'medium' });

/** Good enough to call or write to: an admin confirmed it, or the institute publishes it. */
export const isTrusted = (c: Pick<LadderContact, 'verified' | 'listedAt'>) => c.verified || c.listedAt !== null;

/** How far a contact can be relied on, in words. */
export function ContactBadge({ contact, verifiedAt }: { contact: Pick<LadderContact, 'verified' | 'listedAt'>; verifiedAt?: number | null }) {
  if (contact.verified) return <p className="badge flag-ok"><BadgeCheck size={14} />Confirmed{verifiedAt ? ` ${day(verifiedAt)}` : ''}</p>;
  if (contact.listedAt !== null) return <p className="badge"><Landmark size={14} />Listed on nitw.ac.in, {day(contact.listedAt)}</p>;
  return <p className="badge flag-warn"><TriangleAlert size={14} />Not confirmed</p>;
}
