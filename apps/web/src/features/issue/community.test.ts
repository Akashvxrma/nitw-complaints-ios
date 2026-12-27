import type { IssueDetail } from '@complaints/shared';
import { describe, expect, it } from 'vitest';
import { communityAct, mustBeNamed } from './useCommunity';

const viewer = (over: Partial<NonNullable<IssueDetail['viewer']>>) => ({ canUpvote: false, hasUpvoted: false, canObserve: false, canVerify: false, ...over }) as NonNullable<IssueDetail['viewer']>;
const open = { status: 'Open', mergedIntoPublicId: null, viewer: null } as const;

describe('communityAct', () => {
  it('asks a visitor to sign in, unless the report is finished with', () => {
    expect(communityAct(open)).toBe('sign-in');
    expect(communityAct({ ...open, status: 'Archived' })).toBeNull();
    expect(communityAct({ ...open, mergedIntoPublicId: 'NITW-K18-ABC123' })).toBeNull();
  });

  it('offers an upvote or a check, and only when the API allows it', () => {
    expect(communityAct({ ...open, viewer: viewer({ canUpvote: true }) })).toBe('upvote');
    // Pressed already, so it can be taken back.
    expect(communityAct({ ...open, viewer: viewer({ hasUpvoted: true }) })).toBe('upvote');
    expect(communityAct({ ...open, status: 'Resolved', viewer: viewer({ canVerify: true }) })).toBe('verify');
    expect(communityAct({ ...open, viewer: viewer({}) })).toBeNull();
    expect(communityAct({ ...open, status: 'Resolved', viewer: viewer({}) })).toBeNull();
  });
});

describe('mustBeNamed', () => {
  it('allows no anonymous word about a bedroom, and leaves shared places alone', () => {
    const place = { hostelCode: 'K18', block: 'A', floor: 3, label: 'Zone A, Floor 3', placeId: null, exact: false } as const;
    expect(mustBeNamed({ place: { ...place, kind: 'ROOM' } })).toBe(true);
    expect(mustBeNamed({ place: { ...place, kind: 'WASHROOM' } })).toBe(false);
  });
});
