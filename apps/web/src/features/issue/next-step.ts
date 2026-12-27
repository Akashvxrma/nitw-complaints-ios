import type { IssueDetail } from '@complaints/shared';

type Facts = Pick<IssueDetail, 'status' | 'verifiedResolved' | 'waitingPartsEta' | 'mergedIntoPublicId' | 'pendingPhotoProof'>;

/** Where the report stands and what comes next, in one or two plain sentences. */
export function nextStep({ status, verifiedResolved, waitingPartsEta, mergedIntoPublicId, pendingPhotoProof }: Facts): string {
  if (mergedIntoPublicId) return 'It was joined to another report of the same problem. Updates appear there.';
  switch (status) {
    case 'Open': return 'It is in the staff queue. Next, someone takes it up.';
    case 'Acknowledged': return 'Staff have taken it up. Next, they check the spot.';
    case 'Under review': return 'Staff are checking the spot. Next, the repair starts.';
    case 'In progress': return waitingPartsEta ? 'The repair is waiting for parts.' : 'The repair is under way. Next, staff mark it fixed.';
    case 'Reopened': return 'The repair did not hold, so it is back in the staff queue.';
    case 'Resolved':
      if (verifiedResolved) return 'Residents confirmed the repair.';
      return pendingPhotoProof ? 'Staff marked it fixed and still owe a photo of the repair.' : 'Staff marked it fixed. Next, residents confirm or dispute it.';
    case 'Archived': return 'It is closed. No further work is planned.';
  }
}
