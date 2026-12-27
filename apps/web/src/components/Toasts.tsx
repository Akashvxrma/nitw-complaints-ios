import { Check, TriangleAlert, X } from 'lucide-react';
import { dismissToast, useToasts } from '../lib/toast';

/** The live region is always mounted, so the first message is announced too. */
export function Toasts() {
  return (
    <div className="toasts" role="status">
      {useToasts().map((t) => (
        <p key={t.id} data-problem={t.problem}>{t.problem ? <TriangleAlert size={18} aria-hidden="true" /> : <Check size={18} aria-hidden="true" />}{t.message}
          <button type="button" className="icon ghost" aria-label="Dismiss" onClick={() => dismissToast(t.id)}><X size={18} /></button>
        </p>
      ))}
    </div>
  );
}
