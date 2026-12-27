import { useEffect, useRef, useState, type ReactNode } from 'react';
import '../../styles/admin.css';

type Props = {
  /** The button that asks. */
  label: ReactNode; className?: string; disabled?: boolean; name?: string;
  /** What will happen, then the button that does it, in the same words as `label`. */
  question: ReactNode; confirm: string;
  /** Rejects when it fails; the caller shows why, and the question stays open. */
  onConfirm: () => Promise<unknown>;
};

/** Asks in place before something that cannot be undone. The question takes the focus, so a second Enter does nothing. */
export function InlineConfirm({ label, className, disabled, name, question, confirm, onConfirm }: Props) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);
  useEffect(() => {
    if (asking) box.current?.focus();
    else if (wasAsking.current) trigger.current?.focus();
    wasAsking.current = asking;
  }, [asking]);

  if (!asking) return <button ref={trigger} type="button" className={className} disabled={disabled} aria-label={name} onClick={() => setAsking(true)}>{label}</button>;

  const go = () => {
    setBusy(true);
    // The caller has already caught and shown the failure through its mutation.
    onConfirm().then(() => setAsking(false), () => undefined).finally(() => setBusy(false));
  };
  return (
    <div ref={box} className="admin-confirm" role="group" aria-label="Please confirm" tabIndex={-1} onKeyDown={(e) => e.key === 'Escape' && !busy && setAsking(false)}>
      <p>{question}</p>
      <div className="actions">
        <button type="button" disabled={busy || disabled} onClick={go}>{busy ? 'Working…' : confirm}</button>
        <button type="button" className="ghost" disabled={busy} onClick={() => setAsking(false)}>Cancel</button>
      </div>
    </div>
  );
}
