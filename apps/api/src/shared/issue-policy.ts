// Who may do what to a complaint they can already see (FR-12, FR-14, FR-16). Pure: shared by the detail view and every write.
import { ConflictError, disputeOpen, ForbiddenError, isClosed, RoomRequiredError, TRANSITIONS, VERIFY, type AppError, type IssueStatus } from '@complaints/shared';
import { inStaffScope, type Viewer } from './viewer';

export type PolicyIssue = {
  status: IssueStatus;
  hostelCode: string;
  category: string;
  creatorUserId: string | null;
  reporterHmac: string | null;
  resolvedByUserId: string | null;
  resolvedAt: Date | null;
  mergedIntoIssueId: string | null;
};

/** The reporter, named (creator_user_id) or pseudonymous (issues.reporter_hmac holds their global HMAC). */
export const isCreator = (issue: Pick<PolicyIssue, 'creatorUserId' | 'reporterHmac'>, userId: string, globalHmac: string) =>
  issue.creatorUserId === userId || (issue.reporterHmac !== null && issue.reporterHmac === globalHmac);

export const canManage = (issue: PolicyIssue, user: Viewer) => inStaffScope(user, issue.hostelCode, issue.category);
export const allowedNext = (issue: PolicyIssue, user: Viewer): IssueStatus[] => (canManage(issue, user) ? [...TRANSITIONS[issue.status]] : []);

/** Residents of that hostel only: staff neither add to the demand for a fix nor vouch for one. */
function residentDenial(issue: PolicyIssue, user: Viewer): AppError | null {
  if (user.role !== 'STUDENT') return new ForbiddenError('Only residents can do this');
  if (!user.home) return new RoomRequiredError();
  return user.home.hostelCode === issue.hostelCode ? null : new ForbiddenError('That is not your hostel');
}

export function upvoteDenial(issue: PolicyIssue, user: Viewer): AppError | null {
  const denied = residentDenial(issue, user);
  if (denied) return denied;
  if (issue.mergedIntoIssueId) return new ConflictError('This issue was merged into another one');
  if (issue.status === 'Resolved') {
    return new ConflictError(disputeOpen(issue.resolvedAt?.getTime() ?? null) ? 'It is marked resolved: use "Still broken" if it is not fixed' : 'It is marked resolved: file a new report if it is broken again');
  }
  return isClosed(issue.status) ? new ConflictError('This issue is archived') : null;
}

export function observeDenial(issue: PolicyIssue, user: Viewer, creator: boolean): AppError | null {
  const denied = upvoteDenial(issue, user);
  if (denied) return denied;
  return creator ? new ConflictError('You reported this issue, so your report already counts') : null;
}

/** FR-16: residents only, and never whoever resolved the current cycle. */
export function verifyDenial(issue: PolicyIssue, user: Viewer): AppError | null {
  if (issue.resolvedByUserId === user.id) return new ForbiddenError('You resolved this issue, so someone else must verify it');
  const denied = residentDenial(issue, user);
  if (denied) return denied;
  return issue.status === 'Resolved' ? null : new ConflictError('Only a resolved issue can be verified');
}

/** After the window a new fault is a new report, so the vote is refused rather than counted for nothing. */
export const disputeDenial = (issue: PolicyIssue, now: number): AppError | null =>
  disputeOpen(issue.resolvedAt?.getTime() ?? null, now) ? null : new ConflictError(`It was marked fixed more than ${VERIFY.disputeWindowDays} days ago. File a new report instead.`);
