import { ANONYMOUS_AUTHOR, type IssueDetail } from '@complaints/shared';
import { useState } from 'react';
import { toast } from '../../lib/toast';
import { watch } from '../../lib/watchlist';
import { isBedroom } from '../places/rules';
import { useObserve, useVerify } from './queries';

/** The acts open to this viewer, or null: nobody is offered a button that would be refused. */
export function communityAct({ viewer, status, mergedIntoPublicId }: Pick<IssueDetail, 'viewer' | 'status' | 'mergedIntoPublicId'>) {
  if (status === 'Archived' || mergedIntoPublicId) return null;
  if (!viewer) return 'sign-in';
  if (status === 'Resolved') return viewer.canVerify ? 'verify' : null;
  return viewer.canUpvote || viewer.hasUpvoted ? 'upvote' : null;
}
export const canAddDetail = ({ viewer, status, mergedIntoPublicId }: Pick<IssueDetail, 'viewer' | 'status' | 'mergedIntoPublicId'>) =>
  !!viewer?.canObserve && !mergedIntoPublicId && status !== 'Archived' && status !== 'Resolved';

/** Nobody is anonymous about a bedroom: so few people know it that the room gives the name away. The API refuses it. */
export const mustBeNamed = ({ place }: Pick<IssueDetail, 'place'>) => isBedroom(place);

/** FR-12 and FR-16 writes. The state is shared, because on phones the buttons sit in the pinned bar and the form in the card. */
export function useCommunity(issue: IssueDetail) {
  const observe = useObserve(issue.publicId);
  const verify = useVerify(issue.publicId);
  const named = mustBeNamed(issue);
  // Whoever hid their name on the report starts hidden here too: one named answer would give them away.
  const [hidden, setHidden] = useState(!!issue.viewer?.isCreator && issue.authorDisplay === ANONYMOUS_AUTHOR);
  const anonymous = hidden && !named;
  const [form, setForm] = useState<'dispute' | 'detail' | null>(null);

  return {
    act: communityAct(issue),
    // Staff come here to move the issue on, so their main act is Save status.
    staff: !!issue.viewer?.canManage && issue.viewer.allowedNext.length > 0,
    named, anonymous, setAnonymous: setHidden, form, setForm,
    busy: observe.isPending || verify.isPending,
    error: observe.error ?? verify.error,
    addDetail: (note: string) => observe.mutate({ note, isPseudonymous: anonymous, media: [] }, {
      onSuccess: () => {
        if (anonymous) watch({ publicId: issue.publicId, title: issue.title, kind: 'observed' });
        setForm(null);
        toast('Detail added');
      },
    }),
    confirmFix: () => verify.mutate({ verdict: 'VERIFIED', note: '', isPseudonymous: anonymous }, { onSuccess: () => toast('Fix confirmed') }),
    dispute: (note: string) => verify.mutate({ verdict: 'STILL_BROKEN', note, isPseudonymous: anonymous }, {
      onSuccess: () => {
        setForm(null);
        toast('Reported still broken');
      },
    }),
  };
}

export type Community = ReturnType<typeof useCommunity>;
