import { Send } from 'lucide-react';
import { useState } from 'react';
import { AiSuggest } from './AiSuggest';
import { DetailsStep } from './DetailsStep';
import { DuplicateBanner } from './DuplicateBanner';
import { detailsIssues } from './form';
import { ReportPreview } from './ReportPreview';
import { FieldError, StepFoot } from './StepFoot';
import { useOnline } from './useOnline';
import type { useReport } from './useReport';

/** Step 3: the form, with the report as others will read it beside it (below it on phones). */
export function DetailsForm({ report: r }: { report: ReturnType<typeof useReport> }) {
  const [tried, setTried] = useState(false);
  const online = useOnline();
  const problems = detailsIssues(r.form, r.hasMedia);
  const similar = r.duplicates.candidates.length > 0;

  const send = () => {
    if (!problems.length && !similar) return void r.submit();
    setTried(true);
    document.getElementById(problems[0] ? `report-${problems[0].field}` : 'dupes')?.focus();
  };
  const label = r.busy ? 'Sending…' : r.preparing ? 'Preparing your photos…' : online ? 'Send report' : 'Save and send later';

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <div className="report-fields">
        <h1 tabIndex={-1}>What is wrong?</h1>
        {r.hasMedia && <AiSuggest media={r.media} title={r.form.title} set={r.set} />}
        <DetailsStep form={r.form} hasMedia={r.hasMedia} set={r.set} problems={tried ? problems : []} onAddPhoto={() => r.setStep(0)} />
        {similar && (
          <div className="field">
            <DuplicateBanner candidates={r.duplicates.candidates} busy={r.duplicates.upvoting}
              onUpvote={(id) => void r.duplicates.upvote(id)} onSeparate={r.duplicates.separate} />
            <FieldError id="dupes-error" message={tried ? 'Upvote one of these, or say that yours is a different problem.' : undefined} />
          </div>
        )}
      </div>
      <ReportPreview form={r.form} place={r.place} evidence={r.evidence} hasMedia={r.hasMedia} />
      <StepFoot onBack={() => r.setStep(1)} before={r.error && <p className="problem" role="alert">{r.error}</p>}>
        <button type="submit" className="primary" disabled={r.preparing || r.busy}><Send size={18} />{label}</button>
      </StepFoot>
    </form>
  );
}
