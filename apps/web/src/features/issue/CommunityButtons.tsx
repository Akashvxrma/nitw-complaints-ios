import { disputeOpen, type IssueDetail } from '@complaints/shared';
import { Link } from '@tanstack/react-router';
import { Check, X } from 'lucide-react';
import { UpvoteButton } from '../feed/UpvoteButton';
import type { Community } from './useCommunity';

/** What this viewer can do now. In the card on wide screens, in the pinned bar on phones. */
export function CommunityButtons({ issue, community: c }: { issue: IssueDetail; community: Community }) {
  if (c.act === 'sign-in') return <Link className="button primary" to="/auth" search={{ redirect: `/i/${issue.publicId}` }}>Sign in to upvote</Link>;
  if (c.act === 'verify') {
    return (
      <div className="verify-buttons" role="group" aria-label="Is it actually fixed?">
        <button type="button" className="primary" disabled={c.busy} onClick={c.confirmFix}><Check size={18} />Yes, it is fixed</button>
        {disputeOpen(issue.resolvedAt) && <button type="button" aria-expanded={c.form === 'dispute'} onClick={() => c.setForm(c.form === 'dispute' ? null : 'dispute')}><X size={18} />Still broken</button>}
      </div>
    );
  }
  return <UpvoteButton wide publicId={issue.publicId} title={issue.title} upvotes={issue.upvotes} hasUpvoted={!!issue.viewer?.hasUpvoted} canVote={c.act === 'upvote'} />;
}
