import { CATEGORY_LABELS, type DirectoryEntry } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';
import { useMutation } from '@tanstack/react-query';
import { BadgeCheck, Copy, Flag, Mail, Phone, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../lib/api-client';
import { unwrap, userMessage } from '../../lib/errors';
import { useSession } from '../../lib/session';
import { toast } from '../../lib/toast';

const day = (t: number) => new Date(t).toLocaleDateString('en-IN', { dateStyle: 'medium' });

/** One contact. Any listed number can be called (FR-23); the email link waits for the institute's confirmation. */
export function EntryRow({ entry }: { entry: DirectoryEntry }) {
  const { user } = useSession();
  const [copyFailed, setCopyFailed] = useState(false);
  const report = useMutation({
    mutationFn: () => unwrap(api.api.directory[':contactId'].flag.$post({ param: { contactId: entry.id }, json: { note: '' } })),
    onSuccess: () => toast('Wrong info reported to the admin'),
  });
  const copy = () => {
    // No clipboard on plain http; it can also be refused.
    if (!navigator.clipboard) return setCopyFailed(true);
    const reference = [entry.roleTitle, entry.officeName, entry.phone, entry.verified ? entry.email : null].filter(Boolean).join(', ');
    navigator.clipboard.writeText(reference).then(() => { setCopyFailed(false); toast(`Copied: ${reference}`); }, () => setCopyFailed(true));
  };
  const whose = <span className="visually-hidden"> {entry.roleTitle}, {entry.officeName}</span>;

  return (
    <li className="dir-row">
      <div>
        <h3>{entry.roleTitle}</h3>
        <p>{entry.officeName}{entry.officerName ? `, ${entry.officerName}` : ''}</p>
        <p className="hint facts">
          {entry.hostelCode && <span>{HOSTELS[entry.hostelCode].shortName}</span>}
          {entry.category && <span>{CATEGORY_LABELS[entry.category]}</span>}
          {entry.tier > 0 && <span>Fixes within {entry.slaResolveHours} hours</span>}
        </p>
      </div>
      <div>
        {entry.phone && <p className="mono">{entry.phone}</p>}
        {entry.email && <p>{entry.email}</p>}
        {!entry.phone && !entry.email && <p className="hint">No number or address listed yet</p>}
        {entry.verifiedAt ? (
          <p className="badge flag-ok"><BadgeCheck size={14} />Confirmed {day(entry.verifiedAt)}</p>
        ) : (
          <p className="badge flag-warn"><TriangleAlert size={14} />Not confirmed</p>
        )}
      </div>
      <div className="actions">
        {entry.phone && <a className="button" href={`tel:${entry.phone.replace(/[^\d+]/g, '')}`}><Phone size={18} />Call{whose}</a>}
        {/* An unconfirmed address is never a one-tap link. */}
        {entry.email && entry.verified && <a className="button" href={`mailto:${entry.email}`}><Mail size={18} />Email{whose}</a>}
        <button type="button" onClick={copy}><Copy size={18} />Copy{whose}</button>
        {user && (
          <button type="button" className="ghost" disabled={report.isPending || report.isSuccess} onClick={() => report.mutate()}>
            <Flag size={18} />{report.isSuccess ? 'Reported' : 'Report wrong info'}{whose}
          </button>
        )}
      </div>
      {copyFailed && <p className="problem" role="alert">This browser did not allow copying. Select the text and copy it instead.</p>}
      {report.error && <p className="problem" role="alert">{userMessage(report.error)}</p>}
    </li>
  );
}
