import type { AdminContact } from '@complaints/shared';
import { useState } from 'react';
import { EmptyState } from '../../components/EmptyState';
import { ContactEditor } from './ContactEditor';

const needsCheck = (c: AdminContact) => c.openReports > 0 || !c.verifiedAt;

/** The ladder's contacts, those reported wrong first. */
export function ContactsPanel({ contacts }: { contacts: AdminContact[] }) {
  const [q, setQ] = useState('');
  const [onlyOpen, setOnlyOpen] = useState(false);
  const waiting = contacts.filter(needsCheck).length;
  const needle = q.trim().toLowerCase();
  const shown = contacts
    .filter((c) => (!onlyOpen || needsCheck(c)) && (!needle || `${c.officeName} ${c.roleTitle} ${c.hostelCode ?? ''} ${c.category ?? ''}`.toLowerCase().includes(needle)))
    .sort((a, b) => b.openReports - a.openReports);
  return (
    <section id="contacts" className="stack" aria-labelledby="contacts-title">
      <h2 id="contacts-title">Who a complaint goes to</h2>
      <p className="hint">{contacts.length - contacts.filter((c) => !c.verifiedAt).length} of {contacts.length} verified. Saving a contact marks it as confirmed by you and turns on its call and email buttons for everyone, so check it with the office first.</p>
      <div className="admin-find">
        <label>Find a contact<input type="search" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <div className="segmented" role="group" aria-label="Which contacts">
          <button type="button" aria-pressed={!onlyOpen} onClick={() => setOnlyOpen(false)}>All ({contacts.length})</button>
          <button type="button" aria-pressed={onlyOpen} onClick={() => setOnlyOpen(true)}>To check ({waiting})</button>
        </div>
      </div>
      {!shown.length && (needle
        ? <EmptyState title="No contact matches" action={<button type="button" onClick={() => setQ('')}>Clear the search</button>}>Try the office, the role or a kind of problem.</EmptyState>
        : <EmptyState title="Nothing to check">Every contact is verified and none has been reported wrong.</EmptyState>)}
      <ul className="queue-list">{shown.map((c) => <ContactEditor key={c.id} contact={c} />)}</ul>
    </section>
  );
}
