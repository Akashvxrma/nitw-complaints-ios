import { Link } from '@tanstack/react-router';
import { Check, CircleCheck, CloudOff, Copy, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { apiBaseUrl } from '../../lib/api-client';
import { useIssue } from '../issue/queries';
import { ShareButton } from '../issue/ShareButton';
import type { Form } from './form';
import type { Submitted } from './outbox/outbox';

type Sent = Extract<Submitted, { status: 'sent' }>['issue'];
type Props = { result: Submitted; form: Form; label: string | undefined; onAnother: () => void };

function ReportNumber({ id }: { id: string }) {
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  const copy = () => {
    // No clipboard (plain http) or no permission: the number selects whole with one tap.
    if (!navigator.clipboard) return setCopied('no');
    navigator.clipboard.writeText(id).then(() => setCopied('yes'), () => setCopied('no'));
  };
  return (
    <>
      <dt>Report number</dt>
      <dd className="receipt-number">
        <span className="public-id mono">{id}</span>
        <button type="button" className="soft" onClick={copy}>{copied === 'yes' ? <Check size={18} /> : <Copy size={18} />}{copied === 'yes' ? 'Copied' : 'Copy number'}</button>
        {copied === 'no' && <span className="hint">Could not copy. Tap the number to select it.</span>}
      </dd>
    </>
  );
}

/** Read from the report itself, which also has it ready for “Follow this report”. */
function Deadline({ id }: { id: string }) {
  const { data, error } = useIssue(id);
  const due = data?.sla?.dueAt;
  return (
    <>
      <dt>Fix due by</dt>
      <dd>{due ? <strong>{new Date(due).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}</strong>
        : data || error ? 'The deadline is shown on the report page.' : 'Looking it up…'}</dd>
    </>
  );
}

function Evidence({ paths }: { paths: Sent['evidence'] }) {
  return (
    <div className="outcome-prints">
      {paths.map((path) =>
        /\.(mp4|webm)$/.test(path) ? (
          <video key={path} src={new URL(path, apiBaseUrl).href} controls playsInline />
        ) : (
          <img key={path} src={new URL(path, apiBaseUrl).href} alt="Uploaded evidence" />
        ),
      )}
    </div>
  );
}

export function Outcome({ result, form, label, onAnother }: Props) {
  const sent = result.status === 'sent' ? result.issue : null;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.getElementById('content')?.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="outcome">
      <div className="outcome-text">
        <h1 ref={heading} tabIndex={-1} className="outcome-title" data-sent={sent !== null}>{sent ? <CircleCheck size={34} /> : <CloudOff size={34} />}{sent ? 'Report received' : 'Saved on this device'}</h1>
        {sent ? <p>“{form.title.trim()}” is in the staff queue. Follow it to see what happens, until it is fixed.</p>
          : <p>There is no connection. Your report will be sent automatically when you are back online. Until then it waits on this device.</p>}
        <dl className="panel receipt">
          {sent && <ReportNumber id={sent.publicId} />}
          {sent && <Deadline id={sent.publicId} />}
          {label && <><dt>Place</dt><dd>{label}{form.spotNote.trim() && <><br />{form.spotNote.trim()}</>}</dd></>}
        </dl>
        <div className="outcome-links">
          {sent ? (
            <Link to="/i/$issueId" params={{ issueId: sent.publicId }} className="button primary">Follow this report</Link>
          ) : (
            <Link to="/my-room" className="button primary">See waiting reports</Link>
          )}
          {sent && <ShareButton publicId={sent.publicId} title={form.title.trim()} />}
          <button type="button" onClick={onAnother}><Plus size={18} />Report another problem</button>
        </div>
        {sent && (
          <>
            <h2>What happens next</h2>
            <ol className="outcome-next">
              <li>Staff see it in their queue and take it up.</li>
              <li>Its status changes on the report page as they work.</li>
              <li>Once they mark it fixed, residents confirm it or say it is still broken.</li>
            </ol>
          </>
        )}
      </div>
      {sent && sent.evidence.length > 0 && <div className="outcome-picture"><Evidence paths={sent.evidence} /></div>}
    </div>
  );
}
