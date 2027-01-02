import { HOSTEL_CODES, type Department, type Directory, type DirectoryEntry } from '@complaints/shared';
import { HOSTELS } from '@complaints/shared/hostels';
import { useQuery } from '@tanstack/react-query';
import { Phone, Search, TriangleAlert, X } from 'lucide-react';
import { useState } from 'react';
import { isTrusted } from '../../components/ContactBadge';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { QueryState } from '../../components/QueryState';
import { Skeleton } from '../../components/Skeleton';
import { api } from '../../lib/api-client';
import { unwrap } from '../../lib/errors';
import '../../styles/insights.css';
import { EntryRow } from './EntryRow';
import { DEPARTMENT_LABELS, DEPARTMENT_ORDER, matches } from './search';

/** FR-23: instant search and department chips over the whole directory (it is a few dozen rows). */
export function DirectoryPage() {
  const directory = useQuery({ queryKey: ['directory'], queryFn: () => unwrap<Directory>(api.api.directory.$get()), staleTime: 10 * 60_000 });
  const [q, setQ] = useState('');
  const [department, setDepartment] = useState<Department | null>(null);
  const [hostel, setHostel] = useState('');

  const shown = directory.data?.entries.filter((e) => (!department || e.department === department) && (!hostel || !e.hostelCode || e.hostelCode === hostel) && matches(e, q));
  const clear = () => { setQ(''); setDepartment(null); setHostel(''); };

  return (
    <section className="insights" aria-labelledby="directory-title">
      <PageHeader id="directory-title" title="Contacts" lead="Who looks after your hostel, and who to call."
        actions={<a className="button primary" href="tel:112"><Phone size={18} />Emergency: call 112</a>} />
      <div className="dir-find" role="search">
        <label className="dir-search">Search
          <span><Search size={20} aria-hidden="true" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Try “warden” or “Wi-Fi”" autoComplete="off" enterKeyHint="search" /></span>
        </label>
        <label>Hostel
          <select value={hostel} onChange={(e) => setHostel(e.target.value)}>
            <option value="">Both</option>
            {HOSTEL_CODES.map((code) => <option key={code} value={code}>{HOSTELS[code].shortName}</option>)}
          </select>
        </label>
        <div className="dir-chips" role="group" aria-label="Department">
          <button type="button" aria-pressed={!department} onClick={() => setDepartment(null)}>All</button>
          {DEPARTMENT_ORDER.map((d) => (
            <button key={d} type="button" aria-pressed={department === d} onClick={() => setDepartment(department === d ? null : d)}>{DEPARTMENT_LABELS[d]}</button>
          ))}
        </div>
      </div>
      {shown ? <Contacts shown={shown} filtered={!!(q.trim() || department || hostel)} clear={clear} />
        : directory.error ? <QueryState error={directory.error} retry={() => void directory.refetch()} />
          : <Skeleton rows={5} height={104} label="Loading the contacts…" />}
    </section>
  );
}

function Contacts({ shown, filtered, clear }: { shown: DirectoryEntry[]; filtered: boolean; clear: () => void }) {
  const unconfirmed = shown.filter((e) => !isTrusted(e) && e.department !== 'HELPLINES').length;
  return (
    <>
      <div className="dir-count">
        <p role="status">{shown.length} {shown.length === 1 ? 'contact' : 'contacts'}{unconfirmed > 0 && <span className="hint">, {unconfirmed} not confirmed</span>}</p>
        {filtered && shown.length > 0 && <button type="button" className="soft" onClick={clear}><X size={18} />Clear filters</button>}
      </div>
      {unconfirmed > 0 && (
        <p className="offline-note">
          <TriangleAlert size={20} />
          <span>The institute has not confirmed the contacts marked “Not confirmed”. Check a number or address before you rely on it.</span>
        </p>
      )}
      {!shown.length && (
        <EmptyState title="No contact matches" action={<button type="button" onClick={clear}>Clear filters</button>}>
          Try a role such as “warden”, a problem such as “water”, or “security”.
        </EmptyState>
      )}
      {DEPARTMENT_ORDER.map((d) => {
        const entries = shown.filter((e) => e.department === d);
        return entries.length > 0 && (
          <section key={d} className="stack" aria-label={DEPARTMENT_LABELS[d]}>
            <h2>{DEPARTMENT_LABELS[d]}</h2>
            <ul className="queue-list">{entries.map((e) => <EntryRow key={e.id} entry={e} />)}</ul>
          </section>
        );
      })}
    </>
  );
}
