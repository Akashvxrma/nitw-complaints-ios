// The cache side of an upvote. Every list and page that shows the report changes at once, and changes back if the API refuses.
import type { FeedPage, IssueDetail, UpvoteResult } from '@complaints/shared';
import type { InfiniteData, QueryClient } from '@tanstack/react-query';

type Votes = UpvoteResult;

/** One more or one fewer, never counted twice. */
export const toggled = ({ upvotes, hasUpvoted }: Votes, on: boolean): Votes =>
  on === hasUpvoted ? { upvotes, hasUpvoted } : { upvotes: Math.max(0, upvotes + (on ? 1 : -1)), hasUpvoted: on };

export function writeVotes(client: QueryClient, publicId: string, change: (now: Votes) => Votes) {
  client.setQueriesData<InfiniteData<FeedPage>>({ queryKey: ['feed'] }, (data) => data && ({
    ...data,
    pages: data.pages.map((page) => ({ ...page, items: page.items.map((item) => (item.publicId === publicId ? { ...item, ...change(item) } : item)) })),
  }));
  client.setQueriesData<IssueDetail>({ queryKey: ['issue', publicId] }, (issue) => {
    if (!issue?.viewer) return issue;
    const { upvotes, hasUpvoted } = change({ upvotes: issue.upvotes, hasUpvoted: issue.viewer.hasUpvoted });
    return { ...issue, upvotes, viewer: { ...issue.viewer, hasUpvoted } };
  });
}
