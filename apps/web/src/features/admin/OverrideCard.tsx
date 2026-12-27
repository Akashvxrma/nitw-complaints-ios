import { RESOLUTION_NOTE_MIN, type PendingOverride } from '@complaints/shared';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { STATUS_WORDS } from '../../components/status-words';
import { userMessage } from '../../lib/errors';
import { toast } from '../../lib/toast';
import { useApproveOverride } from './queries';

/** FR-15: the second admin's half of an emergency override. */
export function OverrideCard({ request, leaving }: { request: PendingOverride; leaving: (id: string | null) => void }) {
  const approve = useApproveOverride(request.publicId);
  const [note, setNote] = useState('');
  const submit = () => {
    leaving(request.publicId);
    approve.mutateAsync({ to: 'Resolved', note: note.trim(), instantFix: request.status === 'Open', afterMedia: [], emergencyOverride: true })
      .then(() => toast(`${request.publicId} approved and marked fixed`), () => leaving(null)); // the failure shows below
  };
  return (
    <li className="notice admin-flag" data-row={request.publicId} tabIndex={-1}>
      <h3><Link to="/i/$issueId" params={{ issueId: request.publicId }}>{request.title}</Link></h3>
      <p className="facts hint"><span className="mono">{request.publicId}</span><span>{STATUS_WORDS[request.status]}</span></p>
      <p>{request.requestedBy} asked to mark this fixed without a photo: “{request.note}”</p>
      {request.canApprove ? (
        <>
          <label>Why you agree (at least {RESOLUTION_NOTE_MIN} characters)<textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <p className="hint">Approving marks the report fixed straight away.</p>
          <button type="button" className="admin-start" disabled={approve.isPending || note.trim().length < RESOLUTION_NOTE_MIN} onClick={submit}>{approve.isPending ? 'Approving…' : 'Approve and mark fixed'}</button>
        </>
      ) : (
        <p className="hint">Waiting for a second admin. You cannot approve your own request.</p>
      )}
      {approve.error && <p className="problem" role="alert">{userMessage(approve.error)}</p>}
    </li>
  );
}
