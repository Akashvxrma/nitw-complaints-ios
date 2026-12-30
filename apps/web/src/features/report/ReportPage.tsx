import type { Residence } from '@complaints/shared';
import { getRouteApi, Link, useBlocker } from '@tanstack/react-router';
import { Skeleton } from '../../components/Skeleton';
import { useSession } from '../../lib/session';
import { DetailsForm } from './DetailsForm';
import { LeaveDialog } from './LeaveDialog';
import { MediaStep } from './MediaStep';
import { reportHome } from './outbox';
import { Outcome } from './Outcome';
import { PlaceStep } from './PlaceStep';
import { QueuedDrafts } from './QueuedDrafts';
import type { ReportSearch } from './search';
import { Steps } from './Steps';
import { useReport, type Step } from './useReport';
import { useStepFocus } from './useStepFocus';
import '../../styles/report.css';

const route = getRouteApi('/report');

export function ReportPage() {
  const { ready, user } = useSession();
  const search = route.useSearch();
  if (!ready) return <div className="report"><h1 className="visually-hidden">Report a problem</h1><Skeleton rows={2} height={160} /></div>;
  const home = reportHome();
  if (!home) {
    return (
      <div className="page-state">
        <h1>Reports come from residents</h1>
        <p>{user ? 'Only students who live in 1.8K or Mega can report a problem. Staff can see and work on every report in their hostels.' : 'Go online once so the app knows which room you live in.'}</p>
        <Link to="/" className="button primary">See the complaints</Link>
      </div>
    );
  }
  // A new tag, or another kind chosen on the home page, starts a new report.
  return <ReportFlow key={`${search.place}|${search.category}`} home={home} prefill={search} />;
}

function ReportFlow({ home, prefill }: { home: Residence; prefill: ReportSearch }) {
  const r = useReport(prefill, home);
  const root = useStepFocus(r.step);

  // The phone's own Back goes to the step before, with everything kept, instead of throwing the report away.
  const stepsBack = (action: string) => action === 'BACK' && r.step > 0;
  useBlocker({
    disabled: r.step === 0 || r.result !== null,
    enableBeforeUnload: false,
    shouldBlockFn: ({ action }) => {
      if (!stepsBack(action)) return false;
      r.setStep((r.step - 1) as Step);
      return true;
    },
  });
  // Any other way out asks first, once there is something to lose. Being signed out does not wait for an answer.
  const exit = useBlocker({
    disabled: !r.dirty || r.result !== null,
    enableBeforeUnload: () => !r.leaving.current,
    withResolver: true,
    shouldBlockFn: ({ action, next }) => !stepsBack(action) && !r.leaving.current && next.pathname !== '/auth',
  });

  if (r.result) return <Outcome result={r.result} form={r.form} label={r.label} onAnother={r.reset} />;
  const photos = r.media.photos.length;
  const given = [r.media.video ? '1 video' : photos ? `${photos} photo${photos === 1 ? '' : 's'}` : 'No photo', r.label ?? null];

  return (
    <div ref={root} className={`report step-${r.step} report-form`}>
      <div className="report-head">
        <Steps step={r.step} onStep={r.setStep} given={given} />
        {r.step === 0 && <QueuedDrafts />}
      </div>
      {r.step === 0 && <MediaStep media={r.media} setMedia={r.setMedia} confirmed={r.confirmed} setConfirmed={r.setConfirmed} onNext={() => r.setStep(1)} />}
      {r.step === 1 && <PlaceStep form={r.form} home={home} notice={r.notice} set={r.set} onBack={() => r.setStep(0)} onNext={() => r.setStep(2)} />}
      {r.step === 2 && <DetailsForm report={r} />}
      {exit.status === 'blocked' && <LeaveDialog onStay={exit.reset} onLeave={exit.proceed} />}
    </div>
  );
}
