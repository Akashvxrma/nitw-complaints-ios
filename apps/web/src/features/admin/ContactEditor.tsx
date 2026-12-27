import { CATEGORY_LABELS, type AdminContact } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';
import { BadgeCheck, PencilLine, TriangleAlert } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { userMessage } from '../../lib/errors';
import { toast } from '../../lib/toast';
import { useSaveContact } from './queries';

const day = (t: number) => new Date(t).toLocaleDateString('en-IN', { dateStyle: 'medium' });

/** FR-28 / audit R13: correct an escalation contact and stamp it verified. */
export function ContactEditor({ contact }: { contact: AdminContact }) {
  const save = useSaveContact(contact.id);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim();
    save.mutateAsync({
      officeName: text('officeName'), roleTitle: text('roleTitle'), officerName: text('officerName') || null,
      email: text('email') || null, phone: text('phone') || null,
      slaAckHours: Number(text('slaAckHours')), slaResolveHours: Number(text('slaResolveHours')), verified: true,
    }).then(() => {
      toast(`${text('roleTitle')} saved and marked verified`);
      close();
    }, () => undefined); // the failure shows below
  };
  const field = (name: keyof AdminContact, label: string, type = 'text', required = false) => (
    <label>{label}<input name={name} type={type} defaultValue={String(contact[name] ?? '')} required={required} min={type === 'number' ? 1 : undefined} /></label>
  );
  const reach = [contact.officerName, contact.email, contact.phone].filter(Boolean);

  return (
    <li className="notice admin-row">
      <div>
        <h3>{contact.roleTitle}</h3>
        <p>{contact.officeName}</p>
        <p className="facts">{reach.length ? reach.map((r) => <span key={r}>{r}</span>) : <span className="hint">No name, email or phone yet</span>}</p>
        <p className="hint facts">
          <span>{contact.hostelCode ? HOSTELS[contact.hostelCode].shortName : 'Both hostels'}</span>
          <span>{contact.category ? CATEGORY_LABELS[contact.category] : 'Every kind of problem'}</span>
          <span>{contact.tier ? `Step ${contact.tier}` : 'Service'}</span>
          {contact.verifiedAt
            ? <span className="badge flag-ok"><BadgeCheck size={14} />Verified {day(contact.verifiedAt)}</span>
            : <span className="badge flag-warn"><TriangleAlert size={14} />Not verified</span>}
        </p>
      </div>
      <button ref={button} type="button" aria-expanded={open} aria-label={`Edit and verify ${contact.roleTitle}, ${contact.officeName}`} onClick={() => setOpen(!open)}><PencilLine size={16} />Edit and verify</button>
      {contact.openReports > 0 && (
        <p className="problem">{contact.openReports === 1 ? '1 person says' : `${contact.openReports} people say`} this is wrong{contact.reportNotes.length ? `: ${contact.reportNotes.map((n) => `“${n}”`).join(', ')}` : '.'}</p>
      )}
      {open && (
        <form className="admin-fields" aria-label={`Edit ${contact.roleTitle}`} onSubmit={submit}>
          {field('officeName', 'Office', 'text', true)}
          {field('roleTitle', 'Role', 'text', true)}
          {field('officerName', 'Officer')}
          {field('email', 'Email', 'email')}
          {field('phone', 'Phone', 'tel')}
          {field('slaAckHours', 'Acknowledge within (hours)', 'number', true)}
          {field('slaResolveHours', 'Resolve within (hours)', 'number', true)}
          <div className="actions">
            <button type="submit" className="primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save and mark verified'}</button>
            <button type="button" className="ghost" disabled={save.isPending} onClick={close}>Cancel</button>
          </div>
        </form>
      )}
      {save.error && <p className="problem" role="alert">{userMessage(save.error)}</p>}
    </li>
  );
}
