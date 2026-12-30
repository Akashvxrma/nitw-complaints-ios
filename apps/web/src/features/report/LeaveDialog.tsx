import { useEffect, useRef } from 'react';

/** Photos are never stored before a report is sent, so leaving loses them for good. */
export function LeaveDialog({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} className="leave-dialog" aria-labelledby="leave-title" onCancel={(e) => { e.preventDefault(); onStay(); }}>
      <h2 id="leave-title">Leave this report?</h2>
      <p>It has not been sent. What you added will be lost.</p>
      <div className="actions">
        <button type="button" className="primary" autoFocus onClick={onStay}>Keep writing</button>
        <button type="button" onClick={onLeave}>Leave</button>
      </div>
    </dialog>
  );
}
