import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';

/** The pinned bar of a step: anything to settle first, then Back and the one button that goes on. */
export function StepFoot({ before, onBack, children }: { before?: ReactNode; onBack?: () => void; children: ReactNode }) {
  return (
    <div className="report-foot">
      {before}
      <div className="report-go">
        {onBack && <button type="button" onClick={onBack}><ChevronLeft size={18} />Back</button>}
        {children}
      </div>
    </div>
  );
}

/** Says how to fix a field, beside it. The field points here with aria-describedby. */
export function FieldError({ id, message }: { id: string; message: string | undefined }) {
  return message ? <p id={id} className="field-error" role="alert">{message}</p> : null;
}
