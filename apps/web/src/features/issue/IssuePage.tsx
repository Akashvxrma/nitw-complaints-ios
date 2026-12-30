import { isPublicId, type IssueDetail } from '@complaints/shared';
import { getRouteApi, Link } from '@tanstack/react-router';
import { MapPin } from 'lucide-react';
import { Skeleton } from '../../components/Skeleton';
import { StatusBand } from '../../components/StatusBand';
import { ApiError, userMessage } from '../../lib/errors';
import { useMediaQuery } from '../../lib/useMediaQuery';
import '../../styles/issue.css';
import { CommunityActions } from './CommunityActions';
import { CommunityButtons } from './CommunityButtons';
import { EvidencePanel } from './Evidence';
import { Facts } from './Facts';
import { FlagControl } from './FlagControl';
import { IssueNotFound } from './IssueNotFound';
import { nextStep } from './next-step';
import { placeText } from './place';
import { QrTag } from './QrTag';
import { useIssue } from './queries';
import { useCommunity } from './useCommunity';
import { ResolverPanel } from './ResolverPanel';
import { ShareButton } from './ShareButton';
import { SlaLadder } from './SlaLadder';
import { About, Reports, Timeline } from './Story';

const route = getRouteApi('/i/$issueId');

/** The permanent page of a report: the band first, evidence beside the actions on desktop, one stack on phones. */
export function IssuePage() {
  const { issueId } = route.useParams();
  const publicId = issueId.trim().toUpperCase();
  const valid = isPublicId(publicId);
  const query = useIssue(publicId);

  if (!valid || (query.error instanceof ApiError && query.error.status === 404)) {
    return <div className="ticket-page"><h1 className="visually-hidden">Report {issueId}</h1><IssueNotFound id={issueId} /></div>;
  }
  // A failed refresh keeps the report that is already on the screen.
  if (query.error && !query.data) {
    return (
      <div className="page-state" role="alert">
        <h1>This report did not load</h1>
        <p>{userMessage(query.error)}</p>
        <button type="button" className="primary" onClick={() => void query.refetch()}>Retry</button>
      </div>
    );
  }
  if (!query.data) {
    return (
      <div className="ticket-page">
        <h1 className="visually-hidden">Report {publicId}</h1>
        <Skeleton rows={4} height={120} label="Loading the report…" />
      </div>
    );
  }
  return <Ticket key={query.data.publicId} issue={query.data} />;
}

function Ticket({ issue }: { issue: IssueDetail }) {
  const community = useCommunity(issue);
  const wide = useMediaQuery('(min-width: 1024px)');
  const managing = community.staff;
  // Phones pin the resident's act to the foot of the page. Staff have another main act, so theirs stays in the card.
  const barred = !wide && !managing && community.act !== null;
  const act = (
    <section className="card ticket-act" aria-label="What you can do">
      <CommunityActions issue={issue} community={community} barred={barred} />
      <div className="ticket-tools"><ShareButton publicId={issue.publicId} title={issue.title} /></div>
    </section>
  );

  const now = (
    <div className="ticket-now">
      {managing ? <><ResolverPanel issue={issue} />{act}</> : act}
    </div>
  );
  const more = (
    <div className="ticket-more">
      <About issue={issue} />
      <Reports issue={issue} />
      <Timeline issue={issue} />
      <FlagControl issue={issue} />
    </div>
  );
  const side = (
    <aside className="ticket-side" aria-label="Responsibility and tag">
      <SlaLadder issue={issue} />
      {managing && <QrTag publicId={issue.publicId} />}
      <p className="hint ticket-id">Report number <span className="mono">{issue.publicId}</span></p>
    </aside>
  );

  // Phones read it in one column: what to do, the story, then who is responsible. Wide screens give the first and last a column.
  return (
    <>
      <article className="ticket-page ticket" aria-labelledby="ticket-title">
        <header className="ticket-head">
          <h1 id="ticket-title">{issue.title}</h1>
          <p className="ticket-place"><MapPin size={18} aria-hidden="true" />{placeText(issue)}</p>
          {issue.mergedIntoPublicId && (
            <p className="merged" role="note">
              Joined to <Link to="/i/$issueId" params={{ issueId: issue.mergedIntoPublicId }}>{issue.mergedIntoPublicId}</Link>. Follow that report for updates.
            </p>
          )}
        </header>
        <section className="ticket-lead" aria-label="Where it stands">
          <StatusBand status={issue.status} sla={issue.sla}><p>{nextStep(issue)}</p></StatusBand>
          <Facts issue={issue} />
        </section>
        <div className="ticket-photo"><EvidencePanel evidence={issue.evidence} hidden={issue.moderationState === 'flagged'} /></div>
        {wide ? <>{more}<div className="ticket-column">{now}{side}</div></> : <>{now}{more}{side}</>}
      </article>
      {barred && <div className="act-bar ticket-bar"><CommunityButtons issue={issue} community={community} /></div>}
    </>
  );
}
