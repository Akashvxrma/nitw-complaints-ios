import type { LadderContact } from '@complaints/shared';
import { ContactBadge, isTrusted } from './ContactBadge';

/** "Know your zone": one rung of the ladder. An unconfirmed address is shown as text, never as a one-tap link. */
export function ContactCard({ contact, heading }: { contact: LadderContact; heading: string }) {
  const trusted = isTrusted(contact);
  return (
    <div className="contact">
      <h3>{heading}</h3>
      <p><strong>{contact.roleTitle}</strong>{contact.officerName ? `, ${contact.officerName}` : ''}</p>
      <p>{contact.officeName}</p>
      {contact.email && <p>{trusted ? <a href={`mailto:${contact.email}`}>{contact.email}</a> : contact.email}</p>}
      {contact.phone && <p>{trusted ? <a href={`tel:${contact.phone}`}>{contact.phone}</a> : contact.phone}</p>}
      <ContactBadge contact={contact} />
    </div>
  );
}
